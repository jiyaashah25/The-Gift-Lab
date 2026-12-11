import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { BehaviorSubject, of, Subject } from 'rxjs';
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
      scoreBreakdown: { interest: 100, personality: 90, context: 100, budget: 88 },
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
      scoreBreakdown: { interest: 100, personality: 85, context: 100, budget: 82 },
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
      scoreBreakdown: { interest: 100, personality: 95, context: 100, budget: 90 },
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

  it('displays 6 aria-hidden skeleton cards while loading and removes them once loaded', () => {
    const state = TestBed.inject(GiftStateService);
    state.clearResult();

    const pending$ = new Subject<RecommendationResult>();
    getSearchHistoryByIdMock.mockReturnValue(pending$.asObservable());
    queryParams$.next(convertToParamMap({ searchId: 'pending-1' }));

    const fixture = TestBed.createComponent(RecommendationsComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const skeletons = el.querySelectorAll('[data-testid="recommendation-skeleton"]');
    expect(skeletons.length).toBe(6);
    expect(skeletons[0].parentElement?.getAttribute('aria-hidden')).toBe('true');

    pending$.next({
      searchId: 'pending-1',
      preferences: {
        ageGroup: 'young_adults',
        relationship: 'Friend',
        interests: ['Gaming'],
        personality: ['Creative'],
        occasion: 'Birthday',
        minBudget: 500,
        maxBudget: 5000,
      },
      intelligence: {
        categories: [],
        productTypes: [],
        keywords: [],
        considerations: [],
        reasoning: 'Loaded.',
      },
      recommendations: [],
      groupedRecommendations: [],
      meta: {
        aiStatus: { provider: 'gemini', model: null, usedFallback: false, reason: null },
        discoveryMeta: { providers: [], curatedFallbackUsed: false, curatedSource: null, totalCandidateCount: 0 },
        totalMatches: 0,
      },
    });
    pending$.complete();
    fixture.detectChanges();

    expect(el.querySelectorAll('[data-testid="recommendation-skeleton"]').length).toBe(0);
  });

  it('associates visible labels with all 3 filter dropdowns and preserves filtering', () => {
    const state = TestBed.inject(GiftStateService);
    state.setResult({
      searchId: 'filter-test',
      preferences: {
        ageGroup: 'young_adults',
        relationship: 'Friend',
        interests: ['Gaming', 'Books'],
        personality: ['Creative'],
        occasion: 'Birthday',
        minBudget: 500,
        maxBudget: 5000,
      },
      intelligence: {
        categories: ['Gaming', 'Books'],
        productTypes: [],
        keywords: [],
        considerations: [],
        reasoning: 'Filter test.',
      },
      recommendations: [
        {
          id: 'p1',
          title: 'Mouse',
          description: 'Gaming mouse',
          imageUrl: '/assets/gifts/electronics.svg',
          price: 2000,
          priceStatus: 'indicative',
          currency: 'INR',
          merchant: 'Amazon',
          productUrl: 'https://amazon.in/dp/1',
          category: 'Gaming',
          interests: ['Gaming'],
          personalityTags: [],
          occasionTags: [],
          availability: 'In Stock',
          lastVerifiedAt: null,
          source: 'curated',
          matchScore: 92,
          scoreBreakdown: { interest: 100, personality: 90, context: 90, budget: 90 },
          matchExplanation: 'Matches Gaming.',
        },
        {
          id: 'p2',
          title: 'Novel',
          description: 'Fiction novel',
          imageUrl: '/assets/gifts/books.svg',
          price: 600,
          priceStatus: 'indicative',
          currency: 'INR',
          merchant: 'Flipkart',
          productUrl: 'https://flipkart.com/p/2',
          category: 'Books',
          interests: ['Books'],
          personalityTags: [],
          occasionTags: [],
          availability: 'In Stock',
          lastVerifiedAt: null,
          source: 'curated',
          matchScore: 85,
          scoreBreakdown: { interest: 100, personality: 80, context: 80, budget: 80 },
          matchExplanation: 'Matches Books.',
        },
      ],
      groupedRecommendations: [],
      meta: {
        aiStatus: { provider: 'gemini', model: null, usedFallback: false, reason: null },
        discoveryMeta: { providers: [], curatedFallbackUsed: false, curatedSource: null, totalCandidateCount: 2 },
        totalMatches: 2,
      },
    });

    const fixture = TestBed.createComponent(RecommendationsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const merchantSelect = el.querySelector('#rec-merchant-filter') as HTMLSelectElement;
    const categorySelect = el.querySelector('#rec-category-filter') as HTMLSelectElement;
    const sortSelect = el.querySelector('#rec-sort-by') as HTMLSelectElement;

    expect(merchantSelect).toBeTruthy();
    expect(categorySelect).toBeTruthy();
    expect(sortSelect).toBeTruthy();
    expect(el.querySelector('label[for="rec-merchant-filter"]')?.textContent?.trim()).toBe('Merchant:');
    expect(el.querySelector('label[for="rec-category-filter"]')?.textContent?.trim()).toBe('Category:');
    expect(el.querySelector('label[for="rec-sort-by"]')?.textContent?.trim()).toBe('Sort:');

    component.merchantFilter.set('Flipkart');
    fixture.detectChanges();
    expect(component.filteredProducts().map((p) => p.id)).toEqual(['p2']);

    component.merchantFilter.set('ALL');
    component.sortBy.set('price_asc');
    fixture.detectChanges();
    expect(component.filteredProducts().map((p) => p.id)).toEqual(['p2', 'p1']);
  });

  describe('interest fallback', () => {
    function fallbackProduct(): RecommendedProduct {
      return {
        id: 'fb-1',
        title: 'Anniversary Journal',
        description: 'A hardbound journal.',
        imageUrl: '/assets/gifts/books.svg',
        imageType: 'category-illustration',
        price: 899,
        priceStatus: 'verified',
        currency: 'INR',
        merchant: 'Amazon',
        productUrl: 'https://www.amazon.in/dp/B000GAYQJ0',
        category: 'Stationery',
        interests: ['Stationery'],
        personalityTags: ['Romantic'],
        occasionTags: ['Anniversary'],
        availability: 'in_stock',
        lastVerifiedAt: null,
        matchedInterests: [],
        primaryInterest: 'Stationery',
        matchScore: 47,
        scoreBreakdown: { interest: 0, personality: 80, context: 90, budget: 85 },
        matchExplanation: 'Not a direct Books and Literature match, but a related Stationery pick.',
        source: 'curated',
        fallbackMatch: {
          kind: 'adjacent-interest',
          relatedInterest: 'Books and Literature',
          adjacentCategory: 'Stationery',
        },
      };
    }

    function resultWith(
      groups: RecommendationResult['groupedRecommendations'],
      recommendations: RecommendedProduct[]
    ): RecommendationResult {
      return {
        searchId: 'fb-search',
        preferences: {
          age: 19,
          ageGroup: 'teens',
          relationship: 'Boyfriend',
          interests: ['Books and Literature'],
          personality: ['Romantic'],
          occasion: 'Anniversary',
          minBudget: 100,
          maxBudget: 8000,
        },
        intelligence: {
          categories: ['Books and Literature'],
          productTypes: [],
          keywords: [],
          considerations: [],
          reasoning: 'Test reasoning.',
        },
        recommendations,
        groupedRecommendations: groups,
        meta: {
          aiStatus: { provider: 'rules-fallback', model: null, usedFallback: true, reason: null },
          discoveryMeta: {
            providers: [],
            curatedFallbackUsed: true,
            curatedSource: 'curated-local-verified',
            totalCandidateCount: 1,
          },
          totalMatches: recommendations.length,
        },
      };
    }

    it('explains plainly that nothing matched the selected interests when closest alternatives are shown', () => {
      const state = TestBed.inject(GiftStateService);
      const product = fallbackProduct();
      state.setResult(
        resultWith(
          [
            {
              interest: 'Closest verified alternatives',
              kind: 'fallback',
              count: 1,
              emptyReason: null,
              note: 'No verified products matched "Books and Literature" within ₹100–₹8,000 for this recipient. They are not direct matches for your selected interests.',
              items: [product],
            },
          ],
          [product]
        )
      );

      const fixture = TestBed.createComponent(RecommendationsComponent);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const notice = el.querySelector('[data-testid="fallback-notice"]');

      expect(notice).not.toBeNull();
      expect(notice!.textContent).toContain('No exact interest matches');
      expect(notice!.textContent).toContain('not direct matches for your selected interests');
      expect(el.textContent).toContain('Closest verified alternatives');
      expect(el.textContent).toContain('Anniversary Journal');
      expect(el.textContent).toContain('Closest fit');
      expect(el.textContent).not.toContain('47% Match');
      expect(el.textContent).not.toContain('No verified products matched those strict interest');
    });

    it('shows no fallback notice for ordinary interest matches', () => {
      const state = TestBed.inject(GiftStateService);
      const product = { ...fallbackProduct(), fallbackMatch: undefined, matchedInterests: ['Books and Literature'] };
      state.setResult(
        resultWith(
          [{ interest: 'Books and Literature', count: 1, emptyReason: null, items: [product] }],
          [product]
        )
      );

      const fixture = TestBed.createComponent(RecommendationsComponent);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('[data-testid="fallback-notice"]')).toBeNull();
      expect(el.textContent).toContain('Anniversary Journal');
    });

    it('keeps the existing empty state when there are no products at all', () => {
      const state = TestBed.inject(GiftStateService);
      state.setResult(
        resultWith(
          [
            {
              interest: 'Books and Literature',
              count: 0,
              emptyReason: 'No verified products matched "Books and Literature" within ₹100–₹8,000.',
              items: [],
            },
          ],
          []
        )
      );

      const fixture = TestBed.createComponent(RecommendationsComponent);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelector('[data-testid="fallback-notice"]')).toBeNull();
      expect(el.textContent).toContain('No verified products matched those strict interest');
    });
  });
});