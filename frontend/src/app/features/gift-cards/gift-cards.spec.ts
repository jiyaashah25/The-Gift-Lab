import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { GiftCardsComponent } from './gift-cards';
import { DigitalGiftCard } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

const SAMPLE_CARD: DigitalGiftCard = {
  id: 'card-1',
  userId: 'u-1',
  recipientName: 'Kabir',
  senderName: 'Jiya',
  occasion: 'Birthday',
  message: 'Wishing you a year filled with music and joy.',
  theme: 'midnight-gold',
  disclaimer:
    'Personal digital greeting card created with The Gift Lab (non-monetary; not a merchant voucher).',
  createdAt: '2026-12-01T10:00:00.000Z',
};

describe('GiftCardsComponent', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let apiSpy: {
    getMyGiftCards: ReturnType<typeof vi.fn>;
    getGiftCardById: ReturnType<typeof vi.fn>;
    createGiftCard: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({}));
    apiSpy = {
      getMyGiftCards: vi.fn(() => of([SAMPLE_CARD])),
      getGiftCardById: vi.fn(() => of(SAMPLE_CARD)),
      createGiftCard: vi.fn((payload) =>
        of({
          ...payload,
          id: 'card-2',
          userId: 'u-1',
          disclaimer: SAMPLE_CARD.disclaimer,
          createdAt: '2026-12-07T10:00:00.000Z',
        })
      ),
    };

    await TestBed.configureTestingModule({
      imports: [GiftCardsComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        { provide: ApiService, useValue: apiSpy },
        {
          provide: AuthService,
          useValue: {
            user: signal({ uid: 'u-1', displayName: 'Jiya', email: 'jiya@example.com' }),
            isAuthenticated: () => true,
          },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
        },
      ],
    }).compileComponents();
  });

  it('renders header and dynamically updates live gift card preview as inputs change', () => {
    const fixture = TestBed.createComponent(GiftCardsComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Create a Gift Card');
    expect(el.textContent).toContain('A little something special, made just for someone special.');

    cmp.form.patchValue({
      recipientName: 'Aarav',
      senderName: 'Jiya',
      occasion: 'Graduation',
      message: 'So proud of everything you achieved!',
      theme: 'botanical-sage',
    });
    fixture.detectChanges();

    expect(el.textContent).toContain('Graduation Greeting');
    expect(el.textContent).toContain('Dear Aarav,');
    expect(el.textContent).toContain('So proud of everything you achieved!');
    expect(el.textContent).toContain('Warmly, Jiya');
  });

  it('validates form inputs before generating and handles create success & error states', async () => {
    const fixture = TestBed.createComponent(GiftCardsComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    // Invalid short message -> blocked without API call
    cmp.form.patchValue({
      recipientName: 'Mom',
      senderName: 'Jiya',
      occasion: 'Birthday',
      message: 'Hi',
    });
    await cmp.onCreateCard();
    expect(apiSpy.createGiftCard).not.toHaveBeenCalled();

    // API failure does not show success card
    apiSpy.createGiftCard.mockReturnValueOnce(throwError(() => new Error('Save failed')));
    cmp.form.patchValue({ message: 'Happy birthday Mom, have the sweetest year ahead!' });
    await cmp.onCreateCard();
    fixture.detectChanges();
    expect(cmp.submitError()).toBe('Save failed');
    expect(cmp.latestCreatedCard()).toBeNull();

    // Valid submit succeeds and shows generated card confirmation
    await cmp.onCreateCard();
    fixture.detectChanges();
    expect(apiSpy.createGiftCard).toHaveBeenCalledTimes(2);
    expect(cmp.latestCreatedCard()?.id).toBe('card-2');
    expect(cmp.myCards()[0].id).toBe('card-2');
  });

  it('renders public shared gift card view when :id route param is present', () => {
    paramMap$.next(convertToParamMap({ id: 'card-1' }));

    const fixture = TestBed.createComponent(GiftCardsComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(apiSpy.getGiftCardById).toHaveBeenCalledWith('card-1');
    expect(el.textContent).toContain('Dear Kabir,');
    expect(el.textContent).toContain('Wishing you a year filled with music and joy.');
    expect(el.textContent).toContain('Warmly, Jiya');
  });

  it('offers expanded color theme choices and applies selected preview styles', () => {
    const fixture = TestBed.createComponent(GiftCardsComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    expect(cmp.themes.length).toBe(10);
    for (const label of [
      'Warm Sienna',
      'Botanical Olive',
      'Espresso Noir',
      'Rosewood Velvet',
      'Prussian Navy',
      'Mulberry Plum',
      'Burnished Honey',
      'Slate Graphite',
      'Dusty Blush',
      'Ivory Linen',
    ]) {
      expect(el.textContent).toContain(label);
    }

    const navyButton = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Prussian Navy')
    ) as HTMLButtonElement;
    navyButton.click();
    fixture.detectChanges();
    expect(cmp.form.controls.theme.value).toBe('prussian-navy');
    expect(cmp.cardThemeClasses('prussian-navy')).toContain('#23394D');

    expect(cmp.cardThemeClasses('ivory-parchment')).toContain('text-[#35251F]');
  });
});
