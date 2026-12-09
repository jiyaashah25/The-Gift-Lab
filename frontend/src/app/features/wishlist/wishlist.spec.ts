import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { WishlistComponent } from './wishlist';
import { WishlistItem } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

const SAMPLE_ITEMS: WishlistItem[] = [
  {
    id: 'w-1',
    userId: 'u-1',
    productId: 'p-1',
    title: 'Ceramic Pour-Over Coffee Set with Brass Tray',
    description: 'Handcrafted matte ivory ceramic dripper and kettle.',
    imageUrl: '/assets/gifts/coffee-food.svg',
    imageType: 'category-illustration',
    price: 2499,
    priceStatus: 'verified',
    currency: 'INR',
    merchant: 'Amazon',
    productUrl: 'https://www.amazon.in/dp/B001COFFEE',
    category: 'Coffee and Tea',
    matchScore: 94,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'w-2',
    userId: 'u-1',
    productId: 'p-2',
    title: 'Minimalist Linen Hardcover Journal',
    description: 'Fountain-pen friendly 120gsm cream paper notebook.',
    imageUrl: '/assets/gifts/books-stationery.svg',
    imageType: 'category-illustration',
    price: 899,
    priceStatus: 'indicative',
    currency: 'INR',
    merchant: 'Flipkart',
    productUrl: 'https://www.flipkart.com/journal-test/p/itm123',
    category: 'Stationery',
    matchScore: 88,
    createdAt: '2026-12-02T10:00:00.000Z',
  },
];

describe('WishlistComponent', () => {
  let apiSpy: {
    getWishlist: ReturnType<typeof vi.fn>;
    removeFromWishlist: ReturnType<typeof vi.fn>;
  };
  let toastSpy: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    apiSpy = {
      getWishlist: vi.fn(() => of(SAMPLE_ITEMS)),
      removeFromWishlist: vi.fn((id: string) => of({ deletedId: id })),
    };
    toastSpy = {
      success: vi.fn(),
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [WishlistComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: apiSpy },
        { provide: ToastService, useValue: toastSpy },
      ],
    }).compileComponents();
  });

  it('shows loading skeleton while fetching wishlist and renders saved items cleanly once loaded', () => {
    const pending$ = new Subject<WishlistItem[]>();
    apiSpy.getWishlist.mockReturnValueOnce(pending$.asObservable());

    const fixture = TestBed.createComponent(WishlistComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[aria-label="Loading saved wishlist gifts"]')).toBeTruthy();

    pending$.next(SAMPLE_ITEMS);
    pending$.complete();
    fixture.detectChanges();

    const text = el.textContent || '';
    expect(text).toContain('Your Wishlist');
    expect(text).toContain("All the gifts you've fallen in love with, in one place.");
    expect(text).toContain('2 saved gifts');
    expect(text).toContain('Ceramic Pour-Over Coffee Set with Brass Tray');
    expect(text).toContain('Coffee and Tea');
    expect(text).toContain('Handcrafted matte ivory ceramic dripper and kettle.');

    const productLink = el.querySelector(
      'a[href="https://www.amazon.in/dp/B001COFFEE"]'
    ) as HTMLAnchorElement | null;
    expect(productLink).toBeTruthy();
    expect(productLink?.textContent).toContain('View Product');
    expect(productLink?.target).toBe('_blank');
  });

  it('removes a saved gift immediately after confirm dialog approval', async () => {
    const fixture = TestBed.createComponent(WishlistComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const removeBtn = el.querySelector(
      'button[aria-label="Remove Ceramic Pour-Over Coffee Set with Brass Tray from wishlist"]'
    ) as HTMLButtonElement;
    expect(removeBtn).toBeTruthy();

    removeBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.confirmDeleteId()).toBe('w-1');

    await fixture.componentInstance.onConfirmRemove();
    fixture.detectChanges();

    expect(apiSpy.removeFromWishlist).toHaveBeenCalledWith('w-1');
    expect(fixture.componentInstance.items().length).toBe(1);
    expect(el.textContent).not.toContain('Ceramic Pour-Over Coffee Set with Brass Tray');
    expect(el.textContent).toContain('1 saved gift');
  });

  it('renders editorial empty wishlist state with Start the gift quiz CTA linking to /quiz', () => {
    apiSpy.getWishlist.mockReturnValueOnce(of([]));

    const fixture = TestBed.createComponent(WishlistComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent || '';

    expect(text).toContain('Your wishlist is waiting for a little magic!');
    expect(text).toContain('Explore gifts you love and save your favourites here.');
    const cta = Array.from(el.querySelectorAll('a')).find(
      (a) => a.textContent?.trim() === 'Start the gift quiz'
    );
    expect(cta).toBeTruthy();
    expect(cta?.getAttribute('href')).toBe('/quiz');
  });

  it('does not render Start the gift quiz empty-state CTA when wishlist has saved gifts', () => {
    const fixture = TestBed.createComponent(WishlistComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const cta = Array.from(el.querySelectorAll('a')).find(
      (a) => a.textContent?.trim() === 'Start the gift quiz'
    );
    expect(cta).toBeUndefined();
  });

  it('shows error banner with retry option when loading wishlist fails', () => {
    apiSpy.getWishlist.mockReturnValueOnce(throwError(() => new Error('Network unavailable')));

    const fixture = TestBed.createComponent(WishlistComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Network unavailable');
    expect(el.textContent).toContain('Retry');
  });
});
