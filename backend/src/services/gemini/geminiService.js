import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { env, isGeminiConfigured } from '../../config/env.js';

const geminiOutputSchema = z.object({
  categories: z.array(z.string().min(1)).min(1).max(8),
  productTypes: z.array(z.string().min(1)).min(1).max(8),
  keywords: z.array(z.string().min(1)).min(1).max(12),
  considerations: z.array(z.string().min(1)).min(1).max(6),
  reasoning: z.string().min(5).max(500),
});

const responseJsonSchema = {
  type: Type.OBJECT,
  properties: {
    categories: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 6 relevant gift categories matching the recipient profile.',
    },
    productTypes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 6 generic purchasable product types (no made-up brand models or prices).',
    },
    keywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '5 to 10 concise e-commerce search keywords for Amazon and Flipkart.',
    },
    considerations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 4 practical recipient-specific gifting considerations.',
    },
    reasoning: {
      type: Type.STRING,
      description: 'Short 1-2 sentence explanation of why these categories fit the recipient.',
    },
  },
  required: ['categories', 'productTypes', 'keywords', 'considerations', 'reasoning'],
};

function buildDeterministicFallback(preferences, reason) {
  const interestKeywords = preferences.interests.map((item) => item.toLowerCase());
  const personalityHint = preferences.personality[0]?.toLowerCase() || 'thoughtful';

  return {
    intelligence: {
      categories: preferences.interests.slice(0, 4),
      productTypes: preferences.interests.map((interest) => `${interest} essentials`),
      keywords: [
        ...interestKeywords,
        `${preferences.occasion.toLowerCase()} gift`,
        `${personalityHint} gift`,
      ].slice(0, 8),
      considerations: [
        `Stay within ₹${preferences.minBudget}–₹${preferences.maxBudget} budget range.`,
        `Align gift utility with ${preferences.personality.join(', ')} traits for a ${preferences.relationship}.`,
      ],
      reasoning: `Selected categories directly from the recipient's stated interests (${preferences.interests.join(', ')}) and ${preferences.occasion} context.`,
    },
    aiStatus: {
      provider: 'deterministic-fallback',
      model: null,
      usedFallback: true,
      reason,
    },
  };
}

export async function interpretGiftPreferences(preferences) {
  if (!isGeminiConfigured()) {
    return buildDeterministicFallback(
      preferences,
      'GEMINI_API_KEY is not configured on the backend; using deterministic preference mapping.'
    );
  }

  const prompt = `
You are an expert gift strategist for The Gift Lab.
Analyze the recipient profile below and generate ONLY search intelligence (gift categories, generic product types, search keywords, considerations, and reasoning).

STRICT RULES:
- DO NOT invent specific fictional products, prices, availability, or URLs.
- Keep keywords practical for searching real retail marketplaces (Amazon India / Flipkart).
- Respect the recipient's age group, relationship, occasion, personality, interests, and INR budget range.

Recipient Profile:
- Age Group: ${preferences.ageGroup}${preferences.age ? ` (Age: ${preferences.age})` : ''}
- Interests & Hobbies: ${preferences.interests.join(', ')}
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
        temperature: 0.35,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      throw new Error('Gemini returned an empty response body.');
    }

    const parsedJson = JSON.parse(rawText);
    const validated = geminiOutputSchema.parse(parsedJson);

    return {
      intelligence: validated,
      aiStatus: {
        provider: 'gemini',
        model: env.gemini.model,
        usedFallback: false,
        reason: null,
      },
    };
  } catch (err) {
    console.warn('[GeminiService] Falling back to deterministic preference mapping:', err.message);
    return buildDeterministicFallback(
      preferences,
      `Gemini AI call failed (${err.message}); used deterministic preference mapping.`
    );
  }
}

