import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { BehaviorSubject, of } from 'rxjs';
import { vi } from 'vitest';
import { RecommendationsComponent } from './recommendations';
import { GiftStateService } from '../../core/services/gift-state.service';
import { ApiService } from '../../core/services/api.service';
import { RecommendationResult, RecommendedProduct } from '../../core/models/gift.models';

describe('RecommendationsComponent', () => {
  const queryParams$ = new BehaviorSubject(convertToParamMap({}));
  let getSearchHistoryByIdMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryParams$.next(convertToParamMap({}));
    getSearchHistoryByIdMock = vi.fn();
    await TestBed.configureTestingModule({
      imports: [RecommendationsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParams$.asObservable() },
        },
        {
          provide: ApiService,
          useValue: {
            getWishlist: () => of([]),
            getSearchHistoryById: getSearchHistoryByIdMock,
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

  it('loads saved search recommendations by searchId after refresh/logout and supports Search Again', () => {
    const state = TestBed.inject(GiftStateService);
    state.clearResult();

    const savedProduct: RecommendedProduct = {
      id: 'saved-1',
      title: 'Kindle Paperwhite 16 GB',
      description: 'Glare-free 6.8 inch display e-reader.',
      imageUrl: '/assets/gifts/books.svg',
      imageType: 'category-illustration',
      price: 14999,
      priceStatus: 'indicative',
      currency: 'INR',
      merchant: 'Amazon',
      productUrl: 'https://www.amazon.in/dp/B09TMN58KL',
      category: 'E-Readers',
      interests: ['Books and Literature'],
      personalityTags: ['Bookworm'],
      occasionTags: ['Birthday'],
      availability: 'In Stock',
      lastVerifiedAt: null,
      matchedInterests: ['Books and Literature'],
      primaryInterest: 'Books and Literature',
      matchScore: 96,
      scoreBreakdown: { interest: 100, personality: 95, occasion: 100, budget: 90 },
      matchExplanation: 'Matches Books and Literature.',
      source: 'curated',
    };

    const archivedResult: RecommendationResult = {
      searchId: 'archived-99',
      preferences: {
        recipientName: 'Sanya',
        ageGroup: 'young_adults',
        gender: 'Female',
        relationship: 'Best Friend',
        interests: ['Books and Literature'],
        personality: ['Bookworm'],
        occasion: 'Birthday',
        minBudget: 1000,
        maxBudget: 16000,
      },
      intelligence: {
        categories: ['Reading'],
        productTypes: ['e-reader'],
        keywords: ['kindle'],
        considerations: [],
        reasoning: 'Loaded from original search.',
      },
      recommendations: [savedProduct],
      groupedRecommendations: [
        {
          interest: 'Books and Literature',
          items: [savedProduct],
          count: 1,
          emptyReason: null,
        },
      ],
      meta: {
        aiStatus: { provider: 'gemini', model: 'gemini-2.5-flash-lite', usedFallback: false, reason: null },
        discoveryMeta: { providers: [], curatedFallbackUsed: false, curatedSource: 'curated', totalCandidateCount: 1 },
        totalMatches: 1,
      },
    };

    getSearchHistoryByIdMock.mockReturnValue(of(archivedResult));
    queryParams$.next(convertToParamMap({ searchId: 'archived-99' }));

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(RecommendationsComponent);
    fixture.detectChanges();

    expect(getSearchHistoryByIdMock).toHaveBeenCalledWith('archived-99');
    const html = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(html).toContain('Kindle Paperwhite 16 GB');
    expect(html).toContain('Gifts for Sanya');

    const searchAgainBtn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button')
    ).find((b) => b.textContent?.includes('Search Again'));
    expect(searchAgainBtn).toBeTruthy();
    searchAgainBtn!.click();

    expect(state.prefillPreferences()?.recipientName).toBe('Sanya');
    expect(navSpy).toHaveBeenCalledWith(['/quiz'], { queryParams: { searchId: 'archived-99' } });
  });
});
