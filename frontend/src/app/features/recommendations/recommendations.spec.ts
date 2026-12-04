import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { RecommendationsComponent } from './recommendations';
import { GiftStateService } from '../../core/services/gift-state.service';
import { ApiService } from '../../core/services/api.service';
import { RecommendationResult, RecommendedProduct } from '../../core/models/gift.models';

describe('RecommendationsComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecommendationsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ApiService,
          useValue: {
            getWishlist: () => of([]),
          },
        },
      ],
    }).compileComponents();
  });

  it('renders grouped recommendations under their respective selected interest headings', () => {
    const state = TestBed.inject(GiftStateService);

    const gamingProduct: RecommendedProduct = {
      id: 'g-1',
      title: 'Logitech G304 Lightspeed Wireless Gaming Mouse',
      description: 'HERO 12K sensor wireless gaming mouse.',
      imageUrl: '/assets/gifts/electronics.svg',
      imageType: 'category-illustration',
      price: 2795,
      priceStatus: 'indicative',
      currency: 'INR',
      merchant: 'Amazon',
      productUrl: 'https://www.amazon.in/dp/B07G98H6PM',
      category: 'Gaming',
      interests: ['Gaming'],
      personalityTags: ['Gamer', 'Tech-savvy'],
      occasionTags: ['Birthday'],
      availability: 'Check merchant page',
      lastVerifiedAt: null,
      matchedInterests: ['Gaming'],
      primaryInterest: 'Gaming',
      matchScore: 91,
      scoreBreakdown: { interest: 100, personality: 90, occasion: 100, budget: 88 },
      matchExplanation: 'Matches Gaming, fits budget.',
      source: 'curated',
    };

    const photoProduct: RecommendedProduct = {
      id: 'p-1',
      title: 'Digitek Aluminum Camera Tripod with Phone Holder',
      description: 'Lightweight photography tripod.',
      imageUrl: '/assets/gifts/electronics.svg',
      imageType: 'category-illustration',
      price: 1599,
      priceStatus: 'indicative',
      currency: 'INR',
      merchant: 'Amazon',
      productUrl: 'https://www.amazon.in/dp/B074CWD7MS',
      category: 'Photography',
      interests: ['Photography'],
      personalityTags: ['Creative', 'Travel enthusiast'],
      occasionTags: ['Birthday'],
      availability: 'Check merchant page',
      lastVerifiedAt: null,
      matchedInterests: ['Photography'],
      primaryInterest: 'Photography',
      matchScore: 89,
      scoreBreakdown: { interest: 100, personality: 85, occasion: 100, budget: 82 },
      matchExplanation: 'Matches Photography, fits budget.',
      source: 'curated',
    };

    const mockResult: RecommendationResult = {
      searchId: 'search-1',
      preferences: {
        recipientName: 'Aarav',
        ageGroup: 'young_adults',
        relationship: 'Best Friend',
        interests: ['Gaming', 'Photography', 'Astronomy'],
        personality: ['Tech-savvy', 'Creative'],
        occasion: 'Birthday',
        minBudget: 1000,
        maxBudget: 15000,
      },
      intelligence: {
        categories: ['Gaming', 'Photography'],
        productTypes: ['gaming accessories', 'camera tripods'],
        keywords: ['gaming mouse', 'camera tripod'],
        considerations: ['Strict interest alignment'],
        reasoning: 'Selected directly from strict recipient interests.',
      },
      recommendations: [gamingProduct, photoProduct],
      groupedRecommendations: [
        {
          interest: 'Gaming',
          count: 1,
          emptyReason: null,
          items: [gamingProduct],
        },
        {
          interest: 'Photography',
          count: 1,
          emptyReason: null,
          items: [photoProduct],
        },
        {
          interest: 'Astronomy',
          count: 0,
          emptyReason: 'No verified products matched "Astronomy" within ₹1,000–₹15,000.',
          items: [],
        },
      ],
      meta: {
        aiStatus: {
          provider: 'rules-fallback',
          model: null,
          usedFallback: true,
          reason: 'GEMINI_API_KEY not configured',
        },
        discoveryMeta: {
          providers: [],
          curatedFallbackUsed: true,
          curatedSource: 'firestore-curated',
          totalCandidateCount: 2,
        },
        totalMatches: 2,
      },
    };

    state.setResult(mockResult);

    const fixture = TestBed.createComponent(RecommendationsComponent);
    fixture.detectChanges();
    const html = (fixture.nativeElement as HTMLElement).textContent || '';

    expect(html).toContain('Gaming');
    expect(html).toContain('Logitech G304 Lightspeed Wireless Gaming Mouse');
    expect(html).toContain('Photography');
    expect(html).toContain('Digitek Aluminum Camera Tripod with Phone Holder');
    expect(html).toContain('Astronomy');
    expect(html).toContain('No verified products matched "Astronomy"');
  });
});
