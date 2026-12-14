// End-to-end route tests. Run with:
//   npm run test:e2e
// They drive the real Express app over HTTP, with Firebase Auth/Firestore and
// email replaced by in-memory fakes. No network access or credentials needed.
import test, { mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';

// ---------- In-memory Firestore fake ----------
const store = new Map(); // collection -> Map(id -> data)
function coll(name) {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name);
}
const clone = (v) => (v === undefined ? undefined : structuredClone(v));

function makeDocRef(collName, id) {
    return {
        id,
        async get() {
            const data = coll(collName).get(id);
            return {
                id,
                exists: data !== undefined,
                data: () => clone(data),
                ref: makeDocRef(collName, id),
            };
        },
        async set(data) {
            coll(collName).set(id, clone(data));
        },
        async update(patch) {
            const cur = coll(collName).get(id);
            if (cur === undefined) throw new Error(`NOT_FOUND ${collName}/${id}`);
            coll(collName).set(id, { ...cur, ...clone(patch) });
        },
        async delete() {
            coll(collName).delete(id);
        },
    };
}

function makeQuery(collName, filters = [], max = Infinity) {
    const matches = (d) =>
        filters.every(([field, op, val]) => {
            if (op === '==') return d[field] === val;
            if (op === 'array-contains') return Array.isArray(d[field]) && d[field].includes(val);
            throw new Error(`unsupported op ${op}`);
        });
    const run = () => {
        const docs = [...coll(collName).entries()]
            .filter(([, d]) => matches(d))
            .slice(0, max)
            .map(([id, d]) => ({ id, data: () => clone(d), ref: makeDocRef(collName, id) }));
        return { docs, empty: docs.length === 0, size: docs.length };
    };
    return {
        where: (f, op, v) => makeQuery(collName, [...filters, [f, op, v]], max),
        limit: (n) => makeQuery(collName, filters, n),
        get: async () => run(),
    };
}

const fakeDb = {
    collection(name) {
        const q = makeQuery(name);
        return {
            ...q,
            doc: (id = randomUUID()) => makeDocRef(name, id),
            async add(data) {
                const id = randomUUID();
                coll(name).set(id, clone(data));
                return makeDocRef(name, id);
            },
        };
    },
    async runTransaction(fn) {
        // Single-process tests: a plain call is sufficient for correctness here.
        const transaction = {
            get: (ref) => ref.get(),
            set: (ref, data) => ref.set(data),
            update: (ref, data) => ref.update(data),
            delete: (ref) => ref.delete(),
        };
        return fn(transaction);
    },
};

// ---------- Fake Auth: token -> user ----------
const USERS = {
    'tok-alice': { uid: 'alice', email: 'alice@example.com', name: 'Alice', email_verified: true },
    'tok-bob': { uid: 'bob', email: 'bob@example.com', name: 'Bob', email_verified: true },
    'tok-carol': { uid: 'carol', email: 'carol@example.com', name: 'Carol', email_verified: true },
    // Signed up with an address they have not verified yet.
    'tok-dan': { uid: 'dan', email: 'dan@example.com', name: 'Dan', email_verified: false },
};
const REGISTERED_BY_EMAIL = {
    'bob@example.com': { uid: 'bob' },
    'carol@example.com': { uid: 'carol' },
};
const fakeAuth = {
    async verifyIdToken(token) {
        if (!USERS[token]) throw new Error('invalid token');
        return USERS[token];
    },
    async getUserByEmail(email) {
        const u = REGISTERED_BY_EMAIL[email];
        if (!u) {
            const err = new Error('not found');
            err.code = 'auth/user-not-found';
            throw err;
        }
        return u;
    },
};

// ---------- Mocks (must be registered before importing the app) ----------
const sentInvitations = [];
mock.module(new URL('../../src/config/firebaseAdmin.js', import.meta.url).href, {
    namedExports: {
        admin: { firestore: { FieldPath: { documentId: () => '__name__' } } },
        getDb: () => fakeDb,
        getAdminAuth: () => fakeAuth,
        isFirebaseInitialized: () => true,
        getFirebaseInitError: () => null,
        getSanitizedFirebaseError: () => null,
    },
});
mock.module(new URL('../../src/services/email/emailService.js', import.meta.url).href, {
    namedExports: {
        sendSharedPlanInvitationEmail: async (args) => {
            sentInvitations.push(args);
            return { status: 'accepted_by_provider' };
        },
        sendTransactionalEmail: async () => ({ status: 'accepted_by_provider' }),
        sendTestEmail: async () => ({ status: 'accepted_by_provider' }),
        sendOccasionReminderEmail: async () => ({ status: 'accepted_by_provider' }),
        buildTestEmailHtml: () => '',
        buildOccasionReminderEmailHtml: () => '',
    },
});

const { default: app } = await import('../../src/app.js');
const { CURATED_CATALOGUE } = await import('../../src/services/products/curatedCatalogueData.js');

// ---------- HTTP helpers ----------
let server;
let baseUrl;
before(() => new Promise((resolve) => {
    server = http.createServer(app).listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
    });
}));
after(() => new Promise((resolve) => server.close(resolve)));

async function call(method, path, { token, body, headers = {} } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json };
}

function resetState() {
    store.clear();
    sentInvitations.length = 0;
}

// A real curated product so the wishlist merchant-URL check passes.
const SAMPLE_PRODUCT = CURATED_CATALOGUE.find((p) => p.productUrl && p.id && p.merchant);

// ---------- Gift recommendations: input validation ----------
const VALID_QUIZ = {
    recipientName: 'Ananya',
    ageGroup: 'adults',
    gender: 'Female',
    interests: ['Travel'],
    personality: ['Adventurous'],
    relationship: 'Sister',
    occasion: 'Birthday',
    minBudget: 500,
    maxBudget: 2000,
};

test('recommend: rejects unauthenticated requests', async () => {
    const r = await call('POST', '/api/gifts/recommend', { body: VALID_QUIZ });
    assert.equal(r.status, 401);
});

test('recommend: rejects maxBudget below minBudget with a field-level error', async () => {
    const r = await call('POST', '/api/gifts/recommend', {
        token: 'tok-alice',
        body: { ...VALID_QUIZ, minBudget: 3000, maxBudget: 1000 },
    });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    assert.ok(r.body.error.details.some((d) => d.path === 'maxBudget'));
});

test('recommend: rejects missing interests and an invalid gender', async () => {
    const r = await call('POST', '/api/gifts/recommend', {
        token: 'tok-alice',
        body: { ...VALID_QUIZ, interests: [], gender: 'Robot' },
    });
    assert.equal(r.status, 400);
    const paths = r.body.error.details.map((d) => d.path);
    assert.ok(paths.includes('interests'));
    assert.ok(paths.includes('gender'));
});

test('recommend: rejects negative budgets and oversized notes', async () => {
    const r = await call('POST', '/api/gifts/recommend', {
        token: 'tok-alice',
        body: { ...VALID_QUIZ, minBudget: -5, notes: 'x'.repeat(301) },
    });
    assert.equal(r.status, 400);
});

// ---------- Wishlist: save, duplicate, ownership, delete ----------
test('wishlist: add, de-duplicate, list per user, enforce ownership on delete', { skip: !SAMPLE_PRODUCT && 'no curated product' }, async () => {
    resetState();
    const item = {
        productId: SAMPLE_PRODUCT.id,
        title: SAMPLE_PRODUCT.title,
        description: '',
        price: SAMPLE_PRODUCT.price ?? 999,
        priceStatus: 'verified',
        currency: 'INR',
        merchant: SAMPLE_PRODUCT.merchant,
        productUrl: SAMPLE_PRODUCT.productUrl,
        category: SAMPLE_PRODUCT.category,
    };

    const added = await call('POST', '/api/wishlist', { token: 'tok-alice', body: item });
    assert.equal(added.status, 201, JSON.stringify(added.body));
    const itemId = added.body.data.id;

    const dup = await call('POST', '/api/wishlist', { token: 'tok-alice', body: item });
    assert.equal(dup.status, 200, 'saving the same product twice should not duplicate it');
    assert.equal(dup.body.data.id, itemId);

    const aliceList = await call('GET', '/api/wishlist', { token: 'tok-alice' });
    assert.equal(aliceList.body.data.length, 1);

    const bobList = await call('GET', '/api/wishlist', { token: 'tok-bob' });
    assert.equal(bobList.body.data.length, 0, 'bob must not see alice\'s wishlist');

    const bobDelete = await call('DELETE', `/api/wishlist/${itemId}`, { token: 'tok-bob' });
    assert.equal(bobDelete.status, 403);

    const aliceDelete = await call('DELETE', `/api/wishlist/${itemId}`, { token: 'tok-alice' });
    assert.equal(aliceDelete.status, 200);
    const after = await call('GET', '/api/wishlist', { token: 'tok-alice' });
    assert.equal(after.body.data.length, 0);
});

test('wishlist: rejects a product URL that is not a supported merchant product page', async () => {
    resetState();
    const r = await call('POST', '/api/wishlist', {
        token: 'tok-alice',
        body: {
            productId: 'x-1',
            title: 'Fake product',
            price: 100,
            merchant: 'Amazon',
            productUrl: 'https://evil.example.com/steal',
            category: 'Gifts',
        },
    });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'INVALID_PRODUCT_URL');
});

// ---------- Shared plans: create, access control, invitations ----------
test('plans: owner creates a plan; strangers are blocked from it', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'Ananya birthday', recipientName: 'Ananya', occasion: 'Birthday', budgetLimit: 3000 },
    });
    assert.equal(created.status, 201);
    const planId = created.body.data.id;
    assert.equal(created.body.data.inviteCode, undefined, 'legacy invite code must not be issued or returned');

    const bobGet = await call('GET', `/api/plans/${planId}`, { token: 'tok-bob' });
    assert.equal(bobGet.status, 403);

    const aliceGet = await call('GET', `/api/plans/${planId}`, { token: 'tok-alice' });
    assert.equal(aliceGet.status, 200);
    assert.equal(aliceGet.body.data.title, 'Ananya birthday');
});

test('plans: invite a registered user by email, accept, then they can see the plan', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'Team gift', recipientName: 'Sam', occasion: 'Farewell' },
    });
    const planId = created.body.data.id;

    const invite = await call('POST', `/api/plans/${planId}/invitations`, {
        token: 'tok-alice',
        body: { email: 'bob@example.com' },
    });
    assert.equal(invite.status, 202, JSON.stringify(invite.body));
    assert.equal(sentInvitations.length, 1, 'an invitation email should be sent once');
    const token = sentInvitations[0].token ?? sentInvitations[0].inviteToken ?? sentInvitations[0].invitationToken;
    assert.ok(token, 'invitation email should carry a token');

    const preview = await call('POST', '/api/plans/invitations/preview', { token: 'tok-bob', body: { token } });
    assert.equal(preview.status, 200, JSON.stringify(preview.body));

    const accept = await call('POST', '/api/plans/invitations/accept', { token: 'tok-bob', body: { token } });
    assert.equal(accept.status, 200, JSON.stringify(accept.body));

    const bobGet = await call('GET', `/api/plans/${planId}`, { token: 'tok-bob' });
    assert.equal(bobGet.status, 200, 'bob should be able to open the plan after accepting');
});

test('plans: a non-owner cannot send invitations', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'Plan', recipientName: 'Sam', occasion: 'Farewell' },
    });
    const r = await call('POST', `/api/plans/${created.body.data.id}/invitations`, {
        token: 'tok-bob',
        body: { email: 'carol@example.com' },
    });
    assert.equal(r.status, 403);
});

test('plans: an unknown email and a registered email get the same response, and only the registered one gets mail', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'Plan', recipientName: 'Sam', occasion: 'Farewell' },
    });
    const planId = created.body.data.id;

    const unknown = await call('POST', `/api/plans/${planId}/invitations`, {
        token: 'tok-alice',
        body: { email: 'nobody@example.com' },
    });
    const mailBefore = sentInvitations.length;
    const known = await call('POST', `/api/plans/${planId}/invitations`, {
        token: 'tok-alice',
        body: { email: 'bob@example.com' },
    });

    assert.equal(unknown.status, 202);
    assert.equal(known.status, 202);
    assert.deepEqual(unknown.body.data, known.body.data, 'the response must not reveal whether an account exists');
    assert.equal(sentInvitations.length, mailBefore + 1, 'only the registered address receives mail');
    assert.equal(sentInvitations.at(-1).toEmail, 'bob@example.com');
});

test('plans: an invitation token must be well formed', async () => {
    const r = await call('POST', '/api/plans/invitations/accept', { token: 'tok-bob', body: { token: 'short' } });
    assert.equal(r.status, 400);
});

// ---------- Occasions ----------
test('occasions: create, list with computed days-left, update, delete with ownership', async () => {
    resetState();
    const created = await call('POST', '/api/occasions', {
        token: 'tok-alice',
        body: {
            recipientName: 'Mom',
            occasionType: 'Birthday',
            occasionDate: '2027-06-15',
            reminderOffsets: [7, 1],
        },
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.data.id;

    const list = await call('GET', '/api/occasions', { token: 'tok-alice' });
    assert.equal(list.status, 200);
    const occ = list.body.data.find((o) => o.id === id);
    assert.ok(occ, 'created occasion should be listed');
    assert.equal(typeof occ.daysLeft, 'number');
    assert.ok(occ.daysLeft > 0, 'a future occasion should have positive days left');
    assert.deepEqual(occ.reminderOffsets, [7, 1]);

    const bobList = await call('GET', '/api/occasions', { token: 'tok-bob' });
    assert.equal(bobList.body.data.length, 0);

    const bobDelete = await call('DELETE', `/api/occasions/${id}`, { token: 'tok-bob' });
    assert.ok([403, 404].includes(bobDelete.status), `bob delete should be refused, got ${bobDelete.status}`);

    const update = await call('PUT', `/api/occasions/${id}`, {
        token: 'tok-alice',
        body: { notes: 'Get the good chocolates' },
    });
    assert.equal(update.status, 200);

    const del = await call('DELETE', `/api/occasions/${id}`, { token: 'tok-alice' });
    assert.equal(del.status, 200);
});

test('occasions: rejects impossible dates and bad reminder offsets', async () => {
    const badDate = await call('POST', '/api/occasions', {
        token: 'tok-alice',
        body: { recipientName: 'Mom', occasionType: 'Birthday', occasionDate: '2027-02-30' },
    });
    assert.equal(badDate.status, 400);

    const badOffset = await call('POST', '/api/occasions', {
        token: 'tok-alice',
        body: { recipientName: 'Mom', occasionType: 'Birthday', occasionDate: '2027-06-15', reminderOffsets: [5] },
    });
    assert.equal(badOffset.status, 400);
});

// ---------- Gift cards ----------
test('gift cards: create, public read hides the owner, list is per user', async () => {
    resetState();
    const created = await call('POST', '/api/gift-cards', {
        token: 'tok-alice',
        body: {
            recipientName: 'Ananya',
            senderName: 'Alice',
            occasion: 'Birthday',
            message: 'Happy birthday, hope the year is kind to you.',
            theme: 'botanical-sage',
        },
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.data.id;
    assert.match(created.body.data.disclaimer, /non-monetary/);

    const publicRead = await call('GET', `/api/gift-cards/${id}`);
    assert.equal(publicRead.status, 200, 'shared gift card should be readable by recipients without login');
    assert.equal(publicRead.body.data.userId, undefined, 'owner id must not be exposed publicly');
    assert.equal(publicRead.body.data.message, 'Happy birthday, hope the year is kind to you.');

    const mine = await call('GET', '/api/gift-cards', { token: 'tok-alice' });
    assert.equal(mine.body.data.length, 1);
    const bobMine = await call('GET', '/api/gift-cards', { token: 'tok-bob' });
    assert.equal(bobMine.body.data.length, 0);
});

test('gift cards: rejects an unknown theme and a too-short message', async () => {
    const r = await call('POST', '/api/gift-cards', {
        token: 'tok-alice',
        body: { recipientName: 'A', senderName: 'B', occasion: 'Birthday', message: 'hi', theme: 'neon-chaos' },
    });
    assert.equal(r.status, 400);
});

test('gift cards: missing card returns 404', async () => {
    const r = await call('GET', '/api/gift-cards/does-not-exist');
    assert.equal(r.status, 404);
});

// ---------- Reminders: scheduler secret ----------
test('reminders: dispatch refuses a missing or wrong secret, and ignores a query-string secret', async () => {
    const none = await call('POST', '/api/reminders/dispatch', {});
    assert.equal(none.status, 401);

    const wrong = await call('POST', '/api/reminders/dispatch', { headers: { 'x-cron-secret': 'nope' } });
    assert.equal(wrong.status, 401);

    const inQuery = await fetch(`${baseUrl}/api/reminders/dispatch?secret=anything`, { method: 'POST' });
    assert.equal(inQuery.status, 401, 'secret in query string must not be accepted');
});

test('reminders: upcoming endpoint is scoped to the signed-in user', async () => {
    resetState();
    const r = await call('GET', '/api/reminders/upcoming', { token: 'tok-bob' });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.body.data));
});

// ---------- Hardening: legacy join removed, verified email required, no invite-code leak ----------
test('plans: the legacy invite-code join endpoint no longer exists', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'Join test', recipientName: 'X', occasion: 'Birthday', budgetLimit: 100 },
    });
    const planId = created.body.data.id;
    const r = await call('POST', `/api/plans/join/anything-goes-here`, { token: 'tok-bob', body: {} });
    assert.equal(r.status, 404);
    const after = await call('GET', `/api/plans/${planId}`, { token: 'tok-bob' });
    assert.equal(after.status, 403, 'a non-member must not gain access through a join URL');
});

test('plans: unverified accounts cannot send invitations', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'Verify gate', recipientName: 'X', occasion: 'Birthday', budgetLimit: 100 },
    });
    const before = sentInvitations.length;
    const r = await call('POST', `/api/plans/${created.body.data.id}/invitations`, {
        token: 'tok-dan',
        body: { email: 'bob@example.com' },
    });
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'EMAIL_NOT_VERIFIED');
    assert.equal(sentInvitations.length, before, 'no invitation mail may leave for an unverified sender');
});

test('plans: collaborators never receive a shareable invite code', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'No code leak', recipientName: 'X', occasion: 'Birthday', budgetLimit: 100 },
    });
    const planId = created.body.data.id;
    const invite = await call('POST', `/api/plans/${planId}/invitations`, {
        token: 'tok-alice',
        body: { email: 'bob@example.com' },
    });
    assert.equal(invite.status, 202);
    const token = sentInvitations.at(-1).token;
    const accept = await call('POST', '/api/plans/invitations/accept', { token: 'tok-bob', body: { token } });
    assert.equal(accept.status, 200);
    assert.equal(accept.body.data.inviteCode, undefined);
    const bobGet = await call('GET', `/api/plans/${planId}`, { token: 'tok-bob' });
    assert.equal(bobGet.body.data.inviteCode, undefined);
});


test('plans: adult items are refused as shared plan ideas', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'Adult guard', recipientName: 'X', occasion: 'Anniversary', budgetLimit: 100 },
    });
    const planId = created.body.data.id;
    const r = await call('PUT', `/api/plans/${planId}`, {
        token: 'tok-alice',
        body: {
            newIdea: {
                title: 'Adult item',
                productId: 'curated-durex-lights-off-eye-mask',
                productUrl: 'https://example.com/item',
            },
        },
    });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'ADULT_ITEM_NOT_ALLOWED');
});

test('plans: an adult item is refused by its merchant URL even without a productId', async () => {
    resetState();
    const created = await call('POST', '/api/plans', {
        token: 'tok-alice',
        body: { title: 'Adult URL guard', recipientName: 'X', occasion: 'Anniversary', budgetLimit: 100 },
    });
    const planId = created.body.data.id;
    for (const productUrl of [
        'https://www.durexindia.com/products/durex-lights-off-eye-mask',
        'https://www.durexindia.com/products/durex-lights-off-eye-mask/?utm_source=share#top',
    ]) {
        const r = await call('PUT', `/api/plans/${planId}`, {
            token: 'tok-alice',
            body: { newIdea: { title: 'Adult item', productUrl } },
        });
        assert.equal(r.status, 400, productUrl);
        assert.equal(r.body.error.code, 'ADULT_ITEM_NOT_ALLOWED');
    }
});