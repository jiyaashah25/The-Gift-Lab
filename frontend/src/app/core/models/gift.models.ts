export type AgeGroup = 'kids' | 'teens' | 'young_adults' | 'adults' | 'seniors';
export type RecipientGender = 'Male' | 'Female' | 'Other';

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
  price: number | null;
  priceStatus: 'verified' | 'indicative' | 'unavailable';
  currency: string;
  merchant: 'Amazon' | 'Flipkart' | 'Curated';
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
    merchant: 'Amazon' | 'Flipkart' | 'Curated';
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
  merchant: 'Amazon' | 'Flipkart' | 'Curated';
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

