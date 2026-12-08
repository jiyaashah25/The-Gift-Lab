function normalizeLabel(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const romanticRelationships = new Set([
  'boyfriend',
  'girlfriend',
  'husband',
  'wife',
  'partner',
  'partner spouse',
  'fiance fiancee',
]);

const familyRelationships = new Set([
  'mother',
  'father',
  'parent',
  'sister',
  'brother',
  'sibling',
  'daughter',
  'son',
  'grandmother',
  'grandfather',
  'aunt',
  'uncle',
  'niece',
  'nephew',
  'cousin',
  'female cousin',
  'male cousin',
]);

const friendRelationships = new Set([
  'best friend',
  'close friend',
  'friend',
  'female friend',
  'male friend',
  'classmate',
  'roommate',
]);

const professionalRelationships = new Set([
  'colleague',
  'boss',
  'mentor',
  'teacher',
  'mentor teacher',
]);

const relationshipIntents = {
  romantic: [
    'romantic',
    'sentimental',
    'personalized',
    'couple gifts',
    'keepsakes',
    'experiences',
    'meaningful jewellery',
    'custom gifts',
  ],
  family: ['sentimental', 'practical', 'personalized', 'keepsakes', 'experiences', 'custom gifts'],
  friend: ['fun', 'thoughtful', 'personalized', 'experiences', 'interest-based'],
  professional: ['thoughtful', 'practical', 'personalized'],
};

const occasionIntents = new Map([
  ['birthday', ['personalized', 'experiences', 'fun', 'thoughtful', 'custom gifts']],
  [
    'wedding',
    [
      'romantic',
      'sentimental',
      'personalized',
      'couple gifts',
      'keepsakes',
      'experiences',
      'meaningful jewellery',
      'custom gifts',
    ],
  ],
  [
    'anniversary',
    [
      'romantic',
      'sentimental',
      'personalized',
      'couple gifts',
      'keepsakes',
      'experiences',
      'meaningful jewellery',
      'custom gifts',
    ],
  ],
  ["valentine s day", ['romantic', 'sentimental', 'personalized', 'couple gifts', 'keepsakes', 'meaningful jewellery']],
  ["father s day", ['practical', 'sentimental', 'personalized', 'experiences']],
  ["mother s day", ['sentimental', 'personalized', 'keepsakes', 'experiences']],
  ['friendship day', ['fun', 'thoughtful', 'personalized', 'experiences']],
  ['graduation', ['practical', 'personalized', 'experiences', 'interest-based']],
  ['housewarming', ['practical', 'personalized', 'experiences', 'custom gifts']],
  ['festivals', ['thoughtful', 'practical', 'personalized', 'custom gifts']],
  ['other', ['thoughtful', 'personalized', 'practical']],
]);

const INTENT_RULES = [
  {
    intent: 'romantic',
    pattern: /\b(?:romantic|valentine|anniversary|wedding|couple|date night|heart[- ]shaped|heart (?:necklace|pendant))\b/i,
  },
  {
    intent: 'sentimental',
    pattern: /\b(?:sentimental|keepsake|memories|memory book|photo frame|photo album|engraved|love story|heart[- ]shaped)\b/i,
  },
  {
    intent: 'personalized',
    pattern: /\b(?:personalized|personalised|custom(?:ized|ised)?|engraved|monogram(?:med)?|made to order|name printed)\b/i,
  },
  {
    intent: 'couple gifts',
    pattern: /\b(?:couple|his and hers|his & hers|matching pair)\b/i,
  },
  {
    intent: 'keepsakes',
    pattern: /\b(?:keepsake|memory book|photo frame|photo album|engraved)\b/i,
  },
  {
    intent: 'experiences',
    pattern: /\b(?:experience|workshop|tickets?|tour|date night|adventure experience|class pass|subscription|activity)\b/i,
  },
  {
    intent: 'fun',
    pattern: /\b(?:playful|fun|quirky|novelty|board game|puzzle|gaming|action figure|toy)\b/i,
  },
  {
    intent: 'thoughtful',
    pattern: /\b(?:thoughtful|meaningful|sentimental|keepsake|personalized|personalised|custom)\b/i,
  },
  {
    intent: 'practical',
    pattern: /\b(?:practical|useful|smartwatch|power bank|charger|keyboard|mouse|tool kit|travel bag|organizer)\b/i,
  },
];

export function getRelationshipGiftingIntents(relationship) {
  const key = normalizeLabel(relationship);
  if (romanticRelationships.has(key)) return relationshipIntents.romantic.map(normalizeLabel);
  if (familyRelationships.has(key)) return relationshipIntents.family.map(normalizeLabel);
  if (friendRelationships.has(key)) return relationshipIntents.friend.map(normalizeLabel);
  if (professionalRelationships.has(key))
    return relationshipIntents.professional.map(normalizeLabel);
  return [];
}

export function getOccasionGiftingIntents(occasion) {
  const key = normalizeLabel(occasion);
  return (occasionIntents.get(key) || []).map(normalizeLabel);
}

export function deriveGiftingIntentTags(product) {
  const text = [
    product?.title,
    product?.description,
    product?.category,
    ...(product?.personalityTags || []),
    ...(product?.giftingIntentTags || []),
  ]
    .filter(Boolean)
    .join(' ');
  const intents = new Set(
    (product?.giftingIntentTags || []).map((tag) => normalizeLabel(tag))
  );
  const personality = new Set((product?.personalityTags || []).map(normalizeLabel));

  if (personality.has('romantic')) intents.add('romantic');
  if (personality.has('sentimental')) intents.add('sentimental');
  if (personality.has('playful')) intents.add('fun');
  if (personality.has('practical')) intents.add('practical');
  if (personality.has('experience seeker')) intents.add('experiences');
  for (const { intent, pattern } of INTENT_RULES) {
    if (pattern.test(text)) intents.add(normalizeLabel(intent));
  }

  const jewellery = /\b(?:jewellery|jewelry|necklace|pendant|bracelet|ring|anklet|earring)\b/i.test(
    `${product?.title || ''} ${product?.category || ''}`
  );
  if (
    jewellery &&
    ['romantic', 'sentimental', 'personalized', 'keepsakes'].some((intent) =>
      intents.has(normalizeLabel(intent))
    )
  ) {
    intents.add('meaningful jewellery');
  }

  return [...intents];
}

export function getMatchedGiftingIntents(productIntents, relationship, occasion) {
  const desired = new Set([
    ...getRelationshipGiftingIntents(relationship),
    ...getOccasionGiftingIntents(occasion),
  ]);
  return productIntents.filter((intent) => desired.has(normalizeLabel(intent)));
}
