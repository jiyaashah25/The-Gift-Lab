import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Subscription, catchError, forkJoin, of } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { GiftStateService } from '../../core/services/gift-state.service';
import {
  GiftSearchHistory,
  Occasion,
  SharedPlan,
  UserProfile,
  WishlistItem,
} from '../../core/models/gift.models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, DatePipe, CurrencyPipe],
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
              <div class="h-32 animate-pulse border border-[#B99B83]/35 bg-[#FFFFFF] p-5">
                <div class="h-3.5 w-24 bg-[#E9DCCE]"></div>
                <div class="mt-4 h-5 w-3/4 bg-[#E9DCCE]/70"></div>
              </div>
            }
          </div>
          <div class="grid gap-6 lg:grid-cols-2">
            @for (item of [1, 2]; track item) {
              <div class="h-56 animate-pulse border border-[#B99B83]/35 bg-[#FFFFFF] p-6">
                <div class="h-5 w-40 bg-[#E9DCCE]"></div>
                <div class="mt-4 h-4 w-full bg-[#E9DCCE]/60"></div>
                <div class="mt-3 h-4 w-3/4 bg-[#E9DCCE]/60"></div>
              </div>
            }
          </div>
        </div>
      } @else if (!auth.isAuthenticated()) {
        <div class="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div class="border border-[#B99B83]/45 bg-[#FFFFFF] p-6 text-center sm:p-12">
            <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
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
        <section class="mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-6 sm:pt-12 sm:pb-12 lg:px-8">
          <div class="flex flex-col gap-6 border-b border-[#B99B83]/45 pb-8 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
            <div class="min-w-0 flex-1">
              <p class="text-[11px] font-medium tracking-[0.22em] text-[#795747] uppercase">
                Your Gift Lab · Personal Curation Studio
              </p>
              <h1
                class="dash-heading mt-3 font-['Fraunces'] text-[2rem] leading-[1.1] font-semibold tracking-[-0.015em] text-[#35251F] sm:text-5xl"
              >
                Welcome back,
                <span class="font-semibold text-[#795747]">{{ displayName() }}</span>
              </h1>
              <p class="mt-3 max-w-2xl text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                Revisit past searches, refine shortlisted gifts, prepare for upcoming celebrations,
                and collaborate seamlessly with friends.
              </p>
            </div>

            <div class="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
              <a
                routerLink="/quiz"
                class="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] bg-[#35251F] px-7 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition duration-200 hover:bg-[#795747] active:scale-[0.98] sm:w-auto"
              >
                <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
                  <path d="M8 3.75v8.5M3.75 8h8.5" />
                </svg>
                <span class="sr-only">+{{ ' ' }}</span><span>Start New Gift Search</span>
              </a>
              <a
                routerLink="/recommendations"
                class="inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
              >
                Explore Gift Ideas →
              </a>
            </div>
          </div>

          @if (api.slowBackendNotice()) {
            <div class="mt-5 border border-[#B99B83]/60 bg-[#E9DCCE]/60 px-4 py-3 text-xs font-medium text-[#35251F]">
              Waking up the backend service (initial startup on free hosting can take a few seconds)...
            </div>
          }

          @if (errorMsg()) {
            <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border border-[#795747] bg-[#FFFFFF] p-4 text-sm text-[#35251F]">
              <span>{{ errorMsg() }}</span>
              <button
                type="button"
                (click)="loadDashboard(true)"
                class="min-h-[40px] rounded-[2px] bg-[#35251F] px-4 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
              >
                Retry
              </button>
            </div>
          }

          @if (upcomingReminders().length > 0) {
            <div class="mt-6 border border-[#B99B83]/50 bg-[#E9DCCE] p-4 sm:p-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-xs font-medium tracking-[0.14em] text-[#35251F] uppercase">
                  Upcoming Occasion Reminders ({{ upcomingReminders().length }})
                </p>
                <a
                  routerLink="/occasions"
                  class="border-b border-[#35251F]/60 pb-0.5 text-xs font-medium text-[#35251F] transition hover:text-[#795747]"
                >
                  Manage Occasions →
                </a>
              </div>
              <div class="mt-3 flex flex-wrap gap-2">
                @for (rem of upcomingReminders(); track rem.id) {
                  <span class="border border-[#B99B83]/45 bg-[#F8F3EC] px-3 py-1 text-xs font-medium text-[#35251F]">
                    {{ rem.recipientName }} · {{ rem.occasionType }}
                    ({{ rem.daysLeft === 0 ? 'Today!' : rem.daysLeft === 1 ? 'tomorrow' : 'in ' + rem.daysLeft + ' days' }})
                  </span>
                }
              </div>
            </div>
          }

          <!-- 2. Quick-Access Feature Strip (4 Primary Studio Actions) -->
          <div class="mt-8">
            <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
              Studio Quick Access
            </p>
            <div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr">
              <a
                routerLink="/quiz"
                class="group flex h-full min-h-[172px] w-full min-w-0 flex-col justify-between border border-[#B99B83]/45 bg-[#FFFFFF] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[#35251F]"
              >
                <div class="min-w-0 w-full">
                  <span class="block text-[10px] font-medium tracking-[0.18em] text-[#B99B83] uppercase">
                    01 · Discovery
                  </span>
                  <h2 class="dash-heading mt-1.5 font-['Fraunces'] text-xl font-semibold text-[#35251F]">
                    Gift Finder
                  </h2>
                  <p class="mt-1.5 line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-[#795747]">
                    Start a personalized quiz tailored to traits, relationship &amp; budget.
                  </p>
                </div>
                <span class="text-xs font-medium text-[#35251F] transition group-hover:translate-x-1">
                  Start Quiz →
                </span>
              </a>

              <a
                routerLink="/recommendations"
                class="group flex h-full min-h-[172px] w-full min-w-0 flex-col justify-between border border-[#B99B83]/45 bg-[#FFFFFF] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[#35251F]"
              >
                <div class="min-w-0 w-full">
                  <span class="block text-[10px] font-medium tracking-[0.18em] text-[#B99B83] uppercase">
                    02 · Curated Picks
                  </span>
                  <h2 class="dash-heading mt-1.5 font-['Fraunces'] text-xl font-semibold text-[#35251F]">
                    Explore Gift Ideas
                  </h2>
                  <p class="mt-1.5 line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-[#795747]">
                    Inspect scored gift recommendations &amp; verified merchant links.
                  </p>
                </div>
                <span class="text-xs font-medium text-[#35251F] transition group-hover:translate-x-1">
                  View Matches →
                </span>
              </a>

              <a
                routerLink="/wishlist"
                class="group flex h-full min-h-[172px] w-full min-w-0 flex-col justify-between border border-[#B99B83]/45 bg-[#FFFFFF] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[#35251F]"
              >
                <div class="min-w-0 w-full">
                  <span class="block text-[10px] font-medium tracking-[0.18em] text-[#B99B83] uppercase">
                    03 · Shortlist ({{ wishlist().length }})
                  </span>
                  <h2 class="dash-heading mt-1.5 font-['Fraunces'] text-xl font-semibold text-[#35251F]">
                    Wishlist
                  </h2>
                  <p class="mt-1.5 line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-[#795747]">
                    Compare saved ideas side-by-side before choosing the right present.
                  </p>
                </div>
                <span class="text-xs font-medium text-[#35251F] transition group-hover:translate-x-1">
                  Open Wishlist →
                </span>
              </a>

              <a
                href="#profile-section"
                (click)="scrollToProfile(); $event.preventDefault()"
                class="group flex h-full min-h-[172px] w-full min-w-0 flex-col justify-between border border-[#35251F] bg-[#35251F] p-5 text-left text-[#F8F3EC] transition duration-200 hover:-translate-y-0.5 hover:bg-[#795747]"
              >
                <div class="min-w-0 w-full">
                  <span class="block text-[10px] font-medium tracking-[0.18em] text-[#B99B83] uppercase">
                    04 · Account
                  </span>
                  <h2 class="dash-heading mt-1.5 font-['Fraunces'] text-xl font-semibold text-[#FFFFFF]">
                    My Profile
                  </h2>
                  <p class="mt-1.5 line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-[#E9DCCE]">
                    {{ displayName() }} ({{ profile()?.preferredCurrency || 'INR' }}) · Account summary.
                  </p>
                </div>
                <span class="text-xs font-medium text-[#F8F3EC] transition group-hover:translate-x-1">
                  View Summary ↓
                </span>
              </a>
            </div>
          </div>
        </section>

        @if (loading()) {
          <section class="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
            <div class="grid gap-6 lg:grid-cols-2">
              @for (item of [1, 2, 3, 4]; track item) {
                <div class="h-56 animate-pulse border border-[#B99B83]/35 bg-[#FFFFFF] p-6">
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
            <section class="border-y border-[#B99B83]/40 bg-[#E9DCCE]/55 py-10 sm:py-12">
              <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div class="flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
                      Recently Explored Gifts
                    </p>
                    <h2 class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                      Fresh ideas from your recent searches
                    </h2>
                  </div>
                  <a
                    routerLink="/quiz"
                    class="border-b border-[#35251F]/60 pb-0.5 text-xs font-medium text-[#35251F] hover:text-[#795747]"
                  >
                    Run Another Search →
                  </a>
                </div>

                <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 auto-rows-fr">
                  @for (prod of recentExploredProducts(); track prod.id) {
                    <article class="flex h-full flex-col justify-between border border-[#B99B83]/45 bg-[#FFFFFF] p-4 transition hover:border-[#35251F]">
                      <div>
                        <div class="relative aspect-[16/10] w-full overflow-hidden bg-[#F8F3EC]">
                          <img
                            [src]="prod.imageUrl || '/assets/gifts/placeholder.svg'"
                            [alt]="prod.title"
                            (error)="onPreviewImageError($event)"
                            class="h-full w-full object-contain p-2.5"
                            loading="lazy"
                          />
                          <span class="absolute top-2 left-2 bg-[#35251F] px-2 py-0.5 text-[10px] font-medium text-[#F8F3EC]">
                            {{ prod.merchant }}
                          </span>
                          <span class="absolute top-2 right-2 bg-[#FFFFFF]/95 px-2 py-0.5 text-[10px] font-medium text-[#35251F]">
                            {{ prod.matchScore }}%
                          </span>
                        </div>
                        <h3 class="mt-3 line-clamp-2 min-h-[2.75rem] font-['Fraunces'] text-base leading-snug font-normal text-[#35251F]">
                          {{ prod.title }}
                        </h3>
                        <p class="mt-1 text-xs font-medium text-[#795747]">
                          @if (prod.price !== null) {
                            {{ prod.price | currency: 'INR' : 'symbol' : '1.0-0' }}
                          } @else {
                            Check live price
                          }
                        </p>
                      </div>
                      <a
                        [href]="prod.productUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-3 py-2 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/50"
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
            <div class="grid gap-6 lg:grid-cols-2 auto-rows-fr">
              <!-- Recent Gift Searches -->
              <section class="flex h-full flex-col border border-[#B99B83]/45 bg-[#FFFFFF] p-5 sm:p-7">
                <div class="flex items-baseline justify-between gap-2 border-b border-[#E9DCCE] pb-3.5">
                  <div>
                    <span class="text-[10px] font-medium tracking-[0.18em] text-[#B99B83] uppercase">
                      Search Archive
                    </span>
                    <h2 class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                      Recent Gift Searches
                    </h2>
                  </div>
                  <a
                    routerLink="/quiz"
                    class="shrink-0 border-b border-[#795747]/50 pb-0.5 text-xs font-medium text-[#35251F] hover:text-[#795747]"
                  >
                    New search →
                  </a>
                </div>
                @if (searches().length === 0) {
                  <p class="mt-5 border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm text-[#795747]">
                    No gift searches yet. Take the 4-step quiz to receive matched suggestions.
                  </p>
                } @else {
                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (search of searches().slice(0, 4); track search.id) {
                      <div class="group -mx-2 px-2 py-3.5 transition hover:bg-[#F8F3EC]/70">
                        <a
                          [routerLink]="['/recommendations']"
                          [queryParams]="{ searchId: search.id }"
                          class="block focus:outline-none"
                        >
                          <div class="flex flex-wrap items-baseline justify-between gap-1.5 sm:gap-2">
                            <span class="min-w-0 font-['Fraunces'] text-base text-[#35251F] transition group-hover:text-[#795747]">
                              {{ search.preferences.occasion }} for
                              {{ search.preferences.recipientName || search.preferences.relationship }}
                            </span>
                            <span class="shrink-0 text-[11px] text-[#B99B83]">
                              {{ search.createdAt | date: 'mediumDate' }}
                            </span>
                          </div>
                          <p class="mt-1 text-xs break-words text-[#795747]">
                            Interests: {{ search.preferences.interests.join(', ') }} · Max
                            ₹{{ search.preferences.maxBudget }}
                          </p>
                        </a>
                        <div class="mt-2 flex flex-wrap items-center gap-4 text-xs">
                          <a
                            [routerLink]="['/recommendations']"
                            [queryParams]="{ searchId: search.id }"
                            class="inline-flex min-h-[32px] items-center border-b border-[#795747]/50 font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
                          >
                            View Gifts →
                          </a>
                          <button
                            type="button"
                            (click)="onSearchAgain(search)"
                            class="inline-flex min-h-[32px] items-center border-b border-transparent font-medium text-[#795747] transition hover:border-[#795747] hover:text-[#35251F]"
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
              <section class="flex h-full flex-col border border-[#B99B83]/45 bg-[#FFFFFF] p-5 sm:p-7">
                <div class="flex items-baseline justify-between gap-2 border-b border-[#E9DCCE] pb-3.5">
                  <div>
                    <span class="text-[10px] font-medium tracking-[0.18em] text-[#B99B83] uppercase">
                      Curated Picks
                    </span>
                    <h2 class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                      Saved Wishlist ({{ wishlist().length }})
                    </h2>
                  </div>
                  <a
                    routerLink="/wishlist"
                    class="shrink-0 border-b border-[#795747]/50 pb-0.5 text-xs font-medium text-[#35251F] hover:text-[#795747]"
                  >
                    View all →
                  </a>
                </div>
                @if (wishlist().length === 0) {
                  <p class="mt-5 border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm text-[#795747]">
                    Save recommended products to compare prices and keep direct store links handy.
                  </p>
                } @else {
                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (item of wishlist().slice(0, 4); track item.id) {
                      <div class="flex items-center justify-between gap-3 py-3.5">
                        <div class="min-w-0 flex-1">
                          <p class="truncate font-['Fraunces'] text-base text-[#35251F]">
                            {{ item.title }}
                          </p>
                          <p class="mt-0.5 text-xs text-[#795747]">
                            {{ item.merchant }} ·
                            {{ item.price !== null ? '₹' + item.price : 'Check price' }}
                          </p>
                        </div>
                        <a
                          [href]="item.productUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex min-h-[38px] shrink-0 items-center rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-3 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/60"
                        >
                          Open ↗
                        </a>
                      </div>
                    }
                  </div>
                }
              </section>

              <!-- Upcoming Occasions -->
              <section class="flex h-full flex-col border border-[#B99B83]/45 bg-[#FFFFFF] p-5 sm:p-7">
                <div class="flex items-baseline justify-between gap-2 border-b border-[#E9DCCE] pb-3.5">
                  <div>
                    <span class="text-[10px] font-medium tracking-[0.18em] text-[#B99B83] uppercase">
                      Calendar
                    </span>
                    <h2 class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                      Upcoming Occasions ({{ occasions().length }})
                    </h2>
                  </div>
                  <a
                    routerLink="/occasions"
                    class="shrink-0 border-b border-[#795747]/50 pb-0.5 text-xs font-medium text-[#35251F] hover:text-[#795747]"
                  >
                    Manage →
                  </a>
                </div>
                @if (occasions().length === 0) {
                  <p class="mt-5 border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm text-[#795747]">
                    Add birthdays, anniversaries, and festivals to receive timely reminders.
                  </p>
                } @else {
                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (occ of occasions().slice(0, 4); track occ.id) {
                      <div class="flex flex-wrap items-center justify-between gap-2 py-3.5">
                        <div class="min-w-0">
                          <p class="font-['Fraunces'] text-base text-[#35251F]">
                            {{ occ.recipientName }} — {{ occ.occasionType }}
                          </p>
                          <p class="mt-0.5 text-xs text-[#795747]">
                            Date: {{ occ.nextOccurrenceDate || occ.occasionDate }}
                            @if (occ.isRecurring) {
                              <span>· Annual</span>
                            }
                          </p>
                        </div>
                        <span class="shrink-0 border border-[#B99B83]/45 bg-[#F8F3EC] px-2.5 py-1 text-[11px] font-medium text-[#795747]">
                          {{ formatOccasionAlertLabel(occ) }}
                        </span>
                      </div>
                    }
                  </div>
                }
              </section>

              <!-- Shared Gift Plans -->
              <section class="flex h-full flex-col border border-[#B99B83]/45 bg-[#FFFFFF] p-5 sm:p-7">
                <div class="flex items-baseline justify-between gap-2 border-b border-[#E9DCCE] pb-3.5">
                  <div>
                    <span class="text-[10px] font-medium tracking-[0.18em] text-[#B99B83] uppercase">
                      Group Planning
                    </span>
                    <h2 class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                      Shared Gift Plans ({{ plans().length }})
                    </h2>
                  </div>
                  <a
                    routerLink="/plans"
                    class="shrink-0 border-b border-[#795747]/50 pb-0.5 text-xs font-medium text-[#35251F] hover:text-[#795747]"
                  >
                    Open planner →
                  </a>
                </div>
                @if (plans().length === 0) {
                  <p class="mt-5 border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm text-[#795747]">
                    Create a shared plan to collect gift ideas with friends or family.
                  </p>
                } @else {
                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (plan of plans().slice(0, 4); track plan.id) {
                      <a
                        [routerLink]="['/plans']"
                        [queryParams]="{ plan: plan.id }"
                        class="block py-3.5 transition hover:bg-[#F8F3EC]/70 sm:px-2"
                      >
                        <div class="flex flex-wrap items-baseline justify-between gap-2">
                          <p class="min-w-0 font-['Fraunces'] text-base text-[#35251F]">
                            {{ plan.title }}
                          </p>
                          <span class="shrink-0 text-xs font-medium text-[#795747]">
                            {{ plan.ideas.length }} ideas
                          </span>
                        </div>
                        <p class="mt-1 text-xs text-[#795747]">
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
                  <p class="text-[11px] font-medium tracking-[0.22em] text-[#B99B83] uppercase">
                    My Profile
                  </p>
                  <h2 class="mt-2 font-['Fraunces'] text-3xl font-normal text-[#FFFFFF] sm:text-4xl">
                    {{ displayName() }}
                  </h2>
                  <p class="mt-2 break-all text-sm text-[#E9DCCE]">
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
                      class="inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#F8F3EC] px-6 py-3 text-xs font-medium tracking-wider text-[#35251F] uppercase transition hover:bg-[#E9DCCE]"
                    >
                      Open Gift Card Studio
                    </a>
                    <a
                      routerLink="/quiz"
                      class="inline-flex min-h-[40px] items-center justify-center border-b border-[#B99B83]/70 pb-0.5 text-sm font-medium text-[#F8F3EC] transition hover:border-[#FFFFFF] hover:text-[#E9DCCE]"
                    >
                      Launch Gift Finder →
                    </a>
                  </div>
                </div>

                <dl class="grid grid-cols-2 gap-4 border-t border-[#795747]/50 pt-6 sm:grid-cols-4 lg:col-span-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
                  <div>
                    <dt class="text-[11px] font-medium tracking-[0.14em] text-[#B99B83] uppercase">
                      Searches
                    </dt>
                    <dd class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#FFFFFF]">
                      {{ searches().length }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[11px] font-medium tracking-[0.14em] text-[#B99B83] uppercase">
                      Wishlist
                    </dt>
                    <dd class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#FFFFFF]">
                      {{ wishlist().length }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[11px] font-medium tracking-[0.14em] text-[#B99B83] uppercase">
                      Occasions
                    </dt>
                    <dd class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#FFFFFF]">
                      {{ occasions().length }}
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[11px] font-medium tracking-[0.14em] text-[#B99B83] uppercase">
                      Currency
                    </dt>
                    <dd class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#FFFFFF]">
                      {{ profile()?.preferredCurrency || 'INR' }}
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
  private readonly giftState = inject(GiftStateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly errorMsg = signal('');
  readonly profile = signal<UserProfile | null>(null);
  readonly searches = signal<GiftSearchHistory[]>([]);
  readonly wishlist = signal<WishlistItem[]>([]);
  readonly occasions = signal<Occasion[]>([]);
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
  private activeRequest: Subscription | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.activeRequest?.unsubscribe();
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

  loadDashboard(forceRefresh = false): void {
    const uid = this.auth.user()?.uid ?? null;
    if (!this.auth.authReady() || !uid) {
      return;
    }
    if (!forceRefresh && this.loadedForUid === uid && this.activeRequest) {
      return;
    }

    this.loadedForUid = uid;
    this.activeRequest?.unsubscribe();
    this.loading.set(true);
    this.errorMsg.set('');

    this.activeRequest = forkJoin({
      profile: this.api.getMyProfile().pipe(catchError(() => of(null))),
      searches: this.api.getSearchHistory().pipe(catchError(() => of([]))),
      wishlist: this.api.getWishlist().pipe(catchError(() => of([]))),
      occasions: this.api.getOccasions().pipe(catchError(() => of([]))),
      plans: this.api.getPlans().pipe(catchError(() => of([]))),
      reminders: this.api.getUpcomingReminders().pipe(catchError(() => of([]))),
    }).subscribe({
      next: (data) => {
        if (this.auth.user()?.uid !== uid) {
          return;
        }
        this.profile.set(data.profile);
        this.searches.set(data.searches);
        this.wishlist.set(data.wishlist);
        this.occasions.set(data.occasions);
        this.plans.set(data.plans);
        this.upcomingReminders.set(data.reminders);
        this.loading.set(false);
        this.activeRequest = null;
      },
      error: (err) => {
        this.errorMsg.set(err instanceof Error ? err.message : 'Failed to load dashboard.');
        this.loading.set(false);
        this.activeRequest = null;
      },
    });
  }

  private resetDashboardState(): void {
    this.activeRequest?.unsubscribe();
    this.activeRequest = null;
    this.loadedForUid = null;
    this.profile.set(null);
    this.searches.set([]);
    this.wishlist.set([]);
    this.occasions.set([]);
    this.plans.set([]);
    this.upcomingReminders.set([]);
    this.errorMsg.set('');
    this.loading.set(false);
  }
}
