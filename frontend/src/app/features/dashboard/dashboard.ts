import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { CurrencyService } from '../../core/services/currency.service';
import { GiftStateService } from '../../core/services/gift-state.service';
import {
  GiftSearchHistory,
  Occasion,
  SharedPlan,
  UserProfile,
  WishlistItem,
} from '../../core/models/gift.models';

type SectionKey = 'profile' | 'searches' | 'wishlist' | 'occasions' | 'plans' | 'reminders';

const SECTION_KEYS: readonly SectionKey[] = [
  'profile',
  'searches',
  'wishlist',
  'occasions',
  'plans',
  'reminders',
];

const SECTION_LABELS: Record<SectionKey, string> = {
  profile: 'profile',
  searches: 'recent searches',
  wishlist: 'wishlist',
  occasions: 'occasions',
  plans: 'shared plans',
  reminders: 'reminders',
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, DatePipe],
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      .dash-heading {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }
    `,
  ],
  template: `
    <div class="overflow-x-hidden bg-[#F8F3EC] text-[#35251F]">
      @if (!auth.authReady()) {
        <div
          class="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-12 lg:px-8"
          aria-label="Checking authentication session"
        >
          <div class="border-b border-[#B99B83]/45 pb-8">
            <div class="h-3.5 w-36 animate-pulse bg-[#E9DCCE]"></div>
            <div class="mt-4 h-10 w-60 max-w-full animate-pulse bg-[#E9DCCE] sm:w-96"></div>
            <div class="mt-3 h-4 w-full max-w-md animate-pulse bg-[#E9DCCE]/70"></div>
          </div>
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            @for (item of [1, 2, 3, 4]; track item) {
              <div class="h-32 animate-pulse rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm">
                <div class="h-3.5 w-24 bg-[#E9DCCE]"></div>
                <div class="mt-4 h-5 w-3/4 bg-[#E9DCCE]/70"></div>
              </div>
            }
          </div>
          <div class="grid gap-6 lg:grid-cols-2">
            @for (item of [1, 2]; track item) {
              <div class="h-56 animate-pulse rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-6 shadow-sm">
                <div class="h-5 w-40 bg-[#E9DCCE]"></div>
                <div class="mt-4 h-4 w-full bg-[#E9DCCE]/60"></div>
                <div class="mt-3 h-4 w-3/4 bg-[#E9DCCE]/60"></div>
              </div>
            }
          </div>
        </div>
      } @else if (!auth.isAuthenticated()) {
        <div class="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div class="rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-6 text-center shadow-sm sm:p-12">
            <p class="text-xs font-medium tracking-[0.2em] text-[#795747] uppercase">
              Your Gift Lab Studio
            </p>
            <h1 class="mt-3 font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-4xl">
              Sign in to view your personalized Dashboard
            </h1>
            <p class="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#795747]">
              Access your saved gift searches, wishlist curation, occasion reminders, and shared
              gifting plans.
            </p>
            <div class="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:items-center sm:gap-5">
              <a
                routerLink="/login"
                class="inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-7 py-3 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
              >
                Log in
              </a>
              <a
                routerLink="/signup"
                class="inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-7 py-3 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/60"
              >
                Create Account
              </a>
            </div>
          </div>
        </div>
      } @else {
        <!-- 1. Editorial Welcome Masthead -->
        <section class="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6 sm:pt-10 sm:pb-10 lg:px-8">
          <div class="rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm sm:p-8 lg:flex lg:items-end lg:justify-between lg:gap-10 lg:p-10">
            <div class="min-w-0 flex-1">
              <p class="text-xs font-medium tracking-[0.16em] text-[#795747] uppercase sm:tracking-[0.22em]">
                Your Gift Lab · Personal Curation Studio
              </p>
              <h1
                class="dash-heading mt-3 break-words font-['Fraunces'] text-3xl leading-[1.12] font-semibold tracking-[-0.015em] text-[#35251F] sm:text-5xl"
              >
                Welcome back,
                <span class="font-semibold text-[#795747]">{{ displayName() }}</span>
              </h1>
              <p class="mt-3 max-w-2xl text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                Revisit past searches, refine shortlisted gifts, prepare for upcoming celebrations,
                and collaborate seamlessly with friends.
              </p>
            </div>

            <div class="mt-6 flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4 lg:mt-0 lg:shrink-0">
              <a
                routerLink="/quiz"
                class="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-none bg-[#35251F] px-6 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition duration-200 hover:bg-[#795747] active:scale-[0.98] sm:w-auto"
              >
                <svg class="h-4 w-4 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
                  <path d="M8 3.75v8.5M3.75 8h8.5" />
                </svg>
                <span class="sr-only">+{{ ' ' }}</span><span>Start New Gift Search</span>
              </a>
              <a
                routerLink="/recommendations"
                class="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-none px-2 text-sm font-medium text-[#35251F] transition hover:bg-[#F8F3EC] hover:text-[#795747]"
              >
                Explore Gift Ideas →
              </a>
            </div>
          </div>

          @if (api.slowBackendNotice()) {
            <div class="mt-5 rounded-none border border-[#E9DCCE] bg-[#FFFFFF] px-4 py-3 text-sm font-medium text-[#35251F] shadow-sm">
              Waking up the backend service (initial startup on free hosting can take a few seconds)...
            </div>
          }

          @if (errorMsg()) {
            <div class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#795747]/40 bg-[#FFFFFF] p-4 text-sm text-[#35251F] shadow-sm">
              <span>{{ errorMsg() }}</span>
              <button
                type="button"
                (click)="retryFailedSections()"
                [disabled]="retrying()"
                class="min-h-[44px] rounded-none bg-[#35251F] px-5 py-2 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747] disabled:cursor-wait disabled:opacity-60"
              >
                {{ retrying() ? 'Retrying…' : 'Retry' }}
              </button>
            </div>
          }

          @if (upcomingReminders().length > 0) {
            <div class="mt-6 rounded-none border border-[#E9DCCE] bg-[#F1E8DD] p-4 shadow-sm sm:p-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-xs font-semibold tracking-[0.12em] text-[#35251F] uppercase sm:tracking-[0.14em]">
                  Upcoming Occasion Reminders ({{ upcomingReminders().length }})
                </p>
                <a
                  routerLink="/occasions"
                  class="inline-flex min-h-[44px] items-center rounded-none px-2 text-sm font-medium text-[#35251F] transition hover:bg-[#E9DCCE] hover:text-[#795747]"
                >
                  Manage Occasions →
                </a>
              </div>
              <div class="mt-3 flex flex-wrap gap-2">
                @for (rem of upcomingReminders(); track rem.id) {
                  <span class="max-w-full break-words rounded-lg border border-[#E9DCCE] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#35251F]">
                    {{ rem.recipientName }} · {{ rem.occasionType }}
                    ({{ rem.daysLeft === 0 ? 'Today!' : rem.daysLeft === 1 ? 'tomorrow' : 'in ' + rem.daysLeft + ' days' }})
                  </span>
                }
              </div>
            </div>
          }

          <!-- 2. Quick-Access Feature Strip (4 Primary Studio Actions) -->
          <div class="mt-8">
            <p class="text-xs font-semibold tracking-[0.16em] text-[#795747] uppercase sm:tracking-[0.2em]">
              Studio Quick Access
            </p>
            <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr">
              <a
                routerLink="/quiz"
                class="group flex aspect-[6/5] min-h-[180px] w-full min-w-0 flex-col justify-between rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#B99B83] hover:shadow-md"
              >
                <div class="flex min-w-0 w-full items-start justify-between gap-3">
                  <div class="min-w-0">
                    <span class="block text-xs font-semibold tracking-[0.14em] text-[#795747] uppercase">
                      01 · Discovery
                    </span>
                    <h2 class="dash-heading mt-1.5 font-['Fraunces'] text-xl font-semibold text-[#35251F]">
                      Gift Finder
                    </h2>
                  </div>
                  <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-none bg-[#F8F3EC] text-[#795747]" aria-hidden="true">
                    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M20 12v9H4v-9M2 7h20v5H2zM12 7v14M12 7H7.5a2.5 2.5 0 1 1 2.5-2.5C10 6 12 7 12 7Zm0 0h4.5A2.5 2.5 0 1 0 14 4.5C14 6 12 7 12 7Z" />
                    </svg>
                  </span>
                </div>
                <p class="mt-3 line-clamp-2 min-h-[2.75rem] text-sm leading-relaxed text-[#795747]">
                  Start a personalized quiz tailored to traits, relationship &amp; budget.
                </p>
                <span class="mt-3 text-sm font-semibold text-[#35251F] transition group-hover:translate-x-1">
                  Start Quiz →
                </span>
              </a>

              <a
                routerLink="/recommendations"
                class="group flex aspect-[6/5] min-h-[180px] w-full min-w-0 flex-col justify-between rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#B99B83] hover:shadow-md"
              >
                <div class="flex min-w-0 w-full items-start justify-between gap-3">
                  <div class="min-w-0">
                    <span class="block text-xs font-semibold tracking-[0.14em] text-[#795747] uppercase">
                      02 · Curated Picks
                    </span>
                    <h2 class="dash-heading mt-1.5 font-['Fraunces'] text-xl font-semibold text-[#35251F]">
                      Explore Gift Ideas
                    </h2>
                  </div>
                  <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-none bg-[#F8F3EC] text-[#795747]" aria-hidden="true">
                    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                      <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Zm7 12 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
                    </svg>
                  </span>
                </div>
                <p class="mt-3 line-clamp-2 min-h-[2.75rem] text-sm leading-relaxed text-[#795747]">
                  Inspect scored gift recommendations &amp; verified merchant links.
                </p>
                <span class="mt-3 text-sm font-semibold text-[#35251F] transition group-hover:translate-x-1">
                  View Matches →
                </span>
              </a>

              <a
                routerLink="/wishlist"
                class="group flex aspect-[6/5] min-h-[180px] w-full min-w-0 flex-col justify-between rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#B99B83] hover:shadow-md"
              >
                <div class="flex min-w-0 w-full items-start justify-between gap-3">
                  <div class="min-w-0">
                    <span class="block text-xs font-semibold tracking-[0.14em] text-[#795747] uppercase">
                      03 · Shortlist ({{ countLabel('wishlist', wishlist().length) }})
                    </span>
                    <h2 class="dash-heading mt-1.5 font-['Fraunces'] text-xl font-semibold text-[#35251F]">
                      Wishlist
                    </h2>
                  </div>
                  <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-none bg-[#F8F3EC] text-[#795747]" aria-hidden="true">
                    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M20.8 8.7c0 5.2-8.8 10.1-8.8 10.1S3.2 13.9 3.2 8.7A4.7 4.7 0 0 1 12 6.3a4.7 4.7 0 0 1 8.8 2.4Z" />
                    </svg>
                  </span>
                </div>
                <p class="mt-3 line-clamp-2 min-h-[2.75rem] text-sm leading-relaxed text-[#795747]">
                  Compare saved ideas side-by-side before choosing the right present.
                </p>
                <span class="mt-3 text-sm font-semibold text-[#35251F] transition group-hover:translate-x-1">
                  Open Wishlist →
                </span>
              </a>

              <a
                href="#profile-section"
                (click)="scrollToProfile(); $event.preventDefault()"
                class="group flex aspect-[6/5] min-h-[180px] w-full min-w-0 flex-col justify-between rounded-none border border-[#35251F] bg-[#35251F] p-5 text-left text-[#F8F3EC] shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-[#795747] hover:shadow-md"
              >
                <div class="flex min-w-0 w-full items-start justify-between gap-3">
                  <div class="min-w-0">
                    <span class="block text-xs font-semibold tracking-[0.14em] text-[#E9DCCE] uppercase">
                      04 · Account
                    </span>
                    <h2 class="dash-heading mt-1.5 font-['Fraunces'] text-xl font-semibold text-[#FFFFFF]">
                      My Profile
                    </h2>
                  </div>
                  <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-none bg-[#FFFFFF]/10 text-[#F8F3EC]" aria-hidden="true">
                    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                      <circle cx="12" cy="8" r="3.5" />
                      <path d="M5 20c.7-3.3 3.1-5 7-5s6.3 1.7 7 5" />
                    </svg>
                  </span>
                </div>
                <p class="mt-3 line-clamp-2 min-h-[2.75rem] text-sm leading-relaxed text-[#E9DCCE]">
                  {{ displayName() }} ({{ profile()?.preferredCurrency || 'INR' }}) · Account summary.
                </p>
                <span class="mt-3 text-sm font-semibold text-[#F8F3EC] transition group-hover:translate-x-1">
                  View Summary ↓
                </span>
              </a>
            </div>
          </div>
        </section>

        @if (loading()) {
          <section class="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
            <div class="grid gap-5 md:grid-cols-2 lg:gap-6">
              @for (item of [1, 2, 3, 4]; track item) {
                <div class="h-56 animate-pulse rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-6 shadow-sm">
                  <div class="h-5 w-44 bg-[#E9DCCE]"></div>
                  <div class="mt-4 h-4 w-full bg-[#E9DCCE]/60"></div>
                  <div class="mt-3 h-4 w-3/4 bg-[#E9DCCE]/60"></div>
                </div>
              }
            </div>
          </section>
        } @else {
          <!-- 3. Recently Explored Gift Ideas (Shown when search previews exist) -->
          @if (recentExploredProducts().length > 0) {
            <section class="border-y border-[#B99B83]/40 bg-[#F1E8DD] py-10 sm:py-12">
              <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="text-xs font-semibold tracking-[0.16em] text-[#795747] uppercase sm:tracking-[0.2em]">
                      Recently Explored Gifts
                    </p>
                    <h2 class="mt-1 font-['Fraunces'] text-xl font-normal text-[#35251F] sm:text-2xl">
                      Fresh ideas from your recent searches
                    </h2>
                  </div>
                  <a
                    routerLink="/quiz"
                    class="inline-flex min-h-[44px] shrink-0 items-center rounded-none px-2 text-sm font-medium text-[#35251F] transition hover:bg-[#E9DCCE] hover:text-[#795747]"
                  >
                    Run Another Search →
                  </a>
                </div>

                <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr">
                  @for (prod of recentExploredProducts(); track prod.id) {
                    <article class="flex h-full flex-col justify-between rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[#B99B83] hover:shadow-md sm:p-5">
                      <div>
                        <div class="relative aspect-[16/10] w-full overflow-hidden rounded-none bg-[#F8F3EC]">
                          <img
                            [src]="prod.imageUrl || '/assets/gifts/placeholder.svg'"
                            [alt]="prod.title"
                            (error)="onPreviewImageError($event)"
                            class="h-full w-full object-contain p-2.5"
                            loading="lazy"
                          />
                          <span class="absolute top-2 left-2 rounded-full bg-[#35251F] px-2.5 py-1 text-xs font-medium text-[#F8F3EC]">
                            {{ prod.merchant }}
                          </span>
                          <span class="absolute top-2 right-2 rounded-full bg-[#FFFFFF]/95 px-2.5 py-1 text-xs font-semibold text-[#35251F]">
                            {{ prod.matchScore }}%
                          </span>
                        </div>
                        <h3 class="mt-3 line-clamp-2 min-h-[2.75rem] font-['Fraunces'] text-base leading-snug font-normal text-[#35251F]">
                          {{ prod.title }}
                        </h3>
                        <p class="mt-1 text-sm font-medium text-[#795747]">
                          @if (prod.price !== null) {
                            {{ currencyService.formatProductPrice(prod.price, 'INR').displayText }}
                          } @else {
                            Check live price
                          }
                        </p>
                      </div>
                      <a
                        [href]="prod.productUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-none border border-[#E9DCCE] bg-[#F8F3EC] px-4 py-2 text-sm font-medium text-[#35251F] transition hover:border-[#B99B83] hover:bg-[#E9DCCE]/50"
                      >
                        View on {{ prod.merchant }} ↗
                      </a>
                    </article>
                  }
                </div>
              </div>
            </section>
          }

          <!-- 4. Editorial Planning Ledger (Recent Searches, Wishlist, Occasions, Shared Plans) -->
          <section class="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
            <div class="grid gap-5 md:grid-cols-2 md:auto-rows-fr lg:gap-6">
              <!-- Recent Gift Searches -->
              <section class="flex h-full flex-col rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm sm:p-6 lg:p-7">
                <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-[#E9DCCE] pb-3.5">
                  <div class="min-w-0">
                    <span class="text-xs font-semibold tracking-[0.14em] text-[#795747] uppercase sm:tracking-[0.18em]">
                      Search Archive
                    </span>
                    <h2 class="mt-1 break-words font-['Fraunces'] text-xl font-normal text-[#35251F] sm:text-2xl">
                      Recent Gift Searches
                    </h2>
                  </div>
                  <a
                    routerLink="/quiz"
                    class="inline-flex min-h-[44px] shrink-0 items-center rounded-none px-2 text-sm font-medium text-[#35251F] transition hover:bg-[#F8F3EC] hover:text-[#795747]"
                  >
                    New search →
                  </a>
                </div>
                @if (sectionErrors().searches) {
                  <div class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#795747]/40 bg-[#F8F3EC] p-4 text-sm text-[#35251F]" role="alert">
                    <span>We couldn't load your recent searches right now.</span>
                    <button type="button" (click)="retryFailedSections()" [disabled]="retrying()" class="min-h-[44px] rounded-none px-3 text-sm font-medium text-[#35251F] underline underline-offset-4 hover:text-[#795747] disabled:cursor-wait disabled:opacity-60">Retry</button>
                  </div>
                } @else if (searches().length === 0) {
                  <p class="mt-5 rounded-none border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm leading-relaxed text-[#795747]">
                    No gift searches yet. Take the 4-step quiz to receive matched suggestions.
                  </p>
                } @else {
                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (search of searches().slice(0, 4); track search.id) {
                      <div class="group -mx-2 rounded-none px-3 py-3.5 transition hover:bg-[#F8F3EC]/80">
                        <a
                          [routerLink]="['/recommendations']"
                          [queryParams]="{ searchId: search.id }"
                          class="block rounded-none"
                        >
                          <div class="flex flex-wrap items-baseline justify-between gap-1.5 sm:gap-2">
                            <span class="min-w-0 break-words font-['Fraunces'] text-base text-[#35251F] transition group-hover:text-[#795747]">
                              {{ search.preferences.occasion }} for
                              {{ search.preferences.recipientName || search.preferences.relationship }}
                            </span>
                            <span class="shrink-0 text-xs text-[#795747]">
                              {{ search.createdAt | date: 'mediumDate' }}
                            </span>
                          </div>
                          <p class="mt-1 text-sm break-words text-[#795747]">
                            Interests: {{ search.preferences.interests.join(', ') }} · Max
                            {{ currencyService.formatProductPrice(search.preferences.maxBudget, 'INR').displayText }}
                          </p>
                        </a>
                        <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <a
                            [routerLink]="['/recommendations']"
                            [queryParams]="{ searchId: search.id }"
                            class="inline-flex min-h-[44px] items-center rounded-none px-2 text-sm font-semibold text-[#35251F] transition hover:bg-[#FFFFFF] hover:text-[#795747]"
                          >
                            View Gifts →
                          </a>
                          <button
                            type="button"
                            (click)="onSearchAgain(search)"
                            class="inline-flex min-h-[44px] items-center rounded-none px-2 text-sm font-semibold text-[#795747] transition hover:bg-[#FFFFFF] hover:text-[#35251F]"
                          >
                            Search Again
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              </section>

              <!-- Saved Wishlist -->
              <section class="flex h-full flex-col rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm sm:p-6 lg:p-7">
                <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-[#E9DCCE] pb-3.5">
                  <div class="min-w-0">
                    <span class="text-xs font-semibold tracking-[0.14em] text-[#795747] uppercase sm:tracking-[0.18em]">
                      Curated Picks
                    </span>
                    <h2 class="mt-1 break-words font-['Fraunces'] text-xl font-normal text-[#35251F] sm:text-2xl">
                      Saved Wishlist ({{ countLabel('wishlist', wishlist().length) }})
                    </h2>
                  </div>
                  <a
                    routerLink="/wishlist"
                    class="inline-flex min-h-[44px] shrink-0 items-center rounded-none px-2 text-sm font-medium text-[#35251F] transition hover:bg-[#F8F3EC] hover:text-[#795747]"
                  >
                    View all →
                  </a>
                </div>
                @if (sectionErrors().wishlist) {
                  <div class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#795747]/40 bg-[#F8F3EC] p-4 text-sm text-[#35251F]" role="alert">
                    <span>We couldn't load your wishlist right now.</span>
                    <button type="button" (click)="retryFailedSections()" [disabled]="retrying()" class="min-h-[44px] rounded-none px-3 text-sm font-medium text-[#35251F] underline underline-offset-4 hover:text-[#795747] disabled:cursor-wait disabled:opacity-60">Retry</button>
                  </div>
                } @else if (wishlist().length === 0) {
                  <p class="mt-5 rounded-none border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm leading-relaxed text-[#795747]">
                    Save recommended products to compare prices and keep direct store links handy.
                  </p>
                } @else {
                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (item of wishlist().slice(0, 4); track item.id) {
                      <div class="flex items-center justify-between gap-3 py-3.5">
                        <div class="min-w-0 flex-1">
                          <p class="line-clamp-2 break-words font-['Fraunces'] text-base text-[#35251F]">
                            {{ item.title }}
                          </p>
                          <p class="mt-0.5 text-sm text-[#795747]">
                            {{ item.merchant }} ·
                            {{ item.price !== null ? currencyService.formatProductPrice(item.price, item.currency || 'INR').displayText : 'Check price' }}
                          </p>
                        </div>
                        <a
                          [href]="item.productUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex min-h-[44px] shrink-0 items-center rounded-none border border-[#E9DCCE] bg-[#F8F3EC] px-4 py-2 text-sm font-medium text-[#35251F] transition hover:border-[#B99B83] hover:bg-[#E9DCCE]/60"
                        >
                          Open ↗
                        </a>
                      </div>
                    }
                  </div>
                }
              </section>

              <!-- Upcoming Occasions -->
              <section class="flex h-full flex-col rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm sm:p-6 lg:p-7">
                <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-[#E9DCCE] pb-3.5">
                  <div class="min-w-0">
                    <span class="text-xs font-semibold tracking-[0.14em] text-[#795747] uppercase sm:tracking-[0.18em]">
                      Calendar
                    </span>
                    <h2 class="mt-1 break-words font-['Fraunces'] text-xl font-normal text-[#35251F] sm:text-2xl">
                      Upcoming Occasions ({{ countLabel('occasions', upcomingOccasions().length) }})
                    </h2>
                  </div>
                  <a
                    routerLink="/occasions"
                    class="inline-flex min-h-[44px] shrink-0 items-center rounded-none px-2 text-sm font-medium text-[#35251F] transition hover:bg-[#F8F3EC] hover:text-[#795747]"
                  >
                    Manage →
                  </a>
                </div>
                @if (sectionErrors().occasions) {
                  <div class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#795747]/40 bg-[#F8F3EC] p-4 text-sm text-[#35251F]" role="alert">
                    <span>We couldn't load your occasions right now.</span>
                    <button type="button" (click)="retryFailedSections()" [disabled]="retrying()" class="min-h-[44px] rounded-none px-3 text-sm font-medium text-[#35251F] underline underline-offset-4 hover:text-[#795747] disabled:cursor-wait disabled:opacity-60">Retry</button>
                  </div>
                } @else if (upcomingOccasions().length === 0) {
                  <p class="mt-5 rounded-none border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm leading-relaxed text-[#795747]">
                    Add birthdays, anniversaries, and festivals to receive timely reminders.
                  </p>
                } @else {
                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (occ of upcomingOccasions().slice(0, 4); track occ.id) {
                      <div class="flex flex-wrap items-center justify-between gap-2 py-3.5">
                        <div class="min-w-0 flex-1">
                          <p class="break-words font-['Fraunces'] text-base text-[#35251F]">
                            {{ occ.recipientName }} — {{ occ.occasionType }}
                          </p>
                          <p class="mt-0.5 text-sm text-[#795747]">
                            Date: {{ occ.nextOccurrenceDate || occ.occasionDate }}
                            @if (occ.isRecurring) {
                              <span>· Annual</span>
                            }
                          </p>
                        </div>
                        <div class="flex shrink-0 items-center gap-2">
                          <span class="rounded-full border border-[#E9DCCE] bg-[#F8F3EC] px-3 py-1.5 text-xs font-medium text-[#795747]">
                            {{ formatOccasionAlertLabel(occ) }}
                          </span>
                          <a
                            routerLink="/quiz"
                            [queryParams]="{ occasion: occ.occasionType, recipientName: occ.recipientName }"
                            class="inline-flex min-h-[36px] items-center rounded-none border border-[#B99B83] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC]"
                          >
                            Find Gifts →
                          </a>
                        </div>
                      </div>
                    }
                  </div>
                }
              </section>

              <!-- Shared Gift Plans -->
              <section class="flex h-full flex-col rounded-none border border-[#E9DCCE] bg-[#FFFFFF] p-5 shadow-sm sm:p-6 lg:p-7">
                <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-[#E9DCCE] pb-3.5">
                  <div class="min-w-0">
                    <span class="text-xs font-semibold tracking-[0.14em] text-[#795747] uppercase sm:tracking-[0.18em]">
                      Group Planning
                    </span>
                    <h2 class="mt-1 break-words font-['Fraunces'] text-xl font-normal text-[#35251F] sm:text-2xl">
                      Shared Gift Plans ({{ countLabel('plans', plans().length) }})
                    </h2>
                  </div>
                  <a
                    routerLink="/plans"
                    class="inline-flex min-h-[44px] shrink-0 items-center rounded-none px-2 text-sm font-medium text-[#35251F] transition hover:bg-[#F8F3EC] hover:text-[#795747]"
                  >
                    Open planner →
                  </a>
                </div>
                @if (sectionErrors().plans) {
                  <div class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#795747]/40 bg-[#F8F3EC] p-4 text-sm text-[#35251F]" role="alert">
                    <span>We couldn't load your shared plans right now.</span>
                    <button type="button" (click)="retryFailedSections()" [disabled]="retrying()" class="min-h-[44px] rounded-none px-3 text-sm font-medium text-[#35251F] underline underline-offset-4 hover:text-[#795747] disabled:cursor-wait disabled:opacity-60">Retry</button>
                  </div>
                } @else if (plans().length === 0) {
                  <p class="mt-5 rounded-none border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm leading-relaxed text-[#795747]">
                    Create a shared plan to collect gift ideas with friends or family.
                  </p>
                } @else {
                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (plan of plans().slice(0, 4); track plan.id) {
                      <a
                        [routerLink]="['/plans']"
                        [queryParams]="{ plan: plan.id }"
                        class="block rounded-none px-3 py-3.5 transition hover:bg-[#F8F3EC]/80"
                      >
                        <div class="flex flex-wrap items-baseline justify-between gap-2">
                          <p class="min-w-0 break-words font-['Fraunces'] text-base text-[#35251F]">
                            {{ plan.title }}
                          </p>
                          <span class="shrink-0 text-sm font-medium text-[#795747]">
                            {{ plan.ideas.length }} ideas
                          </span>
                        </div>
                        <p class="mt-1 text-sm text-[#795747]">
                          For {{ plan.recipientName }} ({{ plan.occasion }}) ·
                          {{ plan.collaborators.length + 1 }} member(s)
                        </p>
                      </a>
                    }
                  </div>
                }
              </section>
            </div>
          </section>

          <!-- 5. My Profile & Studio Summary Band (Deep Chocolate Contrast Band) -->
          <section id="profile-section" class="bg-[#35251F] py-12 text-[#F8F3EC] sm:py-16">
            <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div class="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
                <div class="min-w-0 lg:col-span-6">
                  <p class="text-xs font-semibold tracking-[0.18em] text-[#E9DCCE] uppercase sm:tracking-[0.22em]">
                    My Profile
                  </p>
                  <h2 class="mt-2 font-['Fraunces'] text-3xl font-normal text-[#FFFFFF] sm:text-4xl">
                    {{ displayName() }}
                  </h2>
                  <p class="mt-2 break-words text-sm text-[#E9DCCE]">
                    {{ profile()?.email || auth.user()?.email }}
                  </p>
                  @if (profile()?.bio) {
                    <p class="mt-3 max-w-lg text-sm leading-relaxed text-[#E9DCCE]">
                      {{ profile()!.bio }}
                    </p>
                  }
                  <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
                    <a
                      routerLink="/gift-cards"
                      class="inline-flex min-h-[48px] items-center justify-center rounded-none bg-[#F8F3EC] px-6 py-3 text-sm font-semibold tracking-wide text-[#35251F] transition hover:bg-[#E9DCCE]"
                    >
                      Open Gift Card Studio
                    </a>
                    <a
                      routerLink="/quiz"
                      class="inline-flex min-h-[44px] items-center justify-center rounded-none px-2 text-sm font-medium text-[#F8F3EC] transition hover:bg-[#FFFFFF]/10 hover:text-[#E9DCCE]"
                    >
                      Launch Gift Finder →
                    </a>
                  </div>
                </div>

                <dl class="grid grid-cols-2 gap-3 border-t border-[#795747]/50 pt-6 sm:grid-cols-4 lg:col-span-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
                  <div class="flex aspect-square flex-col justify-center rounded-none border border-[#795747]/60 bg-[#FFFFFF]/[0.04] p-3 sm:p-4">
                    <dt class="text-xs font-semibold tracking-[0.12em] text-[#E9DCCE] uppercase">
                      Searches
                    </dt>
                    <dd class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#FFFFFF]">
                      {{ countLabel('searches', searches().length) }}
                    </dd>
                  </div>
                  <div class="flex aspect-square flex-col justify-center rounded-none border border-[#795747]/60 bg-[#FFFFFF]/[0.04] p-3 sm:p-4">
                    <dt class="text-xs font-semibold tracking-[0.12em] text-[#E9DCCE] uppercase">
                      Wishlist
                    </dt>
                    <dd class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#FFFFFF]">
                      {{ countLabel('wishlist', wishlist().length) }}
                    </dd>
                  </div>
                  <div class="flex aspect-square flex-col justify-center rounded-none border border-[#795747]/60 bg-[#FFFFFF]/[0.04] p-3 sm:p-4">
                    <dt class="text-xs font-semibold tracking-[0.12em] text-[#E9DCCE] uppercase">
                      Occasions
                    </dt>
                    <dd class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#FFFFFF]">
                      {{ countLabel('occasions', occasions().length) }}
                    </dd>
                  </div>
                  <div class="flex aspect-square flex-col justify-center rounded-none border border-[#795747]/60 bg-[#FFFFFF]/[0.04] p-3 sm:p-4">
                    <dt class="text-xs font-semibold tracking-[0.12em] text-[#E9DCCE] uppercase">
                      Currency
                    </dt>
                    <dd class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#FFFFFF]">
                      {{ currencyService.selectedCurrency() }}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        }
      }
    </div>
  `,
})
export class DashboardComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  readonly currencyService = inject(CurrencyService);
  private readonly giftState = inject(GiftStateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** True until every section has settled for the first time (drives the initial skeleton). */
  readonly loading = signal(true);
  /** Sections whose last request failed, with the reason. Failed sections are not shown as empty. */
  readonly sectionErrors = signal<Partial<Record<SectionKey, string>>>({});
  private readonly pendingSections = signal<ReadonlySet<SectionKey>>(new Set());
  readonly retrying = computed(() => !this.loading() && this.pendingSections().size > 0);

  readonly errorMsg = computed(() => {
    if (this.loading()) return '';
    const errors = this.sectionErrors();
    const failed = SECTION_KEYS.filter((key) => errors[key] !== undefined);
    if (failed.length === 0) return '';
    if (failed.length === SECTION_KEYS.length) {
      return "We couldn't reach the server. It may still be waking up, so give it a moment and retry.";
    }
    return `Some sections couldn't be loaded (${failed.map((key) => SECTION_LABELS[key]).join(', ')}). Everything else is shown below.`;
  });

  readonly profile = signal<UserProfile | null>(null);
  readonly searches = signal<GiftSearchHistory[]>([]);
  readonly wishlist = signal<WishlistItem[]>([]);
  readonly occasions = signal<Occasion[]>([]);
  readonly upcomingOccasions = computed(() =>
    this.occasions().filter((occ) => occ.daysLeft !== null && occ.daysLeft !== undefined && occ.daysLeft >= 0)
  );
  readonly plans = signal<SharedPlan[]>([]);
  readonly upcomingReminders = signal<Occasion[]>([]);

  readonly displayName = computed(
    () => this.profile()?.name || this.auth.user()?.displayName || 'Gift Explorer'
  );

  readonly recentExploredProducts = computed(() => {
    const seen = new Set<string>();
    const collected: NonNullable<GiftSearchHistory['recommendationsPreview']> = [];
    for (const search of this.searches()) {
      for (const item of search.recommendationsPreview || []) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        collected.push(item);
        if (collected.length >= 4) return collected;
      }
    }
    return collected;
  });

  private loadedForUid: string | null = null;
  private readonly inFlight = new Map<SectionKey, Subscription>();

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelAll();
    });

    effect(() => {
      const ready = this.auth.authReady();
      const uid = this.auth.user()?.uid ?? null;

      if (!ready) {
        this.loading.set(true);
        return;
      }

      if (!uid) {
        this.resetDashboardState();
        return;
      }

      if (this.loadedForUid !== uid) {
        this.loadDashboard();
      }
    });
  }

  onSearchAgain(search: GiftSearchHistory): void {
    this.giftState.setPrefillPreferences(search.preferences);
    void this.router.navigate(['/quiz'], { queryParams: { searchId: search.id } });
  }

  scrollToProfile(): void {
    if (typeof document === 'undefined') return;
    document.getElementById('profile-section')?.scrollIntoView({ behavior: 'smooth' });
  }

  onPreviewImageError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img) {
      img.src = '/assets/gifts/placeholder.svg';
    }
  }

  formatOccasionAlertLabel(occ: Occasion): string {
    if (!occ.reminderEnabled) return 'No alert';
    const offsets =
      Array.isArray(occ.reminderOffsets) && occ.reminderOffsets.length > 0
        ? [...new Set(occ.reminderOffsets)].sort((a, b) => b - a)
        : [occ.remindDaysBefore ?? 7];
    return offsets.map((d) => (d === 0 ? 'Day of' : `${d}d`)).join(', ');
  }

  /** Shows "–" instead of a misleading 0 when the section's request failed. */
  countLabel(key: SectionKey, count: number): string {
    return this.sectionErrors()[key] !== undefined ? '–' : String(count);
  }

  loadDashboard(forceRefresh = false): void {
    const uid = this.auth.user()?.uid ?? null;
    if (!this.auth.authReady() || !uid) {
      return;
    }
    if (!forceRefresh && this.loadedForUid === uid && this.loading()) {
      return;
    }

    this.loadedForUid = uid;
    this.cancelAll();
    this.loading.set(true);
    this.sectionErrors.set({});
    // Mark everything pending before subscribing, so a fast section cannot end the skeleton early.
    this.pendingSections.set(new Set(SECTION_KEYS));
    this.startSections(SECTION_KEYS, uid);
  }

  /** Re-requests only the sections that failed, without hiding the ones that loaded. */
  retryFailedSections(): void {
    const uid = this.auth.user()?.uid ?? null;
    if (!uid || this.retrying()) return;

    const failed = SECTION_KEYS.filter((key) => this.sectionErrors()[key] !== undefined);
    if (failed.length === 0) return;

    this.sectionErrors.update((errors) => {
      const next = { ...errors };
      for (const key of failed) delete next[key];
      return next;
    });
    this.pendingSections.update((pending) => new Set([...pending, ...failed]));
    this.startSections(failed, uid);
  }

  private startSections(keys: readonly SectionKey[], uid: string): void {
    for (const key of keys) {
      switch (key) {
        case 'profile':
          this.track(key, uid, this.api.getMyProfile(), (value) => {
            this.profile.set(value);
            this.currencyService.applyProfileCurrency(value?.preferredCurrency);
          });
          break;
        case 'searches':
          this.track(key, uid, this.api.getSearchHistory(), (value) => this.searches.set(value));
          break;
        case 'wishlist':
          this.track(key, uid, this.api.getWishlist(), (value) => this.wishlist.set(value));
          break;
        case 'occasions':
          this.track(key, uid, this.api.getOccasions(), (value) => this.occasions.set(value));
          break;
        case 'plans':
          this.track(key, uid, this.api.getPlans(), (value) => this.plans.set(value));
          break;
        case 'reminders':
          this.track(key, uid, this.api.getUpcomingReminders(), (value) =>
            this.upcomingReminders.set(value),
          );
          break;
      }
    }
  }

  private track<T>(
    key: SectionKey,
    uid: string,
    source: Observable<T>,
    apply: (value: T) => void,
  ): void {
    this.inFlight.get(key)?.unsubscribe();
    const subscription = source.subscribe({
      next: (value) => {
        if (this.auth.user()?.uid !== uid) return;
        apply(value);
      },
      error: (err: unknown) => {
        if (this.auth.user()?.uid !== uid) return;
        const message = err instanceof Error ? err.message : 'Request failed.';
        this.sectionErrors.update((errors) => ({ ...errors, [key]: message }));
        this.settle(key);
      },
      complete: () => {
        if (this.auth.user()?.uid !== uid) return;
        this.settle(key);
      },
    });
    // Synchronous sources have already finished by now; only keep live subscriptions.
    if (!subscription.closed) {
      this.inFlight.set(key, subscription);
    }
  }

  private settle(key: SectionKey): void {
    this.inFlight.delete(key);
    this.pendingSections.update((pending) => {
      const next = new Set(pending);
      next.delete(key);
      return next;
    });
    if (this.pendingSections().size === 0) {
      this.loading.set(false);
    }
  }

  private cancelAll(): void {
    for (const subscription of this.inFlight.values()) {
      subscription.unsubscribe();
    }
    this.inFlight.clear();
  }

  private resetDashboardState(): void {
    this.cancelAll();
    this.loadedForUid = null;
    this.profile.set(null);
    this.searches.set([]);
    this.wishlist.set([]);
    this.occasions.set([]);
    this.plans.set([]);
    this.upcomingReminders.set([]);
    this.sectionErrors.set({});
    this.pendingSections.set(new Set());
    this.loading.set(false);
  }
}