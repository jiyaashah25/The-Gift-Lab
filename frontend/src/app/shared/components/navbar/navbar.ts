import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { GiftStateService } from '../../../core/services/gift-state.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header
      (keydown.escape)="mobileOpen.set(false)"
      class="sticky top-0 z-40 border-b border-[#B99B83]/45 bg-[#F8F3EC]/95 text-[#35251F] backdrop-blur-md transition-colors duration-200"
    >
      <div class="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8 lg:py-3.5">
        <a routerLink="/" class="group flex min-w-0 shrink-0 items-center gap-2.5 sm:gap-3">
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] bg-[#35251F] text-sm font-semibold text-[#F8F3EC] transition duration-200 group-hover:scale-[1.03]"
            aria-hidden="true"
          >
            GL
          </span>
          <div class="min-w-0 leading-tight">
            <span class="block truncate font-[Fraunces] text-base font-medium tracking-tight text-[#35251F] sm:text-lg">
              The Gift Lab
            </span>
            <span class="block truncate text-xs font-medium tracking-[0.18em] text-[#795747] uppercase sm:text-xs">
              Gift Curation Studio
            </span>
          </div>
        </a>

        @if (auth.isAuthenticated()) {
          <nav class="hidden items-center gap-0.5 lg:flex xl:gap-1" aria-label="Primary navigation">
            @for (link of navLinks; track link.path) {
              <a
                [routerLink]="link.path"
                routerLinkActive="bg-[#E9DCCE] text-[#35251F] font-semibold"
                class="rounded-[2px] px-2.5 py-2 text-xs font-medium whitespace-nowrap text-[#795747] transition hover:bg-[#E9DCCE]/60 hover:text-[#35251F] xl:px-3 xl:text-sm"
              >
                {{ link.label }}
              </a>
            }
          </nav>
        }

        <div class="hidden shrink-0 items-center gap-3 lg:flex xl:gap-4">
          @if (!auth.authReady()) {
            <span class="h-8 w-28 animate-pulse rounded-[2px] bg-[#E9DCCE]" aria-hidden="true"></span>
          } @else if (auth.isAuthenticated()) {
            <span class="max-w-[120px] truncate text-xs font-medium text-[#795747] xl:max-w-[180px]">
              {{ auth.user()?.displayName || auth.user()?.email }}
            </span>
            <button
              type="button"
              (click)="onLogout()"
              class="min-h-[38px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-4 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/45 active:scale-[0.98]"
            >
              Log out
            </button>
          } @else {
            <a
              routerLink="/login"
              class="px-3 py-2 text-sm font-medium text-[#795747] transition hover:text-[#35251F]"
            >
              Log in
            </a>
            <a
              routerLink="/signup"
              class="inline-flex min-h-[40px] items-center justify-center rounded-[2px] bg-[#35251F] px-5 py-2 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
            >
              Get Started
            </a>
          }
        </div>

        <button
          type="button"
          (click)="mobileOpen.set(!mobileOpen())"
          class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[#B99B83]/70 bg-[#FFFFFF] text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/50 active:scale-[0.97] lg:hidden"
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
        <div class="tgl-drawer-enter max-h-[calc(100vh-4.5rem)] overflow-y-auto border-t border-[#B99B83]/45 bg-[#F8F3EC] px-4 py-4 text-[#35251F] shadow-lg sm:px-6 lg:hidden">
          <div class="mx-auto flex max-w-7xl flex-col gap-1.5">
            @if (!auth.authReady()) {
              <span class="h-8 w-full animate-pulse rounded-[2px] bg-[#E9DCCE]" aria-hidden="true"></span>
            } @else if (auth.isAuthenticated()) {
              <p class="truncate px-3.5 py-1.5 text-xs font-medium text-[#795747]">
                Signed in as {{ auth.user()?.displayName || auth.user()?.email }}
              </p>
              @for (link of mobileNavLinks; track link.path) {
                <a
                  [routerLink]="link.path"
                  (click)="mobileOpen.set(false)"
                  routerLinkActive="bg-[#E9DCCE] text-[#35251F] font-semibold border-l-2 border-[#35251F]"
                  class="flex min-h-[44px] items-center rounded-[2px] px-3.5 py-2.5 text-sm font-medium text-[#795747] transition hover:bg-[#E9DCCE]/50 hover:text-[#35251F]"
                >
                  {{ link.label }}
                </a>
              }
              <button
                type="button"
                (click)="onLogout()"
                class="mt-2 min-h-[44px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-3.5 py-2.5 text-left text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/45 active:scale-[0.99]"
              >
                Log out
              </button>
            } @else {
              <a
                routerLink="/login"
                (click)="mobileOpen.set(false)"
                class="flex min-h-[44px] items-center rounded-[2px] px-3.5 py-2.5 text-sm font-medium text-[#795747] transition hover:bg-[#E9DCCE]/50 hover:text-[#35251F]"
              >
                Log in
              </a>
              <a
                routerLink="/signup"
                (click)="mobileOpen.set(false)"
                class="mt-1 flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-4 py-3 text-center text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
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
    { path: '/profile', label: 'Profile' },
    { path: '/settings', label: 'Settings' },
  ];

  readonly mobileNavLinks = [
    { path: '/dashboard', label: 'Dashboard' },
    { path: '/quiz', label: 'Gift Finder Quiz' },
    { path: '/recommendations', label: 'Latest Results' },
    { path: '/wishlist', label: 'Wishlist' },
    { path: '/plans', label: 'Shared Plans' },
    { path: '/occasions', label: 'Occasions' },
    { path: '/gift-cards', label: 'Gift Cards' },
    { path: '/profile', label: 'Profile' },
    { path: '/settings', label: 'Settings' },
  ];

  readonly mobileOpen = signal(false);

  async onLogout(): Promise<void> {
    await this.auth.logout();
    this.giftState.clearResult();
    this.mobileOpen.set(false);
    this.toast.info('You have been logged out.');
    await this.router.navigate(['/']);
  }
}