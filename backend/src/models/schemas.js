import { z } from 'zod';
import { SUPPORTED_MERCHANTS } from '../services/products/productNormalizer.js';

const imageUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith('/assets/')) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Invalid product image URL or asset path.' }
  );

const normalizedTagArray = (itemMaxLen, emptyMessage) =>
  z
    .array(z.string().trim().min(1, 'Invalid empty option').max(itemMaxLen))
    .transform((items) => Array.from(new Set(items)))
    .refine((items) => items.length >= 1, { message: emptyMessage });

const normalizedOptionalTagArray = (itemMaxLen) =>
  z
    .array(z.string().trim().min(1, 'Invalid empty tag').max(itemMaxLen))
    .transform((items) => Array.from(new Set(items)))
    .optional()
    .default([]);

// Mirrors the quiz's age buckets (frontend gift-quiz.ts). An exact age must fall inside its group.
export const AGE_GROUP_RANGES = {
  kids: { min: 1, max: 12 },
  teens: { min: 13, max: 19 },
  young_adults: { min: 20, max: 30 },
  adults: { min: 31, max: 59 },
  seniors: { min: 60, max: 120 },
};

export const recommendRequestSchema = z
  .object({
    recipientName: z.string().max(80).optional().default(''),
    age: z.number().int().min(1).max(120).optional(),
    ageGroup: z.enum(['kids', 'teens', 'young_adults', 'adults', 'seniors']),
    gender: z.enum(['Male', 'Female', 'Other'], {
      required_error: "Please select the recipient's gender.",
      invalid_type_error: 'Gender must be Male, Female, or Other.',
    }),
    interests: normalizedTagArray(60, 'Select at least one interest'),
    subInterests: normalizedOptionalTagArray(60),
    personality: normalizedTagArray(50, 'Select at least one personality trait'),
    relationship: z.string().trim().min(2, 'Relationship is required').max(60),
    occasion: z.string().trim().min(2, 'Occasion is required').max(60),
    romanticIntent: z.boolean().optional().default(false),
    minBudget: z.number().min(0, 'Minimum budget cannot be negative').max(1000000),
    maxBudget: z.number().positive('Maximum budget must be greater than 0').max(1000000),
    notes: z.string().max(300).optional().default(''),
    allowBroaderSuggestions: z.boolean().optional().default(false),
  })
  .refine((data) => data.maxBudget >= data.minBudget, {
    message: 'Maximum budget must be greater than or equal to minimum budget.',
    path: ['maxBudget'],
  })
  .refine(
    (data) => {
      if (data.age === undefined) return true;
      const range = AGE_GROUP_RANGES[data.ageGroup];
      return Boolean(range) && data.age >= range.min && data.age <= range.max;
    },
    {
      message: 'Age does not match the selected age group.',
      path: ['age'],
    }
  )
  .refine((data) => !data.romanticIntent || data.age !== undefined, {
    message: 'An exact age is required for romantic gift suggestions.',
    path: ['age'],
  });

// No zod defaults here on purpose: an omitted field must stay omitted so a partial PUT
// (for example, name only) does not overwrite the stored bio or currency.
export const userProfileUpdateSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  bio: z.string().max(300).optional(),
  preferredCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Preferred currency must be a 3-letter ISO code.')
    .optional(),
  notificationEmail: z.string().email().optional().or(z.literal('')),
  // true: the user confirms they are 18+ (stored with a timestamp). false: withdraws consent.
  adultConsent: z.boolean().optional(),
});

export const wishlistItemSchema = z.object({
  productId: z.string().min(1).max(120),
  title: z.string().min(2).max(200),
  description: z.string().max(600).optional().default(''),
  imageUrl: imageUrlSchema.default('/assets/gifts/placeholder.svg'),
  imageType: z.enum(['marketplace', 'category-illustration', 'placeholder']).optional(),
  price: z.number().nonnegative().nullable(),
  priceStatus: z.enum(['verified', 'indicative', 'unavailable']).default('verified'),
  currency: z.string().min(3).max(5).default('INR'),
  merchant: z.enum(SUPPORTED_MERCHANTS),
  productUrl: z.string().url(),
  category: z.string().min(1).max(80),
  matchScore: z.number().min(0).max(100).optional(),
});

export const planCreateSchema = z.object({
  title: z.string().min(2).max(100),
  recipientName: z.string().min(1).max(80),
  occasion: z.string().min(2).max(60),
  targetDate: z.string().max(30).optional().default(''),
  budgetLimit: z.number().min(0).max(1000000).optional().default(0),
  description: z.string().max(400).optional().default(''),
});

export const planUpdateSchema = z.object({
  title: z.string().min(2).max(100).optional(),
  recipientName: z.string().min(1).max(80).optional(),
  occasion: z.string().min(2).max(60).optional(),
  targetDate: z.string().max(30).optional(),
  budgetLimit: z.number().min(0).max(1000000).optional(),
  description: z.string().max(400).optional(),
  newIdea: z
    .object({
      title: z.string().min(2).max(150),
      note: z.string().max(300).optional().default(''),
      productUrl: z.string().url().optional().or(z.literal('')),
      estimatedPrice: z.number().min(0).nullable().optional(),
      merchant: z.string().max(40).optional().default(''),
      productId: z.string().max(120).optional().default(''),
    })
    .optional(),
  toggleIdeaId: z.string().optional(),
  removeIdeaId: z.string().optional(),
  collaboratorEmail: z.string().trim().toLowerCase().email('Enter a valid email address.').optional(),
});

export const planInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});

export const planInvitationTokenSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid invitation token.'),
});

export const VALID_REMINDER_OFFSETS = [7, 3, 1, 0];

function isValidCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const reminderOffsetsSchema = z
  .array(
    z.number().int().refine((v) => VALID_REMINDER_OFFSETS.includes(v), {
      message: 'Reminder offset must be 7, 3, 1, or 0 days.',
    })
  )
  .transform((items) => Array.from(new Set(items)).sort((a, b) => b - a));

export const occasionCreateSchema = z.object({
  recipientName: z.string().trim().min(1).max(80),
  occasionType: z.string().trim().min(2).max(60),
  occasionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .refine(isValidCalendarDate, 'Invalid calendar date.'),
  reminderEnabled: z.boolean().default(true),
  reminderOffsets: reminderOffsetsSchema.optional(),
  remindDaysBefore: z.number().int().min(0).max(30).optional(),
  isRecurring: z.boolean().optional(),
  notes: z.string().max(300).optional().default(''),
});

export const occasionUpdateSchema = occasionCreateSchema.partial();

export const GIFT_CARD_THEMES = [
  'terracotta-warm',
  'botanical-sage',
  'midnight-gold',
  'berry-blush',
  'prussian-navy',
  'plum-burgundy',
  'burnished-amber',
  'slate-charcoal',
  'dusty-rose',
  'ivory-parchment',
];

export const GIFT_CARD_TEMPLATES = ['classic', 'minimal', 'corners', 'centered'];

export const GIFT_CARD_TONES = [
  'auto',
  'gold',
  'ivory',
  'espresso',
  'rose',
  'sage',
  'copper',
  'sky',
  'plum',
];

export const giftCardCreateSchema = z.object({
  recipientName: z.string().min(1).max(80),
  senderName: z.string().min(1).max(80),
  occasion: z.string().min(2).max(60),
  message: z.string().min(5).max(500),
  theme: z.enum(GIFT_CARD_THEMES).default('terracotta-warm'),
  template: z.enum(GIFT_CARD_TEMPLATES).default('classic'),
  borderTone: z.enum(GIFT_CARD_TONES).default('auto'),
  accentTone: z.enum(GIFT_CARD_TONES).default('auto'),
  textTone: z.enum(GIFT_CARD_TONES).default('auto'),
});

export const feedbackSchema = z.object({
  searchId: z.string().trim().min(1).max(120),
  productId: z.string().trim().min(1).max(200),
  action: z.enum(['opened', 'saved', 'dismissed']),
  rank: z.number().int().min(1).max(100),
  matchScore: z.number().min(0).max(100).optional(),
  scoreBreakdown: z
    .record(z.string().max(40), z.number().min(0).max(100))
    .refine((value) => Object.keys(value).length <= 12, 'Too many score components.')
    .optional(),
});