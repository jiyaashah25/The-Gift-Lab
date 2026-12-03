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
    <header class="sticky top-0 z-40 border-b border-[#e8e2da] bg-[#faf8f5]/95 backdrop-blur">
      <div class="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <a routerLink="/" class="flex items-center gap-2.5">
          <span
            class="flex h-9 w-9 items-center justify-center rounded-xl bg-[#df5b33] text-sm font-bold text-white shadow-sm"
            aria-hidden="true"
          >
            GL
          </span>
          <div class="leading-tight">
            <span class="block font-['Fraunces'] text-lg font-semibold tracking-tight text-[#1a1816]">
              The Gift Lab
            </span>
            <span class="block text-[11px] font-medium tracking-wide text-[#786f67]">
              AI GIFT FINDER
            </span>
          </div>
        </a>

        @if (auth.isAuthenticated()) {
          <nav class="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            <a
              routerLink="/dashboard"
              routerLinkActive="bg-[#fbe8e1] text-[#a53517]"
              class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] transition hover:bg-[#f2ece4]"
            >
              Dashboard
            </a>
            <a
              routerLink="/quiz"
              routerLinkActive="bg-[#fbe8e1] text-[#a53517]"
              class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] transition hover:bg-[#f2ece4]"
            >
              Gift Finder
            </a>
            <a
              routerLink="/wishlist"
              routerLinkActive="bg-[#fbe8e1] text-[#a53517]"
              class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] transition hover:bg-[#f2ece4]"
            >
              Wishlist
            </a>
            <a
              routerLink="/plans"
              routerLinkActive="bg-[#fbe8e1] text-[#a53517]"
              class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] transition hover:bg-[#f2ece4]"
            >
              Shared Plans
            </a>
            <a
              routerLink="/occasions"
              routerLinkActive="bg-[#fbe8e1] text-[#a53517]"
              class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] transition hover:bg-[#f2ece4]"
            >
              Occasions
            </a>
            <a
              routerLink="/gift-cards"
              routerLinkActive="bg-[#fbe8e1] text-[#a53517]"
              class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] transition hover:bg-[#f2ece4]"
            >
              Gift Cards
            </a>
          </nav>
        }

        <div class="hidden items-center gap-3 md:flex">
          @if (auth.isAuthenticated()) {
            <span class="text-xs font-medium text-[#786f67]">
              {{ auth.user()?.displayName || auth.user()?.email }}
            </span>
            <button
              type="button"
              (click)="onLogout()"
              class="rounded-lg border border-[#dfd7cd] bg-white px-3.5 py-2 text-sm font-medium text-[#453f3a] transition hover:bg-[#f5efe8]"
            >
              Log out
            </button>
          } @else {
            <a
              routerLink="/login"
              class="rounded-lg px-3.5 py-2 text-sm font-medium text-[#453f3a] transition hover:bg-[#f2ece4]"
            >
              Log in
            </a>
            <a
              routerLink="/signup"
              class="rounded-xl bg-[#df5b33] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#c84520]"
            >
              Get Started
            </a>
          }
        </div>

        <button
          type="button"
          (click)="mobileOpen.set(!mobileOpen())"
          class="inline-flex items-center justify-center rounded-lg border border-[#e8e2da] bg-white p-2 text-[#453f3a] md:hidden"
          aria-label="Toggle navigation menu"
        >
          @if (mobileOpen()) {
            <span class="text-sm font-semibold">Close</span>
          } @else {
            <span class="text-sm font-semibold">Menu</span>
          }
        </button>
      </div>

      @if (mobileOpen()) {
        <div class="border-t border-[#e8e2da] bg-white px-4 py-4 md:hidden">
          <div class="flex flex-col gap-2">
            @if (auth.isAuthenticated()) {
              <a routerLink="/dashboard" (click)="mobileOpen.set(false)" class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8]">Dashboard</a>
              <a routerLink="/quiz" (click)="mobileOpen.set(false)" class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8]">Gift Finder Quiz</a>
              <a routerLink="/recommendations" (click)="mobileOpen.set(false)" class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8]">Latest Results</a>
              <a routerLink="/wishlist" (click)="mobileOpen.set(false)" class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8]">Wishlist</a>
              <a routerLink="/plans" (click)="mobileOpen.set(false)" class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8]">Shared Plans</a>
              <a routerLink="/occasions" (click)="mobileOpen.set(false)" class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8]">Occasions</a>
              <a routerLink="/gift-cards" (click)="mobileOpen.set(false)" class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8]">Gift Cards</a>
              <button
                type="button"
                (click)="onLogout()"
                class="mt-2 rounded-lg border border-[#dfd7cd] px-3 py-2 text-left text-sm font-semibold text-[#a53517]"
              >
                Log out
              </button>
            } @else {
              <a routerLink="/login" (click)="mobileOpen.set(false)" class="rounded-lg px-3 py-2 text-sm font-medium text-[#453f3a]">Log in</a>
              <a routerLink="/signup" (click)="mobileOpen.set(false)" class="rounded-lg bg-[#df5b33] px-3 py-2 text-center text-sm font-semibold text-white">Sign up</a>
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

  readonly mobileOpen = signal(false);

  async onLogout(): Promise<void> {
    await this.auth.logout();
    this.giftState.clearResult();
    this.mobileOpen.set(false);
    this.toast.info('You have been logged out.');
    await this.router.navigate(['/']);
  }
}