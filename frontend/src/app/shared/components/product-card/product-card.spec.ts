import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ProductCardComponent } from './product-card';
import { RecommendedProduct } from '../../../core/models/gift.models';

function buildProduct(overrides: Partial<RecommendedProduct> = {}): RecommendedProduct {
  return {
    id: 'prod-1',
    title: 'GIVA Sterling Silver Minimal Ring',
    description: 'Clean sterling silver everyday ring.',
    imageUrl: 'https://cdn.shopify.com/1.jpg',
    imageType: 'marketplace',
    secondaryImageUrl: 'https://cdn.shopify.com/2.jpg',
    images: [
      'https://cdn.shopify.com/1.jpg',
      'https://cdn.shopify.com/2.jpg',
      'https://cdn.shopify.com/3.jpg',
    ],
    price: 1999,
    priceStatus: 'verified',
    currency: 'INR',
    merchant: 'GIVA',
    productUrl: 'https://www.giva.co/products/test',
    category: 'Jewellery & Accessories',
    interests: ['Jewellery'],
    personalityTags: ['Minimalist'],
    occasionTags: ['Birthday'],
    availability: 'in_stock',
    lastVerifiedAt: '2026-12-07',
    source: 'shopify-storefront-api',
    matchScore: 92,
    scoreBreakdown: { interest: 100, personality: 85, context: 100, budget: 90 },
    matchExplanation: 'Matches Jewellery.',
    ...overrides,
  };
}

describe('ProductCardComponent multi-image carousel', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductCardComponent],
    }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders indicator circles for each image and switches slides manually via dots and arrows', () => {
    const fixture = TestBed.createComponent(ProductCardComponent);
    fixture.componentRef.setInput('product', buildProduct());
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const dots = el.querySelectorAll('[role="tablist"] button');
    expect(dots.length).toBe(3);
    expect(dots[0].getAttribute('aria-selected')).toBe('true');

    // Click third indicator dot manually
    (dots[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.safeIndex()).toBe(2);
    expect(dots[2].getAttribute('aria-selected')).toBe('true');

    // Click previous arrow
    const prevBtn = el.querySelector('button[aria-label="Previous product image"]') as HTMLButtonElement;
    prevBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.safeIndex()).toBe(1);
  });

  it('cycles through multiple images automatically on hover interval and stops on mouseleave', () => {
    vi.useFakeTimers();

    const fixture = TestBed.createComponent(ProductCardComponent);
    fixture.componentRef.setInput('product', buildProduct());
    fixture.componentRef.setInput('hoverIntervalMs', 1000);
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('[role="region"]')?.parentElement as HTMLElement;
    expect(fixture.componentInstance.safeIndex()).toBe(0);

    container.dispatchEvent(new Event('mouseenter'));
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(fixture.componentInstance.safeIndex()).toBe(1);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(fixture.componentInstance.safeIndex()).toBe(2);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(fixture.componentInstance.safeIndex()).toBe(0);

    container.dispatchEvent(new Event('mouseleave'));
    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(fixture.componentInstance.safeIndex()).toBe(0);
  });

  it('hides indicator dots when a product has only one image', () => {
    const fixture = TestBed.createComponent(ProductCardComponent);
    fixture.componentRef.setInput(
      'product',
      buildProduct({
        secondaryImageUrl: null,
        images: ['https://cdn.shopify.com/1.jpg'],
      })
    );
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('[role="tablist"] button').length).toBe(0);
    expect(el.querySelector('button[aria-label="Next product image"]')).toBeNull();
  });

  it('labels products priced below the preferred minimum as budget-friendly alternatives', () => {
    const fixture = TestBed.createComponent(ProductCardComponent);
    fixture.componentRef.setInput('product', buildProduct({ price: 499 }));
    fixture.componentRef.setInput('minBudget', 500);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Budget-friendly alternative');

    fixture.componentRef.setInput('product', buildProduct({ price: 500 }));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Budget-friendly alternative');
  });

  it('shows a "% Match" badge for interest matches', () => {
    const fixture = TestBed.createComponent(ProductCardComponent);
    fixture.componentRef.setInput('product', buildProduct({ matchScore: 92 }));
    fixture.detectChanges();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Relevance: 92/100');
    expect(text).not.toContain('Closest fit');
  });

  it('labels fallback products "Closest fit" and never shows a percentage match for them', () => {
    const fixture = TestBed.createComponent(ProductCardComponent);
    fixture.componentRef.setInput(
      'product',
      buildProduct({
        matchScore: 47,
        matchedInterests: [],
        fallbackMatch: {
          kind: 'adjacent-interest',
          relatedInterest: 'Books and Literature',
          adjacentCategory: 'Stationery',
        },
        matchExplanation: 'Not a direct Books and Literature match, but a related Stationery pick.',
      })
    );
    fixture.detectChanges();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Closest fit');
    expect(text).not.toContain('47% Match');
    expect(text).toContain('Not a direct Books and Literature match');
  });
});