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
  | 'Blue Tokai'
  | 'Sleepy Owl'
  | 'Snitch'
  | 'Mokobara'
  | 'Bombay Shaving Company'
  | 'Mamaearth'
  | 'Curated'
  | (string & {});

const MERCHANT_BADGE_CLASSES: Record<string, string> = {
  Amazon: 'bg-[#1a1816] text-white',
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
  'Blue Tokai': 'bg-[#2f4a3a] text-white',
  'Sleepy Owl': 'bg-[#3b3a6b] text-white',
  Snitch: 'bg-[#1f1f1f] text-white',
  Mokobara: 'bg-[#5a6b4a] text-white',
  'Bombay Shaving Company': 'bg-[#8a2f2f] text-white',
  Mamaearth: 'bg-[#2f7a56] text-white',
};

export function getMerchantBadgeClass(merchant: string): string {
  return MERCHANT_BADGE_CLASSES[merchant] || 'bg-[#453f3a] text-white';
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

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  bio: string;
  preferredCurrency: 'INR' | 'USD';
  notificationEmail?: string;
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
  occasion: number;
  budget: number;
}

export interface RecommendedProduct {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  imageType?: 'marketplace' | 'category-illustration' | 'placeholder';
  secondaryImageUrl?: string | null;
  price: number | null;
  compareAtPrice?: number | null;
  discountPercent?: number | null;
  priceStatus: 'verified' | 'indicative' | 'unavailable';
  currency: string;
  merchant: MerchantName;
  productUrl: string;
  category: string;
  interests: string[];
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
}

export interface InterestRecommendationGroup {
  interest: string;
  items: RecommendedProduct[];
  count: number;
  emptyReason: string | null;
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
  inviteCode: string;
  ideas: PlanIdea[];
  createdAt: string;
  updatedAt: string;
}

export interface Occasion {
  id: string;
  userId: string;
  recipientName: string;
  occasionType: string;
  occasionDate: string;
  reminderEnabled: boolean;
  remindDaysBefore: number;
  notes: string;
  daysLeft?: number;
  createdAt: string;
  updatedAt: string;
}

export type GiftCardTheme = 'terracotta-warm' | 'botanical-sage' | 'midnight-gold' | 'berry-blush';

export interface DigitalGiftCard {
  id: string;
  userId: string;
  recipientName: string;
  senderName: string;
  occasion: string;
  message: string;
  theme: GiftCardTheme;
  disclaimer: string;
  createdAt: string;
}