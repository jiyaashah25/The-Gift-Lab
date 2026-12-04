import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { of } from 'rxjs';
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
        })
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

    expect((landingFixture.nativeElement as HTMLElement).textContent).not.toContain('Log in to Your Lab');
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
      authGuard({} as never, { url: '/dashboard' } as never)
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
      authGuard({} as never, { url: '/dashboard' } as never)
    );
    const router = TestBed.inject(Router);
    expect(redirectResult instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(redirectResult as UrlTree)).toBe('/login?redirect=%2Fdashboard');

    const guestAllowed = await TestBed.runInInjectionContext(() =>
      guestGuard({} as never, { url: '/login' } as never)
    );
    expect(guestAllowed).toBe(true);
  });

  it('Scenario 5 & 6: Dashboard switches from guest to authenticated on login and resets state on logout', () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    mockAuth.finishAuthAs(null);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Sign in to view your personalized Dashboard'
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
    expect((secondVisit.nativeElement as HTMLElement).textContent).toContain('Welcome back, Jiya Shah');
  });
});
