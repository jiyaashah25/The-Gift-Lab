import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { GiftStateService } from '../../../core/services/gift-state.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header
      [class]="
        'sticky top-0 z-40 border-b backdrop-blur-md transition-colors duration-200 ' +
        (isLanding()
          ? 'border-[#B99B83]/45 bg-[#F8F3EC]/95 text-[#35251F]'
          : 'border-[#e8e2da] bg-[#faf8f5]/95 text-[#1a1816]')
      "
    >
      <div class="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <a routerLink="/" class="group flex items-center gap-3">
          <span
            [class]="
              'flex h-9 w-9 items-center justify-center text-sm font-semibold transition duration-200 group-hover:scale-[1.03] ' +
              (isLanding()
                ? 'rounded-[2px] bg-[#35251F] text-[#F8F3EC]'
                : 'rounded-xl bg-[#df5b33] text-white shadow-sm')
            "
            aria-hidden="true"
          >
            GL
          </span>
          <div class="leading-tight">
            <span
              [class]="
                'block font-[Fraunces] text-lg font-medium tracking-tight ' +
                (isLanding() ? 'text-[#35251F]' : 'font-semibold text-[#1a1816]')
              "
            >
              The Gift Lab
            </span>
            <span
              [class]="
                'block text-[10px] font-medium tracking-[0.18em] uppercase ' +
                (isLanding() ? 'text-[#795747]' : 'text-[#786f67]')
              "
            >
              {{ isLanding() ? 'Gift Curation Studio' : 'AI GIFT FINDER' }}
            </span>
          </div>
        </a>

        @if (auth.isAuthenticated()) {
          <nav class="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            @for (link of navLinks; track link.path) {
              <a
                [routerLink]="link.path"
                [routerLinkActive]="
                  isLanding() ? 'bg-[#E9DCCE] text-[#35251F]' : 'bg-[#fbe8e1] text-[#a53517]'
                "
                [class]="
                  'px-3 py-2 text-sm font-medium transition ' +
                  (isLanding()
                    ? 'rounded-[2px] text-[#795747] hover:bg-[#E9DCCE]/60 hover:text-[#35251F]'
                    : 'rounded-lg text-[#453f3a] hover:bg-[#f2ece4]')
                "
              >
                {{ link.label }}
              </a>
            }
          </nav>
        }

        <div class="hidden items-center gap-4 md:flex">
          @if (!auth.authReady()) {
            <span
              [class]="
                'h-8 w-28 animate-pulse ' + (isLanding() ? 'bg-[#E9DCCE]' : 'rounded-lg bg-[#f0eae1]')
              "
              aria-hidden="true"
            ></span>
          } @else if (auth.isAuthenticated()) {
            <span
              [class]="'text-xs font-medium ' + (isLanding() ? 'text-[#795747]' : 'text-[#786f67]')"
            >
              {{ auth.user()?.displayName || auth.user()?.email }}
            </span>
            <button
              type="button"
              (click)="onLogout()"
              [class]="
                'border px-4 py-2 text-xs font-medium transition active:scale-[0.98] ' +
                (isLanding()
                  ? 'rounded-[2px] border-[#B99B83] bg-[#FFFFFF] text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]/45'
                  : 'rounded-lg border-[#dfd7cd] bg-white text-[#453f3a] hover:bg-[#f5efe8]')
              "
            >
              Log out
            </button>
          } @else {
            <a
              routerLink="/login"
              [class]="
                'px-3 py-2 text-sm font-medium transition ' +
                (isLanding()
                  ? 'text-[#795747] hover:text-[#35251F]'
                  : 'rounded-lg text-[#453f3a] hover:bg-[#f2ece4]')
              "
            >
              Log in
            </a>
            <a
              routerLink="/signup"
              [class]="
                'px-5 py-2.5 text-sm font-medium text-white transition active:scale-[0.98] ' +
                (isLanding()
                  ? 'rounded-[2px] bg-[#35251F] text-[#FFFFFF] hover:bg-[#795747]'
                  : 'rounded-xl bg-[#df5b33] font-semibold shadow-sm hover:bg-[#c84520]')
              "
            >
              Get Started
            </a>
          }
        </div>

        <button
          type="button"
          (click)="mobileOpen.set(!mobileOpen())"
          [class]="
            'inline-flex h-10 w-10 items-center justify-center border transition md:hidden ' +
            (isLanding()
              ? 'rounded-[2px] border-[#B99B83]/70 bg-[#FFFFFF] text-[#35251F] hover:bg-[#E9DCCE]/50'
              : 'rounded-lg border-[#e8e2da] bg-white text-[#453f3a]')
          "
          aria-label="Toggle navigation menu"
          [attr.aria-expanded]="mobileOpen()"
        >
          @if (mobileOpen()) {
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          } @else {
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          }
        </button>
      </div>

      @if (mobileOpen()) {
        <div
          [class]="
            'border-t px-4 py-4 md:hidden ' +
            (isLanding() ? 'border-[#B99B83]/45 bg-[#F8F3EC] text-[#35251F]' : 'border-[#e8e2da] bg-white')
          "
        >
          <div class="flex flex-col gap-1.5">
            @if (!auth.authReady()) {
              <span
                [class]="
                  'h-8 w-full animate-pulse ' +
                  (isLanding() ? 'bg-[#E9DCCE]' : 'rounded-lg bg-[#f0eae1]')
                "
                aria-hidden="true"
              ></span>
            } @else if (auth.isAuthenticated()) {
              <a routerLink="/dashboard" (click)="mobileOpen.set(false)" class="px-3 py-2.5 text-sm font-medium transition hover:bg-[#E9DCCE]/50">Dashboard</a>
              <a routerLink="/quiz" (click)="mobileOpen.set(false)" class="px-3 py-2.5 text-sm font-medium transition hover:bg-[#E9DCCE]/50">Gift Finder Quiz</a>
              <a routerLink="/recommendations" (click)="mobileOpen.set(false)" class="px-3 py-2.5 text-sm font-medium transition hover:bg-[#E9DCCE]/50">Latest Results</a>
              <a routerLink="/wishlist" (click)="mobileOpen.set(false)" class="px-3 py-2.5 text-sm font-medium transition hover:bg-[#E9DCCE]/50">Wishlist</a>
              <a routerLink="/plans" (click)="mobileOpen.set(false)" class="px-3 py-2.5 text-sm font-medium transition hover:bg-[#E9DCCE]/50">Shared Plans</a>
              <a routerLink="/occasions" (click)="mobileOpen.set(false)" class="px-3 py-2.5 text-sm font-medium transition hover:bg-[#E9DCCE]/50">Occasions</a>
              <a routerLink="/gift-cards" (click)="mobileOpen.set(false)" class="px-3 py-2.5 text-sm font-medium transition hover:bg-[#E9DCCE]/50">Gift Cards</a>
              <button
                type="button"
                (click)="onLogout()"
                [class]="
                  'mt-2 border px-3.5 py-2.5 text-left text-sm font-medium transition ' +
                  (isLanding()
                    ? 'rounded-[2px] border-[#B99B83] bg-[#FFFFFF] text-[#35251F]'
                    : 'rounded-lg border-[#dfd7cd] font-semibold text-[#a53517]')
                "
              >
                Log out
              </button>
            } @else {
              <a routerLink="/login" (click)="mobileOpen.set(false)" class="px-3 py-2.5 text-sm font-medium transition hover:bg-[#E9DCCE]/50">Log in</a>
              <a
                routerLink="/signup"
                (click)="mobileOpen.set(false)"
                [class]="
                  'mt-1 px-4 py-3 text-center text-sm font-medium text-white ' +
                  (isLanding() ? 'rounded-[2px] bg-[#35251F]' : 'rounded-lg bg-[#df5b33] font-semibold')
                "
              >
                Sign up
              </a>
            }
          </div>
        </div>
      }
    </header>
  `,
})
export class NavbarComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly giftState = inject(GiftStateService);

  readonly navLinks = [
    { path: '/dashboard', label: 'Dashboard' },
    { path: '/quiz', label: 'Gift Finder' },
    { path: '/wishlist', label: 'Wishlist' },
    { path: '/plans', label: 'Shared Plans' },
    { path: '/occasions', label: 'Occasions' },
    { path: '/gift-cards', label: 'Gift Cards' },
  ];

  readonly mobileOpen = signal(false);
  readonly isLanding = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => this.checkIsLanding(this.router.url))
    ),
    { initialValue: this.checkIsLanding(this.router.url) }
  );

  private checkIsLanding(url: string): boolean {
    const clean = (url || '/').split('?')[0].split('#')[0];
    return clean === '' || clean === '/';
  }

  async onLogout(): Promise<void> {
    await this.auth.logout();
    this.giftState.clearResult();
    this.mobileOpen.set(false);
    this.toast.info('You have been logged out.');
    await this.router.navigate(['/']);
  }
}
