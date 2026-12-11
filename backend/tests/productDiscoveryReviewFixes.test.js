import test from 'node:test';
import assert from 'node:assert/strict';

import {
    evaluateOfferCondition,
    resolveInrPrice,
    buildRecordFromSellerOffer,
} from '../src/services/products/productDiscoveryRecords.js';

import { DISCOVERY_QUERY_PLAN } from '../src/services/products/productDiscoveryQueries.js';

const CAMERA = DISCOVERY_QUERY_PLAN.find(
    (entry) => entry.query === 'instant camera gift India'
);

const approvedStore = (overrides = {}) => ({
    name: 'Amazon.in',
    link: 'https://www.amazon.in/dp/B0INSTAX12',
    price: '₹6,999',
    extracted_price: 6999,
    ...overrides,
});

// Explicitly new conditions
for (const condition of ['New', 'Brand New', 'New with box', 'New in box', 'New condition']) {
    test(`condition accepts explicitly new offer: ${condition}`, () => {
        assert.equal(evaluateOfferCondition(condition).ok, true);
    });
}

// Missing condition is treated as not reported
for (const condition of [undefined, null, '']) {
    test(`condition accepts unreported offer: ${String(condition)}`, () => {
        assert.equal(evaluateOfferCondition(condition).ok, true);
    });
}

// Second-hand or otherwise unsuitable conditions
for (const condition of [
    'Used',
    'Pre-owned',
    'Refurbished',
    'Renewed',
    'Reconditioned',
    'Open-box',
    'Like-new',
    'Certified',
    'Display model',
    'Damaged',
]) {
    test(`condition rejects unsuitable offer: ${condition}`, () => {
        assert.equal(
            evaluateOfferCondition(condition).reason,
            'lookup-second-hand-offer'
        );
    });
}

test('condition rejects unknown wording conservatively', () => {
    assert.equal(
        evaluateOfferCondition('Good').reason,
        'lookup-condition-unrecognised'
    );
});

test('condition rejects non-string values', () => {
    assert.equal(
        evaluateOfferCondition(123).reason,
        'lookup-condition-unrecognised'
    );
});

// INR price validation
test('accepts an explicit rupee price', () => {
    assert.deepEqual(
        resolveInrPrice({ extracted_price: 6999, price: '₹6,999' }),
        { amount: 6999 }
    );
});

test('accepts an explicit INR price label', () => {
    assert.deepEqual(
        resolveInrPrice({ extracted_price: 6999, price: 'INR 6,999' }),
        { amount: 6999 }
    );
});

test('accepts an Rs price label', () => {
    assert.deepEqual(
        resolveInrPrice({ extracted_price: 6999, price: 'Rs. 6,999' }),
        { amount: 6999 }
    );
});

test('rejects a foreign currency price', () => {
    assert.equal(
        resolveInrPrice({ extracted_price: 49.99, price: '$49.99' }).rejected,
        'price-foreign-currency'
    );
});

test('rejects a foreign currency even when INR also appears', () => {
    assert.equal(
        resolveInrPrice({ extracted_price: 6999, price: '₹6,999 / USD 85' }).rejected,
        'price-foreign-currency'
    );
});

test('rejects an ambiguous price range', () => {
    assert.equal(
        resolveInrPrice({ extracted_price: 6999, price: '₹6,000 - ₹6,999' }).rejected,
        'price-ambiguous-label'
    );
});

test('rejects a mismatch between numeric price and label', () => {
    assert.equal(
        resolveInrPrice({ extracted_price: 5000, price: '₹6,999' }).rejected,
        'price-label-mismatch'
    );
});

test('rejects a bare number without currency evidence', () => {
    assert.equal(
        resolveInrPrice({ extracted_price: 6999 }).rejected,
        'price-currency-unverified'
    );
});

test('accepts a numeric price with explicit INR currency field', () => {
    assert.deepEqual(
        resolveInrPrice({ extracted_price: 6999, currency: 'INR' }),
        { amount: 6999 }
    );
});

test('rejects a numeric price with foreign currency field', () => {
    assert.equal(
        resolveInrPrice({ extracted_price: 6999, currency: 'USD' }).rejected,
        'price-foreign-currency'
    );
});

// End-to-end offer validation
test('accepts an approved merchant offer explicitly marked New', () => {
    const result = buildRecordFromSellerOffer(
        approvedStore({ condition: 'New' }),
        {
            title: 'Fujifilm Instax Mini 12 Instant Camera',
            productId: '16914877625280977865',
            entry: CAMERA,
        }
    );

    assert.equal(result.record?.price, 6999);
    assert.equal(result.record?.merchant, 'Amazon');
});

test('rejects an approved merchant offer marked refurbished', () => {
    const result = buildRecordFromSellerOffer(
        approvedStore({ condition: 'Refurbished' }),
        {
            title: 'Fujifilm Instax Mini 12 Instant Camera',
            productId: '16914877625280977865',
            entry: CAMERA,
        }
    );

    assert.equal(result.rejected, 'lookup-second-hand-offer');
});

test('rejects an approved merchant offer with an unknown condition', () => {
    const result = buildRecordFromSellerOffer(
        approvedStore({ condition: 'Good' }),
        {
            title: 'Fujifilm Instax Mini 12 Instant Camera',
            productId: '16914877625280977865',
            entry: CAMERA,
        }
    );

    assert.equal(result.rejected, 'lookup-condition-unrecognised');
});

test('rejects an offer with foreign currency despite an approved merchant link', () => {
    const result = buildRecordFromSellerOffer(
        approvedStore({ price: '$49.99', extracted_price: 49.99 }),
        {
            title: 'Fujifilm Instax Mini 12 Instant Camera',
            productId: '16914877625280977865',
            entry: CAMERA,
        }
    );

    assert.equal(result.rejected, 'lookup-price-foreign-currency');
});
