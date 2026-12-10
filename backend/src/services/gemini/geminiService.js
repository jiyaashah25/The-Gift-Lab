import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { env, isGeminiConfigured } from '../../config/env.js';
import {
  getOccasionGiftingIntents,
  getRelationshipGiftingIntents,
} from '../matching/giftingIntent.js';
import { isRomanticMode } from '../matching/matchingEngine.js';

const geminiOutputSchema = z.object({
  categories: z.array(z.string().min(1)).min(1),
  productTypes: z.array(z.string().min(1)).min(1),
  keywords: z.array(z.string().min(1)).min(1),
  keywordsByInterest: z.record(z.array(z.string().min(1)).min(1)).optional().default({}),
  considerations: z.array(z.string().min(1)).min(1),
  reasoning: z.string().min(5).max(800),
});

const responseJsonSchema = {
  type: Type.OBJECT,
  properties: {
    categories: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Gift categories strictly derived from the selected interests.',
    },
    productTypes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Generic purchasable product types (no made-up brands, prices, or links).',
    },
    keywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Concise e-commerce search keywords focused on the selected interests.',
    },
    keywordsByInterest: {
      type: Type.OBJECT,
      description: 'Mapping of each selected interest name to 2-4 targeted marketplace search keywords.',
    },
    considerations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Practical gifting considerations reflecting relationship, personality, age, and budget.',
    },
    reasoning: {
      type: Type.STRING,
      description: 'Short 1-2 sentence explanation of why these categories fit the recipient.',
    },
  },
  required: ['categories', 'productTypes', 'keywords', 'considerations', 'reasoning'],
};

const GEMINI_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_GEMINI_CACHE_ENTRIES = 50;
const intelligenceCache = new Map();

export function clearGeminiCache() {
  intelligenceCache.clear();
}

function buildCacheKey(preferences) {
  return JSON.stringify({
    ageGroup: preferences.ageGroup || '',
    age: preferences.age ?? null,
    gender: preferences.gender || '',
    interests: [...(preferences.interests || [])].sort(),
    subInterests: [...(preferences.subInterests || [])].sort(),
    personality: [...(preferences.personality || [])].sort(),
    relationship: preferences.relationship || '',
    occasion: preferences.occasion || '',
    minBudget: preferences.minBudget ?? 0,
    maxBudget: preferences.maxBudget ?? 0,
    notes: String(preferences.notes || '').trim().toLowerCase(),
    allowBroaderSuggestions: Boolean(preferences.allowBroaderSuggestions),
  });
}

function cleanStrategyTerms(items = []) {
  return items
    .map((item) => String(item || '').trim())
    .filter((item) => {
      if (!item) return false;
      // Reject any hallucinated URL, currency price, or ASIN-style string
      if (/https?:\/\/|www\./i.test(item)) return false;
      if (/[₹$€£]|\b(?:rs\.?|inr)\s*\d+/i.test(item)) return false;
      if (/\bB0[A-Z0-9]{8}\b/.test(item)) return false;
      return true;
    });
}

export function sanitizeAiIntelligence(validated, preferences) {
  const selectedInterests = Array.isArray(preferences.interests) ? preferences.interests : [];

  const cleanedCategories = cleanStrategyTerms(validated.categories);
  const categories = preferences.allowBroaderSuggestions
    ? cleanedCategories.length > 0
      ? cleanedCategories
      : selectedInterests
    : selectedInterests;

  const keywordsByInterest = {};
  for (const interest of selectedInterests) {
    const rawTerms = validated.keywordsByInterest?.[interest];
    const cleanTerms = cleanStrategyTerms(Array.isArray(rawTerms) ? rawTerms : []);
    keywordsByInterest[interest] =
      cleanTerms.length > 0 ? cleanTerms : [interest.toLowerCase()];
  }

  const extraKeywords = preferences.allowBroaderSuggestions
    ? cleanStrategyTerms(validated.keywords)
    : Object.values(keywordsByInterest).flat();

  return {
    categories,
    productTypes: cleanStrategyTerms(validated.productTypes),
    keywords: Array.from(new Set(extraKeywords)),
    keywordsByInterest,
    considerations: cleanStrategyTerms(validated.considerations),
    reasoning: validated.reasoning.trim(),
  };
}

const ROMANTIC_PARTNER_RELATIONSHIPS = new Set([
  'boyfriend',
  'girlfriend',
  'husband',
  'wife',
  'partner',
  'partner / spouse',
  'fiancé / fiancée',
]);

function isRomanticPartnerRelationship(relationship) {
  return ROMANTIC_PARTNER_RELATIONSHIPS.has(String(relationship || '').trim().toLowerCase());
}

function buildDeterministicFallback(preferences, reason) {
  const romanticMode = isRomanticMode(preferences);
  const keywordsByInterest = {};
  const allKeywords = [];
  const relationshipIntents = getRelationshipGiftingIntents(preferences.relationship);
  const occasionIntents = getOccasionGiftingIntents(preferences.occasion);
  const sharedIntents = relationshipIntents.filter((intent) => occasionIntents.includes(intent));
  const contextualIntents = [
    ...new Set([...sharedIntents, ...relationshipIntents, ...occasionIntents]),
  ]
    .filter((intent) => intent !== 'interest based')
    .slice(0, 4);

  for (const interest of preferences.interests) {
    const clean = interest.toLowerCase();
    const interestTerms = [clean, `${clean} gift`];
    for (const intent of contextualIntents) {
      if (
        intent === 'meaningful jewellery' &&
        !/\b(?:jewellery|jewelry|fashion|accessories)\b/i.test(clean)
      ) {
        continue;
      }
      interestTerms.push(`${intent} ${clean}`);
    }
    if (preferences.personality.length > 0) {
      interestTerms.push(`${preferences.personality[0].toLowerCase()} ${clean}`);
    }
    keywordsByInterest[interest] = interestTerms;
    allKeywords.push(...interestTerms);
  }

  for (const sub of preferences.subInterests || []) {
    allKeywords.push(sub.toLowerCase());
  }

  return {
    intelligence: {
      categories: preferences.interests,
      productTypes: (preferences.subInterests?.length ? preferences.subInterests : preferences.interests).map(
        (item) => `${item} essentials`
      ),
      keywords: Array.from(new Set(allKeywords)),
      keywordsByInterest,
      considerations: [
        romanticMode
          ? `Prioritize selected interests (${preferences.interests.join(', ')}) within ₹${preferences.minBudget}–₹${preferences.maxBudget}; trusted romantic gifts are also shown alongside them.`
          : `Strictly prioritize selected interests (${preferences.interests.join(', ')}) within ₹${preferences.minBudget}–₹${preferences.maxBudget}.`,
        `Tailor tone for a ${preferences.gender || 'recipient'} ${preferences.relationship} with ${preferences.personality.join(', ')} traits celebrating ${preferences.occasion}.`,
      ],
      reasoning: romanticMode
        ? `Interest picks focus on ${preferences.interests.join(', ')}; trusted romantic gifts for your ${preferences.relationship} on ${preferences.occasion} are included alongside them.`
        : `Focused strictly on ${preferences.interests.join(', ')} tailored for your ${preferences.relationship} on ${preferences.occasion}.`,
    },
    aiStatus: {
      provider: 'deterministic-fallback',
      model: null,
      usedFallback: true,
      reason,
    },
  };
}

export async function interpretGiftPreferences(preferences, { bypassCache = false } = {}) {
  if (!isGeminiConfigured()) {
    return buildDeterministicFallback(
      preferences,
      'GEMINI_API_KEY is not configured on the backend; using deterministic preference mapping.'
    );
  }

  const cacheKey = buildCacheKey(preferences);
  const cached = !bypassCache ? intelligenceCache.get(cacheKey) : null;
  if (cached && Date.now() - cached.cachedAt < GEMINI_CACHE_TTL_MS) {
    return {
      intelligence: cached.intelligence,
      aiStatus: {
        ...cached.aiStatus,
        cached: true,
      },
    };
  }

  const subInterestsLine =
    preferences.subInterests && preferences.subInterests.length > 0
      ? `\n- Specific Subcategories / Focus: ${preferences.subInterests.join(', ')}`
      : '';

  const scopeRule = preferences.allowBroaderSuggestions
    ? '- You may include complementary adjacent gift categories if helpful, while prioritizing the selected interests.'
    : isRomanticMode(preferences)
      ? '- ROMANTIC INTEREST RULE: Prioritize the selected interests, but you may also include trusted romantic gift categories alongside them, even when they do not match the selected interests.'
      : '- STRICT INTEREST RULE: Generate categories and search keywords ONLY for the selected interests below. Do NOT introduce unrelated categories (e.g. do not suggest kitchenware or skincare unless selected).';

  const romanticGuidance = isRomanticPartnerRelationship(preferences.relationship)
    ? `\n- ROMANTIC PARTNER GUIDANCE: Because the recipient is the giver's ${preferences.relationship}, keep suggestions romantic, thoughtful, style-forward, fragrance/keepsake, or shared-experience oriented even if "Romantic" is not listed in personality traits, avoiding mundane utilitarian accessories like plain power banks, cables, or basic neckband earphones.`
    : '';

  const prompt = `
You are an expert gift strategist for The Gift Lab.
Analyze the recipient profile below and generate ONLY search intelligence (gift categories, generic product types, per-interest search keywords, considerations, and reasoning).

STRICT RULES:
- DO NOT invent specific fictional products, brand listings, prices, availability, or URLs, and do not claim any product exists.
${scopeRule}
- Keep keywords practical for searching real verified Indian retail marketplaces, and provide 2–4 targeted search keywords for EACH selected interest inside "keywordsByInterest".
- Reflect the recipient's gender (${preferences.gender}), relationship (${preferences.relationship}), personality (${preferences.personality.join(', ')}), age group (${preferences.ageGroup}), occasion (${preferences.occasion}), and INR budget (₹${preferences.minBudget}–₹${preferences.maxBudget}).
- Match product types and search keywords appropriately for a ${preferences.gender} recipient. Respect the interest scope defined above. For romantic gifts, still follow recipient gender and relationship compatibility (for example, do not suggest women's jewellery like necklaces, anklets, or earrings for a Male / Boyfriend recipient).${romanticGuidance}
Recipient Profile:
- Age Group: ${preferences.ageGroup}${preferences.age ? ` (Age: ${preferences.age})` : ''}
- Recipient Gender: ${preferences.gender}
- Selected Interests (MUST respect): ${preferences.interests.join(', ')}${subInterestsLine}
- Personality Traits: ${preferences.personality.join(', ')}
- Relationship to Giver: ${preferences.relationship}
- Occasion: ${preferences.occasion}
- Budget Range (INR): ₹${preferences.minBudget} to ₹${preferences.maxBudget}
${preferences.notes ? `- Extra Notes: ${preferences.notes}` : ''}
`.trim();

  try {
    const ai = new GoogleGenAI({ apiKey: env.gemini.apiKey });
    const response = await ai.models.generateContent({
      model: env.gemini.model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: responseJsonSchema,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      throw new Error('Gemini returned an empty response body.');
    }

    const parsedJson = JSON.parse(rawText);
    const validated = geminiOutputSchema.parse(parsedJson);
    const intelligence = sanitizeAiIntelligence(validated, preferences);
    const aiStatus = {
      provider: 'gemini',
      model: env.gemini.model,
      usedFallback: false,
      cached: false,
      reason: null,
    };

    if (intelligenceCache.size >= MAX_GEMINI_CACHE_ENTRIES) {
      const oldestKey = intelligenceCache.keys().next().value;
      intelligenceCache.delete(oldestKey);
    }
    intelligenceCache.set(cacheKey, {
      cachedAt: Date.now(),
      intelligence,
      aiStatus,
    });

    return {
      intelligence,
      aiStatus,
    };
  } catch (err) {
    console.warn('[GeminiService] Falling back to deterministic preference mapping:', err.message);
    return buildDeterministicFallback(
      preferences,
      `Gemini AI call failed (${err.message}); used deterministic preference mapping.`
    );
  }
}