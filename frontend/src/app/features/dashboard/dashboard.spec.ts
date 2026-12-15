import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { DashboardComponent } from './dashboard';
import { LandingComponent } from '../landing/landing';
import { NavbarComponent } from '../../shared/components/navbar/navbar';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { authGuard, guestGuard } from '../../core/guards/auth.guard';
import { GiftStateService } from '../../core/services/gift-state.service';

class MockAuthService {
  readonly user = signal<{ uid: string; displayName: string; email: string } | null>(null);
  readonly authReady = signal(false);
  readonly isAuthenticated = () => this.authReady() && this.user() !== null;
  readonly isFirebaseConfigured = signal(true);

  private resolveReady!: () => void;
  private readyPromise = new Promise<void>((res) => {
    this.resolveReady = res;
  });

  finishAuthAs(user: { uid: string; displayName: string; email: string } | null): void {
    this.user.set(user);
    this.authReady.set(true);
    this.resolveReady();
  }

  async waitForAuthReady(): Promise<void> {
    return this.readyPromise;
  }

  async logout(): Promise<void> {
    this.user.set(null);
  }
}

describe('Authentication Restoration & Dashboard Loading', () => {
  let mockAuth: MockAuthService;
  let apiSpy: {
    slowBackendNotice: ReturnType<typeof signal<boolean>>;
    getMyProfile: ReturnType<typeof vi.fn>;
    getSearchHistory: ReturnType<typeof vi.fn>;
    getWishlist: ReturnType<typeof vi.fn>;
    getOccasions: ReturnType<typeof vi.fn>;
    getPlans: ReturnType<typeof vi.fn>;
    getUpcomingReminders: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    mockAuth = new MockAuthService();
    apiSpy = {
      slowBackendNotice: signal(false),
      getMyProfile: vi.fn(() =>
        of({
          uid: 'user-1',
          name: 'Jiya Shah',
          email: 'jiya@example.com',
          bio: '',
          preferredCurrency: 'INR',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        }),
      ),
      getSearchHistory: vi.fn(() => of([])),
      getWishlist: vi.fn(() => of([])),
      getOccasions: vi.fn(() => of([])),
      getPlans: vi.fn(() => of([])),
      getUpcomingReminders: vi.fn(() => of([])),
    };

    await TestBed.configureTestingModule({
      imports: [DashboardComponent, LandingComponent, NavbarComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: AuthService, useValue: mockAuth },
        { provide: ApiService, useValue: apiSpy },
        GiftStateService,
      ],
    }).compileComponents();
  });

  it('Scenario 1 & 2: Dashboard waits for authReady without flashing guest UI or calling APIs prematurely, then loads once when session restores', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();

    const htmlLoading = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(htmlLoading).not.toContain('Sign in to view your personalized Dashboard');
    expect(apiSpy.getMyProfile).not.toHaveBeenCalled();

    // Firebase restores existing session
    mockAuth.finishAuthAs({ uid: 'user-1', displayName: 'Jiya Shah', email: 'jiya@example.com' });
    fixture.detectChanges();

    const htmlAuthed = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(htmlAuthed).toContain('Welcome back, Jiya Shah');
    expect(apiSpy.getMyProfile).toHaveBeenCalledTimes(1);
    expect(apiSpy.getWishlist).toHaveBeenCalledTimes(1);

    // Extra change detection ticks do not trigger duplicate API calls
    fixture.detectChanges();
    expect(apiSpy.getMyProfile).toHaveBeenCalledTimes(1);
  });

  it('Scenario 1 & 4: Landing and Navbar do not flash guest buttons before authReady resolves', () => {
    const landingFixture = TestBed.createComponent(LandingComponent);
    const navFixture = TestBed.createComponent(NavbarComponent);
    landingFixture.detectChanges();
    navFixture.detectChanges();

    expect((landingFixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Log in to Your Lab',
    );
    expect((navFixture.nativeElement as HTMLElement).textContent).not.toContain('Get Started');

    // Resolve as logged-in user -> shows Dashboard link
    mockAuth.finishAuthAs({ uid: 'user-1', displayName: 'Jiya Shah', email: 'jiya@example.com' });
    landingFixture.detectChanges();
    navFixture.detectChanges();
    expect((landingFixture.nativeElement as HTMLElement).textContent).toContain('Open Dashboard');
    expect((navFixture.nativeElement as HTMLElement).textContent).toContain('Jiya Shah');
  });

  it('Scenario 3 & 4: authGuard awaits session restoration before allowing /dashboard or redirecting to /login', async () => {
    // Unresolved initially -> resolves as authenticated -> grants access
    const guardPromise = TestBed.runInInjectionContext(() =>
      authGuard({} as never, { url: '/dashboard' } as never),
    );
    mockAuth.finishAuthAs({ uid: 'user-1', displayName: 'Jiya Shah', email: 'jiya@example.com' });
    const allowed = await guardPromise;
    expect(allowed).toBe(true);

    // Logged-out guard -> redirects to /login?redirect=/dashboard
    const loggedOutAuth = new MockAuthService();
    loggedOutAuth.finishAuthAs(null);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: loggedOutAuth }],
    }).compileComponents();

    const redirectResult = await TestBed.runInInjectionContext(() =>
      authGuard({} as never, { url: '/dashboard' } as never),
    );
    const router = TestBed.inject(Router);
    expect(redirectResult instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(redirectResult as UrlTree)).toBe('/login?redirect=%2Fdashboard');

    const guestAllowed = await TestBed.runInInjectionContext(() =>
      guestGuard({} as never, { url: '/login' } as never),
    );
    expect(guestAllowed).toBe(true);
  });

  it('Scenario 5 & 6: Dashboard switches from guest to authenticated on login and resets state on logout', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    mockAuth.finishAuthAs(null);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Sign in to view your personalized Dashboard',
    );
    expect(apiSpy.getMyProfile).not.toHaveBeenCalled();

    // User logs in
    mockAuth.user.set({ uid: 'user-1', displayName: 'Jiya Shah', email: 'jiya@example.com' });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Welcome back, Jiya Shah');
    expect(apiSpy.getMyProfile).toHaveBeenCalledTimes(1);

    // User logs out while on Dashboard -> data cleared and guest prompt displayed
    mockAuth.user.set(null);
    fixture.detectChanges();
    const htmlAfterLogout = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(htmlAfterLogout).toContain('Sign in to view your personalized Dashboard');
    expect(htmlAfterLogout).not.toContain('Welcome back, Jiya Shah');
  });

  it('Scenario 7: Re-mounting Dashboard after navigating between pages reloads cleanly once', () => {
    mockAuth.finishAuthAs({ uid: 'user-1', displayName: 'Jiya Shah', email: 'jiya@example.com' });

    const firstVisit = TestBed.createComponent(DashboardComponent);
    firstVisit.detectChanges();
    expect(apiSpy.getMyProfile).toHaveBeenCalledTimes(1);
    firstVisit.destroy();

    const secondVisit = TestBed.createComponent(DashboardComponent);
    secondVisit.detectChanges();
    expect(apiSpy.getMyProfile).toHaveBeenCalledTimes(2);
    expect((secondVisit.nativeElement as HTMLElement).textContent).toContain(
      'Welcome back, Jiya Shah',
    );
  });

  it('renders Quick-Access studio cards, My Profile summary, and Recently Explored previews in editorial layout', () => {
    apiSpy.getSearchHistory.mockReturnValue(
      of([
        {
          id: 'search-1',
          userId: 'user-1',
          preferences: {
            recipientName: 'Aarav',
            ageGroup: 'young_adults',
            gender: 'Male',
            relationship: 'Best Friend',
            interests: ['Photography'],
            personality: ['Creative'],
            occasion: 'Birthday',
            minBudget: 1000,
            maxBudget: 9000,
          },
          aiIntelligence: {
            categories: ['Photography'],
            productTypes: ['camera'],
            keywords: ['instant camera'],
            considerations: [],
            reasoning: 'Focused match.',
          },
          recommendationsPreview: [
            {
              id: 'cam-1',
              title: 'Fujifilm Instax Mini 12 Instant Camera',
              price: 7499,
              priceStatus: 'indicative',
              merchant: 'Amazon',
              matchScore: 94,
              productUrl: 'https://www.amazon.in/dp/B0BWNYPCT1',
              imageUrl: '/assets/gifts/photography.svg',
            },
          ],
          createdAt: '2026-12-07T00:00:00.000Z',
        },
      ]),
    );

    mockAuth.finishAuthAs({ uid: 'user-1', displayName: 'Jiya Shah', email: 'jiya@example.com' });
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    const html = (fixture.nativeElement as HTMLElement).textContent || '';

    expect(html).toContain('Gift Finder');
    expect(html).toContain('Explore Gift Ideas');
    expect(html).toContain('Wishlist');
    expect(html).toContain('My Profile');
    expect(html).toContain('Recently Explored Gifts');
    expect(html).toContain('Fujifilm Instax Mini 12 Instant Camera');
    expect(html).toContain('jiya@example.com');
  });

  it('makes Recent Gift Searches actionable with View Gifts links and Search Again prefill', () => {
    apiSpy.getSearchHistory.mockReturnValue(
      of([
        {
          id: 'search-42',
          userId: 'user-1',
          preferences: {
            recipientName: 'Meera',
            ageGroup: 'young_adults',
            gender: 'Female',
            relationship: 'Best Friend',
            interests: ['Books and Literature'],
            personality: ['Bookworm'],
            occasion: 'Birthday',
            minBudget: 500,
            maxBudget: 3500,
          },
          aiIntelligence: {
            categories: ['Books'],
            productTypes: ['fiction'],
            keywords: ['novel'],
            considerations: [],
            reasoning: 'Bookworm picks.',
          },
          createdAt: '2026-12-07T00:00:00.000Z',
        },
      ]),
    );

    mockAuth.finishAuthAs({ uid: 'user-1', displayName: 'Jiya Shah', email: 'jiya@example.com' });
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const giftState = TestBed.inject(GiftStateService);

    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('View Gifts');
    expect(el.textContent).toContain('Search Again');
    const viewLink = Array.from(el.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('View Gifts'),
    );
    expect(viewLink?.getAttribute('href')).toContain('/recommendations?searchId=search-42');

    const searchAgainBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Search Again'),
    );
    expect(searchAgainBtn).toBeTruthy();
    searchAgainBtn!.click();

    expect(giftState.prefillPreferences()?.recipientName).toBe('Meera');
    expect(giftState.prefillPreferences()?.interests).toEqual(['Books and Literature']);
    expect(navSpy).toHaveBeenCalledWith(['/quiz'], { queryParams: { searchId: 'search-42' } });
  });

  const signedIn = { uid: 'user-1', displayName: 'Jiya Shah', email: 'jiya@example.com' };
  const buttonLabelled = (el: HTMLElement, label: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === label);

  it('shows an error state instead of an empty one when a section fails, and retries only that section', () => {
    apiSpy.getWishlist.mockReturnValueOnce(throwError(() => new Error('boom')));
    mockAuth.finishAuthAs(signedIn);

    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent || '';

    expect(text()).toContain("Some sections couldn't be loaded (wishlist)");
    expect(text()).toContain("We couldn't load your wishlist right now.");
    expect(text()).toContain('Saved Wishlist (–)');
    // The empty-state copy must not appear: a failure is not the same as "no items".
    expect(text()).not.toContain('Save recommended products to compare prices');
    // Sections that loaded are still shown.
    expect(text()).toContain('Welcome back, Jiya Shah');
    expect(text()).toContain('Upcoming Occasions (0)');

    buttonLabelled(el, 'Retry')!.click();
    fixture.detectChanges();

    expect(apiSpy.getWishlist).toHaveBeenCalledTimes(2);
    expect(apiSpy.getMyProfile).toHaveBeenCalledTimes(1);
    expect(apiSpy.getOccasions).toHaveBeenCalledTimes(1);
    expect(text()).not.toContain("Some sections couldn't be loaded");
    expect(text()).toContain('Saved Wishlist (0)');
  });

  it('tells the user the server is unreachable when every section fails', () => {
    const fail = () => throwError(() => new Error('network'));
    apiSpy.getMyProfile.mockReturnValue(fail());
    apiSpy.getSearchHistory.mockReturnValue(fail());
    apiSpy.getWishlist.mockReturnValue(fail());
    apiSpy.getOccasions.mockReturnValue(fail());
    apiSpy.getPlans.mockReturnValue(fail());
    apiSpy.getUpcomingReminders.mockReturnValue(fail());
    mockAuth.finishAuthAs(signedIn);

    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';

    expect(text).toContain("We couldn't reach the server");
    expect(text).toContain('Shortlist (–)');
  });

  it('keeps the skeleton until every section settles, then shows content', () => {
    const pending = new Subject<never[]>();
    apiSpy.getWishlist.mockReturnValue(pending);
    mockAuth.finishAuthAs(signedIn);

    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('Recent Gift Searches');

    pending.next([]);
    pending.complete();
    fixture.detectChanges();
    expect(el.textContent).toContain('Recent Gift Searches');
  });
});