export type AgeGroup = 'kids' | 'teens' | 'young_adults' | 'adults' | 'seniors';
export type RecipientGender = 'Male' | 'Female' | 'Other';
export type MerchantName =
  | 'Amazon'
  | 'Flipkart'
  | 'Myntra'
  | 'Nykaa'
  | 'Ajio'
  | 'Croma'
  | 'Decathlon'
  | 'Tata CLiQ'
  | 'Ferns N Petals'
  | 'IGP'
  | 'Chumbak'
  | 'boAt'
  | 'GIVA'
  | 'Crossword'
  | 'Hamleys'
  | 'Pepperfry'
  | 'Ugaoo'
  | 'Vahdam'
  | 'Heads Up For Tails'
  | 'LEGO'
  | 'Meesho'
  | 'Westside'
  | 'H&M'
  | 'Tira'
  | 'Savana'
  | 'Curated'
  | (string & {});

const MERCHANT_BADGE_CLASSES: Record<string, string> = {
  Amazon: 'bg-[#35251F] text-[#FFFFFF]',
  Flipkart: 'bg-[#2874f0] text-white',
  Myntra: 'bg-[#d6245d] text-white',
  Nykaa: 'bg-[#c4246f] text-white',
  Ajio: 'bg-[#2c4152] text-white',
  Croma: 'bg-[#0f6b63] text-white',
  Decathlon: 'bg-[#0073b6] text-white',
  'Tata CLiQ': 'bg-[#7d1844] text-white',
  'Ferns N Petals': 'bg-[#4f6f42] text-white',
  IGP: 'bg-[#a63e2e] text-white',
  Chumbak: 'bg-[#b84a39] text-white',
  boAt: 'bg-[#c72026] text-white',
  GIVA: 'bg-[#6b3c5c] text-white',
  Crossword: 'bg-[#8c5a18] text-white',
  Hamleys: 'bg-[#b31b2c] text-white',
  Pepperfry: 'bg-[#c24d18] text-white',
  Ugaoo: 'bg-[#2d6a4f] text-white',
  Vahdam: 'bg-[#61522b] text-white',
  'Heads Up For Tails': 'bg-[#7c4d35] text-white',
  LEGO: 'bg-[#b32119] text-white',
  Meesho: 'bg-[#9b1b5e] text-white',
  Westside: 'bg-[#292524] text-white',
  'H&M': 'bg-[#cd2026] text-white',
  Tira: 'bg-[#b4366b] text-white',
  Savana: 'bg-[#6d4c7d] text-white',
};

export function getMerchantBadgeClass(merchant: string): string {
  return MERCHANT_BADGE_CLASSES[merchant] || 'bg-[#795747] text-[#FFFFFF]';
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ path: string; message: string }>;
  };
}

export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
  flag: string;
  decimals: number;
}

export interface ExchangeRatesPayload {
  base: string;
  date: string | null;
  fetchedAt: string | null;
  stale: boolean;
  ratesAvailable: boolean;
  rates: Record<string, number>;
  currencies: CurrencyOption[];
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  bio: string;
  preferredCurrency: string;
  notificationEmail?: string;
  // Set by the server when the user confirms (or withdraws) 18+ consent. Never sent by the client as proof.
  adultConsent?: { confirmed: boolean; confirmedAt?: string; withdrawnAt?: string };
  createdAt: string;
  updatedAt: string;
}

export interface GiftPreferences {
  recipientName?: string;
  age?: number;
  ageGroup: AgeGroup;
  gender?: RecipientGender;
  interests: string[];
  subInterests?: string[];
  personality: string[];
  relationship: string;
  occasion: string;
  romanticIntent?: boolean;
  minBudget: number;
  maxBudget: number;
  notes?: string;
  allowBroaderSuggestions?: boolean;
}

export interface AiIntelligence {
  categories: string[];
  productTypes: string[];
  keywords: string[];
  considerations: string[];
  reasoning: string;
}

export interface ScoreBreakdown {
  interest: number;
  personality: number;
  context: number;
  budget: number;
}

export interface RecommendedProduct {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  imageType?: 'marketplace' | 'category-illustration' | 'placeholder';
  secondaryImageUrl?: string | null;
  images?: string[];
  price: number | null;
  compareAtPrice?: number | null;
  discountPercent?: number | null;
  priceStatus: 'verified' | 'indicative' | 'unavailable';
  currency: string;
  merchant: MerchantName;
  productUrl: string;
  category: string;
  interests: string[];
  giftingIntentTags?: string[];
  matchedGiftingIntents?: string[];
  personalityTags: string[];
  occasionTags: string[];
  availability: string;
  lastVerifiedAt: string | null;
  source: string;
  matchScore: number;
  scoreBreakdown: ScoreBreakdown;
  matchExplanation: string;
  matchedInterests?: string[];
  primaryInterest?: string;
  /** Present only on fallback products, which do not match any selected interest. */
  fallbackMatch?: FallbackMatch;
}

export interface FallbackMatch {
  kind: 'adjacent-interest' | 'occasion-relationship';
  /** The selected interest this product is related to (adjacent-interest only). */
  relatedInterest?: string;
  /** The related category the product genuinely belongs to (adjacent-interest only). */
  adjacentCategory?: string;
}

export interface InterestRecommendationGroup {
  interest: string;
  items: RecommendedProduct[];
  count: number;
  emptyReason: string | null;
  /** Nearby categories with products, shown when this interest has none. */
  suggestedInterests?: string[];
  /** 'fallback' marks closest-alternative products shown when no selected interest matched. */
  kind?: 'fallback';
  /** Plain-language explanation shown to the user for a fallback group. */
  note?: string | null;
}

export interface RecommendationMeta {
  aiStatus: {
    provider: string;
    model: string | null;
    usedFallback: boolean;
    reason: string | null;
  };
  discoveryMeta: {
    providers: Array<{
      provider: string;
      configured: boolean;
      used: boolean;
      count?: number;
      reason: string | null;
    }>;
    curatedFallbackUsed: boolean;
    curatedSource: string | null;
    totalCandidateCount: number;
  };
  totalMatches: number;
}

export interface RecommendationResult {
  searchId: string | null;
  preferences: GiftPreferences;
  intelligence: AiIntelligence;
  recommendations: RecommendedProduct[];
  groupedRecommendations?: InterestRecommendationGroup[];
  meta: RecommendationMeta;
}

export interface GiftSearchHistory {
  id: string;
  userId: string;
  preferences: GiftPreferences;
  aiIntelligence: AiIntelligence;
  recommendationIds?: string[];
  totalMatches?: number;
  recommendationsPreview?: Array<{
    id: string;
    title: string;
    price: number | null;
    priceStatus: 'verified' | 'indicative' | 'unavailable';
    merchant: MerchantName;
    matchScore: number;
    productUrl: string;
    imageUrl: string;
  }>;
  createdAt: string;
}

export interface WishlistItem {
  id: string;
  userId: string;
  productId: string;
  title: string;
  description: string;
  imageUrl: string;
  imageType?: 'marketplace' | 'category-illustration' | 'placeholder';
  price: number | null;
  priceStatus: 'verified' | 'indicative' | 'unavailable';
  currency: string;
  merchant: MerchantName;
  productUrl: string;
  category: string;
  matchScore?: number;
  createdAt: string;
}

export interface PlanIdea {
  id: string;
  title: string;
  note: string;
  productUrl?: string;
  estimatedPrice?: number | null;
  merchant?: string;
  productId?: string;
  addedByUid: string;
  addedByName: string;
  picked: boolean;
  createdAt: string;
}

export interface SharedPlan {
  id: string;
  title: string;
  recipientName: string;
  occasion: string;
  targetDate: string;
  budgetLimit: number;
  description: string;
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  collaboratorIds: string[];
  collaborators: Array<{ uid: string; email: string; name: string; joinedAt: string }>;
  ideas: PlanIdea[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedPlanInvitation {
  id: string;
  planId: string;
  inviteeEmail: string;
  invitedByName: string;
  status: 'pending';
  createdAt: string;
  expiresAt: string;
}

export interface SharedPlanInvitationPreview {
  invitationId: string;
  planId: string;
  planTitle: string;
  occasion: string;
  invitedByName: string;
  expiresAt: string;
}

export interface Occasion {
  id: string;
  userId: string;
  recipientName: string;
  occasionType: string;
  occasionDate: string;
  reminderEnabled: boolean;
  remindDaysBefore: number;
  reminderOffsets?: number[];
  isRecurring?: boolean;
  nextOccurrenceDate?: string;
  notes: string;
  daysLeft?: number | null;
  createdAt: string;
  updatedAt: string;
}

export type GiftCardTheme =
  | 'terracotta-warm'
  | 'botanical-sage'
  | 'midnight-gold'
  | 'berry-blush'
  | 'prussian-navy'
  | 'plum-burgundy'
  | 'burnished-amber'
  | 'slate-charcoal'
  | 'dusty-rose'
  | 'ivory-parchment';

export type GiftCardTemplate = 'classic' | 'minimal' | 'corners' | 'centered';

/** 'auto' keeps the theme's own colour; the rest are curated hex tones. */
export type GiftCardTone =
  | 'auto'
  | 'gold'
  | 'ivory'
  | 'espresso'
  | 'rose'
  | 'sage'
  | 'copper'
  | 'sky'
  | 'plum';

export interface DigitalGiftCard {
  id: string;
  userId: string;
  recipientName: string;
  senderName: string;
  occasion: string;
  message: string;
  theme: GiftCardTheme;
  /** Optional for cards created before templates and colour tones existed. */
  template?: GiftCardTemplate;
  borderTone?: GiftCardTone;
  accentTone?: GiftCardTone;
  textTone?: GiftCardTone;
  disclaimer: string;
  createdAt: string;
}