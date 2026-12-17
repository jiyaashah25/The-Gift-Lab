import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, firstValueFrom, of, switchMap, tap } from 'rxjs';
import { InterestRecommendationGroup, RecommendedProduct } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { CurrencyService } from '../../core/services/currency.service';
import { GiftStateService } from '../../core/services/gift-state.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductCardComponent } from '../../shared/components/product-card/product-card';

const ADULT_NOTICE_RELATIONSHIPS = new Set(['boyfriend', 'girlfriend', 'husband', 'wife']);

/**
 * Whether to explain that adult suggestions are off. Adult items can only ever apply to a permitted partner
 * aged 21+, so the notice is limited to that case. It is not shown while consent is unknown (null).
 */
export function shouldShowAdultNotice(
  preferences: { relationship: string; age?: number } | null | undefined,
  consentConfirmed: boolean | null
): boolean {
  if (!preferences || consentConfirmed !== false) return false;
  const relationship = String(preferences.relationship || '').trim().toLowerCase();
  return (
    ADULT_NOTICE_RELATIONSHIPS.has(relationship) &&
    Number.isInteger(preferences.age) &&
    (preferences.age as number) >= 21
  );
}

type SortOption = 'match_desc' | 'price_asc' | 'price_desc';
type ViewMode = 'grouped' | 'all';

@Component({
  selector: 'app-recommendations',
  standalone: true,
  imports: [RouterLink, FormsModule, ProductCardComponent],
  host: {
    '(window:scroll)': 'onWindowScroll()',
  },
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      .rec-heading {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }

      @keyframes recSkeletonPulse {
        0%,
        100% {
          opacity: 0.65;
        }
        50% {
          opacity: 1;
        }
      }

      .rec-skeleton-pulse {
        animation: recSkeletonPulse 1.6s ease-in-out infinite;
      }

      @media (prefers-reduced-motion: reduce) {
        .rec-skeleton-pulse {
          animation: none;
          opacity: 0.85;
        }
      }
    `,
  ],
  template: `
    <div class="overflow-x-hidden bg-[#F8F3EC] text-[#35251F]">
      <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        @if (loadingSavedSearch()) {
          <section aria-live="polite" role="status">
            <div class="border border-[#B99B83]/45 bg-[#FFFFFF] p-5 sm:p-8">
              <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
                Gift Finder Archive
              </p>
              <h1 class="rec-heading mt-2.5 font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
                Loading your saved gift recommendations...
              </h1>
              <p class="mt-2 max-w-xl text-sm leading-relaxed text-[#795747]">
                Retrieving the original curated matches from your search history.
              </p>
            </div>

            <div
              aria-hidden="true"
              class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr"
            >
              @for (skeleton of [1, 2, 3, 4, 5, 6]; track skeleton) {
                <article
                  data-testid="recommendation-skeleton"
                  class="rec-skeleton-pulse flex h-full flex-col overflow-hidden border border-[#B99B83]/45 bg-[#FFFFFF]"
                >
                  <div class="aspect-[16/10] w-full border-b border-[#E9DCCE] bg-[#E9DCCE]/60"></div>
                  <div class="flex flex-1 flex-col p-5 sm:p-6">
                    <div class="h-5 w-4/5 rounded-[2px] bg-[#E9DCCE]"></div>
                    <div class="mt-2 h-5 w-2/3 rounded-[2px] bg-[#E9DCCE]/80"></div>
                    <div class="mt-3 flex items-center gap-2">
                      <div class="h-6 w-20 rounded-[2px] bg-[#E9DCCE]"></div>
                      <div class="h-5 w-24 rounded-[2px] bg-[#F8F3EC]"></div>
                    </div>
                    <div class="mt-3 h-4 w-full rounded-[2px] bg-[#F8F3EC]"></div>
                    <div class="mt-1.5 h-4 w-5/6 rounded-[2px] bg-[#F8F3EC]"></div>
                    <div class="mt-4 h-12 w-full rounded-[2px] border border-[#E9DCCE] bg-[#F8F3EC]/80"></div>
                    <div class="mt-auto flex items-center gap-2.5 pt-5">
                      <div class="h-11 flex-1 rounded-[2px] bg-[#E9DCCE]"></div>
                      <div class="h-11 w-20 rounded-[2px] bg-[#F8F3EC]"></div>
                    </div>
                  </div>
                </article>
              }
            </div>
          </section>
        } @else if (savedSearchError()) {
          <div class="mx-auto max-w-2xl border border-[#B99B83]/50 bg-[#FFFFFF] p-8 text-center sm:p-12">
            <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
              Gift Finder Archive
            </p>
            <h1 class="rec-heading mt-3 font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
              Unable to open that saved search
            </h1>
            <p class="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#795747]">
              {{ savedSearchError() }}
            </p>
            <div class="mt-7 flex flex-col justify-center gap-3 sm:flex-row sm:items-center sm:gap-5">
              <a
                routerLink="/dashboard"
                class="inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-7 py-3 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
              >
                Back to Dashboard
              </a>
              <a
                routerLink="/quiz"
                class="inline-flex min-h-[40px] items-center justify-center border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
              >
                Start a New Search →
              </a>
            </div>
          </div>
        } @else if (!result()) {
          <div class="mx-auto max-w-2xl border border-[#B99B83]/50 bg-[#FFFFFF] p-8 text-center sm:p-12">
            <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
              Gift Finder Results
            </p>
            <h1 class="rec-heading mt-3 font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-4xl">
              No active recommendation session yet
            </h1>
            <p class="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#795747]">
              Complete our 4-step gift quiz so Gemini AI and our matching engine can curate verified
              gifts tailored to your recipient.
            </p>
            <div class="mt-7 flex flex-col justify-center gap-3 sm:flex-row sm:items-center sm:gap-5">
              <a
                routerLink="/quiz"
                class="inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-7 py-3 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
              >
                Take the Gift Quiz
              </a>
              <a
                routerLink="/dashboard"
                class="inline-flex min-h-[40px] items-center justify-center border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
              >
                Back to Dashboard →
              </a>
            </div>
          </div>
        } @else {
          <!-- AI Strategy Editorial Masthead -->
          <section class="border border-[#B99B83]/50 bg-[#FFFFFF] p-5 sm:p-8 lg:p-10">
            <div class="flex flex-col justify-between gap-6 border-b border-[#E9DCCE] pb-6 md:flex-row md:items-end">
              <div class="min-w-0 flex-1">
                <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
                  AI Preference Intelligence · Curated Matches
                </p>
                <h1 class="rec-heading mt-2.5 font-['Fraunces'] text-2xl leading-[1.12] font-normal text-[#35251F] sm:text-4xl">
                  Gifts for {{ result()!.preferences.recipientName || result()!.preferences.relationship }}
                  <span class="text-[#795747]">({{ result()!.preferences.occasion }})</span>
                </h1>
                <p class="mt-2.5 text-xs leading-relaxed break-words text-[#795747]">
                  <strong class="font-medium text-[#35251F]">Relationship:</strong>
                  {{ result()!.preferences.relationship }}
                  @if (result()!.preferences.gender) {
                    · <strong class="font-medium text-[#35251F]">Gender:</strong>
                    {{ result()!.preferences.gender }}
                  }
                  · <strong class="font-medium text-[#35251F]">Traits:</strong>
                  {{ result()!.preferences.personality.join(', ') }} ·
                  <strong class="font-medium text-[#35251F]">Budget:</strong>
                  {{ currencyService.formatProductPrice(result()!.preferences.minBudget, 'INR').displayText }}–{{ currencyService.formatProductPrice(result()!.preferences.maxBudget, 'INR').displayText }}
                </p>
              </div>

              <div class="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  (click)="onShareGiftList()"
                  class="inline-flex min-h-[44px] w-full items-center justify-center rounded-[2px] border border-[#35251F] bg-[#35251F] px-5 py-2.5 text-xs font-medium tracking-wide text-[#F8F3EC] transition hover:bg-[#795747] sm:w-auto"
                >
                  Share Gift List
                </button>
                <button
                  type="button"
                  (click)="onSearchAgain()"
                  class="inline-flex min-h-[44px] w-full items-center justify-center rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-5 py-2.5 text-xs font-medium tracking-wide text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/60 sm:w-auto"
                >
                  Search Again
                </button>
                <a
                  routerLink="/wishlist"
                  class="inline-flex min-h-[44px] w-full items-center justify-center rounded-[2px] bg-[#35251F] px-5 py-2.5 text-xs font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] sm:w-auto"
                >
                  Open Wishlist →
                </a>
              </div>
            </div>

            <p class="mt-5 max-w-3xl text-sm leading-relaxed text-[#795747] sm:text-[15px]">
              {{ result()!.intelligence.reasoning }}
            </p>

            <div class="mt-5 flex flex-wrap gap-2">
              @for (cat of result()!.intelligence.categories; track cat) {
                <span class="border border-[#B99B83]/50 bg-[#E9DCCE]/65 px-3 py-1 text-xs font-medium text-[#35251F]">
                  {{ cat }}
                </span>
              }
              @for (kw of result()!.intelligence.keywords.slice(0, 6); track kw) {
                <span class="border border-[#E9DCCE] bg-[#F8F3EC] px-3 py-1 text-xs text-[#795747]">
                  #{{ kw }}
                </span>
              }
            </div>

            <!-- Transparent Data Source Disclosure -->
            <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E9DCCE] pt-4 text-xs text-[#795747]">
              <div class="flex flex-wrap items-center gap-3">
                <span>
                  AI Engine:
                  <strong class="font-medium text-[#35251F]">
                    {{
                      result()!.meta.aiStatus.usedFallback
                        ? 'Rule-based fallback (Gemini key missing)'
                        : 'Google Gemini (' + result()!.meta.aiStatus.model + ')'
                    }}
                  </strong>
                </span>
                <span class="text-[#B99B83]">•</span>
                <span>
                  Product Source:
                  <strong class="font-medium text-[#35251F]">
                    {{ sourceSummary() }}
                  </strong>
                </span>
              </div>
              <a
                routerLink="/dashboard"
                class="border-b border-[#795747]/50 pb-0.5 font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
              >
                ← Dashboard
              </a>
            </div>
          </section>

          <!-- Filter, View Toggle & Sort Toolbar -->
          <div class="mt-6 flex flex-col justify-between gap-4 border border-[#B99B83]/45 bg-[#FFFFFF] p-4 sm:mt-8 lg:flex-row lg:items-center">
            <div class="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <div
                role="group"
                aria-label="View mode"
                class="inline-flex w-full border border-[#B99B83]/50 bg-[#F8F3EC] p-1 sm:w-auto"
              >
                <button
                  type="button"
                  (click)="viewMode.set('grouped')"
                  [attr.aria-pressed]="viewMode() === 'grouped'"
                  class="min-h-[38px] flex-1 rounded-[2px] px-3.5 py-1.5 text-xs font-medium transition sm:flex-none"
                  [class]="
                    viewMode() === 'grouped'
                      ? 'bg-[#35251F] text-[#FFFFFF]'
                      : 'text-[#795747] hover:text-[#35251F]'
                  "
                >
                  By Interest
                </button>
                <button
                  type="button"
                  (click)="viewMode.set('all')"
                  [attr.aria-pressed]="viewMode() === 'all'"
                  class="min-h-[38px] flex-1 rounded-[2px] px-3.5 py-1.5 text-xs font-medium transition sm:flex-none"
                  [class]="
                    viewMode() === 'all'
                      ? 'bg-[#35251F] text-[#FFFFFF]'
                      : 'text-[#795747] hover:text-[#35251F]'
                  "
                >
                  All Ranked
                </button>
              </div>

              <div class="flex min-w-0 flex-col gap-1 text-xs font-medium text-[#35251F] sm:flex-row sm:items-center sm:gap-2">
                <label for="rec-merchant-filter" class="text-[#795747]">Merchant:</label>
                <select
                  id="rec-merchant-filter"
                  [ngModel]="merchantFilter()"
                  (ngModelChange)="merchantFilter.set($event)"
                  class="min-h-[40px] w-full min-w-0 rounded-[2px] border border-[#B99B83]/60 bg-[#F8F3EC]/70 px-3 py-1.5 text-xs font-medium text-[#35251F] outline-none focus:border-[#35251F] sm:w-auto"
                >
                  <option value="ALL">All Merchants</option>
                  @for (merchant of availableMerchants(); track merchant) {
                    <option [value]="merchant">{{ merchant }}</option>
                  }
                </select>
              </div>

              <div class="flex min-w-0 flex-col gap-1 text-xs font-medium text-[#35251F] sm:flex-row sm:items-center sm:gap-2">
                <label for="rec-category-filter" class="text-[#795747]">Category:</label>
                <select
                  id="rec-category-filter"
                  [ngModel]="categoryFilter()"
                  (ngModelChange)="categoryFilter.set($event)"
                  class="min-h-[40px] w-full min-w-0 max-w-full rounded-[2px] border border-[#B99B83]/60 bg-[#F8F3EC]/70 px-3 py-1.5 text-xs font-medium text-[#35251F] outline-none focus:border-[#35251F] sm:w-auto"
                >
                  <option value="ALL">All Categories</option>
                  @for (cat of availableCategories(); track cat) {
                    <option [value]="cat">{{ cat }}</option>
                  }
                </select>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 sm:justify-start">
              <span class="text-xs font-medium text-[#795747]">{{ filteredProducts().length }} results</span>
              <div class="flex min-w-0 flex-1 items-center justify-end gap-2 text-xs font-medium text-[#35251F] sm:flex-none">
                <label for="rec-sort-by" class="shrink-0 text-[#795747]">Sort:</label>
                <select
                  id="rec-sort-by"
                  [ngModel]="sortBy()"
                  (ngModelChange)="sortBy.set($event)"
                  class="min-h-[40px] min-w-0 max-w-full rounded-[2px] border border-[#B99B83]/60 bg-[#F8F3EC]/70 px-3 py-1.5 text-xs font-medium text-[#35251F] outline-none focus:border-[#35251F]"
                >
                  <option value="match_desc">Highest Match</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>
              <button
                type="button"
                (click)="onSurpriseMe()"
                [disabled]="filteredProducts().length === 0"
                class="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[2px] border border-[#35251F] bg-[#35251F] px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-40"
              >
                ✨ Surprise Me
              </button>
              @if (activeBudgetCap(); as cap) {
                <div class="flex items-center gap-2 text-xs text-[#35251F]">
                  <label for="rec-budget-slider" class="shrink-0 text-[#795747]">
                    Max: <strong class="text-[#35251F]">{{ currencyService.formatProductPrice(cap, 'INR').displayText }}</strong>
                  </label>
                  <input
                    id="rec-budget-slider"
                    type="range"
                    [min]="result()?.preferences?.minBudget ?? 0"
                    [max]="sliderMaxBudget()"
                    step="100"
                    [value]="cap"
                    (input)="budgetCapOverride.set($any($event.target).valueAsNumber)"
                    class="h-1.5 w-24 cursor-pointer accent-[#35251F]"
                  />
                </div>
              }
              @if (hiddenIds().size > 0) {
                <button
                  type="button"
                  (click)="restoreHidden()"
                  class="inline-flex min-h-[40px] shrink-0 items-center rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC] px-3 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/70"
                >
                  ↺ Restore hidden ({{ hiddenIds().size }})
                </button>
              }
              @if (savedIds().size > 0) {
                <a
                  routerLink="/wishlist"
                  class="inline-flex min-h-[40px] shrink-0 items-center rounded-[2px] border border-[#35251F]/40 bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC]"
                >
                  View Wishlist ({{ savedIds().size }}) →
                </a>
              }
            </div>
          </div>

          <!-- Transparent notice when no selected interest matched and closest alternatives are shown -->
          @if (fallbackNote(); as note) {
            <div
              role="status"
              data-testid="fallback-notice"
              class="mt-8 border border-[#B99B83]/60 bg-[#E9DCCE]/45 p-4 text-sm leading-relaxed text-[#35251F]"
            >
              <span class="font-medium">No exact interest matches.</span>
              {{ note }}
            </div>
          }

          @if (adultNoticeVisible()) {
            <div
              role="status"
              data-testid="adult-notice"
              class="mt-8 border border-[#B99B83]/60 bg-[#E9DCCE]/45 p-4 text-sm leading-relaxed text-[#35251F]"
            >
              <span class="font-medium">Adult gift suggestions are off for your account.</span>
              They appear only after you confirm you are 18 or older in Settings.
              <a
                routerLink="/settings"
                class="ml-1 border-b border-[#35251F]/60 pb-0.5 font-medium text-[#35251F] transition hover:border-[#35251F]"
                >Open Settings →</a
              >
            </div>
          }

          <!-- Product Results -->
          @if (result()!.recommendations.length === 0) {
            <div class="mt-8 border border-[#B99B83]/50 bg-[#FFFFFF] p-8 text-center sm:p-12">
              <h2 class="rec-heading font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                No verified products matched those strict interest &amp; budget constraints
              </h2>
              <p class="mx-auto mt-2.5 max-w-lg text-sm text-[#795747]">
                We avoided showing unrelated products. Try raising your maximum budget or selecting
                an additional interest in the quiz.
              </p>
              <a
                routerLink="/quiz"
                class="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-6 py-3 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
              >
                Adjust Quiz Search
              </a>
            </div>
          } @else if (viewMode() === 'grouped' && filteredGroups().length > 0) {
            <div class="mt-10 space-y-12">
              @for (group of filteredGroups(); track group.interest) {
                <section>
                  <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#B99B83]/45 pb-3.5">
                    <h2 class="rec-heading font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                      {{ group.interest }}
                    </h2>
                    <span class="border border-[#B99B83]/45 bg-[#E9DCCE]/60 px-3 py-1 text-xs font-medium text-[#35251F]">
                      {{ group.items.length === 0 ? 'No matches' : group.items.length + (group.items.length === 1 ? ' option' : ' options') }}
                    </span>
                  </div>

                  @if (group.items.length === 0) {
                    <div class="mt-4 border border-[#E9DCCE] bg-[#FFFFFF] p-6 text-sm text-[#795747]">
                      {{
                        group.emptyReason ||
                          'No verified products matched this interest under your current filters.'
                      }}
                    </div>
                    @if (group.suggestedInterests?.length) {
                      <p class="mt-3 text-sm text-[#795747]" data-testid="interest-suggestions">
                        Try looking at: {{ group.suggestedInterests!.join(', ') }}
                      </p>
                    }
                  } @else {
                    <div
                      class="mt-5 grid gap-6 sm:grid-cols-2 auto-rows-fr"
                      [class.lg:grid-cols-2]="group.items.length === 2 || group.items.length === 4"
                      [class.lg:grid-cols-3]="group.items.length !== 2 && group.items.length !== 4"
                    >
                      @for (product of group.items; track product.id; let i = $index) {
                        <app-product-card
                          [attr.id]="'gift-card-' + product.id"
                          [class.ring-2]="surpriseProductId() === product.id"
                          [class.ring-[#35251F]]="surpriseProductId() === product.id"
                          [class.ring-offset-4]="surpriseProductId() === product.id"
                          [product]="product"
                          [minBudget]="result()!.preferences.minBudget"
                          [isTopPick]="i === 0 && product.matchScore >= 60"
                          [inBundle]="bundleIds().has(product.id)"
                          [inCompare]="compareIds().has(product.id)"
                          [saved]="savedIds().has(product.id)"
                          [saving]="savingId() === product.id"
                          (saveRequested)="onSaveProduct($event)"
                          (bundleToggled)="onToggleBundle($event)"
                          (compareToggled)="onToggleCompare($event)"
                          (noteRequested)="onWriteNote($event)"
                          (hideRequested)="onHideProduct($event)"
                        />
                      }
                    </div>
                  }
                </section>
              }
            </div>
          } @else if (filteredProducts().length === 0) {
            <div class="mt-8 border border-[#B99B83]/50 bg-[#FFFFFF] p-8 text-center sm:p-12">
              <h2 class="rec-heading font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                No matches fit these filter settings
              </h2>
              <p class="mt-2 text-sm text-[#795747]">
                Try resetting your merchant/category filter or raising your maximum budget in the quiz.
              </p>
              <button
                type="button"
                (click)="resetFilters()"
                class="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-6 py-2.5 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
              >
                Reset Filters
              </button>
            </div>
          } @else {
            <div
              class="mt-8 grid gap-6 sm:grid-cols-2 auto-rows-fr"
              [class.lg:grid-cols-2]="filteredProducts().length === 2 || filteredProducts().length === 4"
              [class.lg:grid-cols-3]="filteredProducts().length !== 2 && filteredProducts().length !== 4"
            >
              @for (product of filteredProducts(); track product.id; let i = $index) {
                <app-product-card
                  [attr.id]="'gift-card-' + product.id"
                  [class.ring-2]="surpriseProductId() === product.id"
                  [class.ring-[#35251F]]="surpriseProductId() === product.id"
                  [class.ring-offset-4]="surpriseProductId() === product.id"
                  [product]="product"
                  [minBudget]="result()!.preferences.minBudget"
                  [isTopPick]="i === 0 && product.matchScore >= 60"
                  [inBundle]="bundleIds().has(product.id)"
                  [inCompare]="compareIds().has(product.id)"
                  [saved]="savedIds().has(product.id)"
                  [saving]="savingId() === product.id"
                  (saveRequested)="onSaveProduct($event)"
                  (bundleToggled)="onToggleBundle($event)"
                  (compareToggled)="onToggleCompare($event)"
                  (noteRequested)="onWriteNote($event)"
                  (hideRequested)="onHideProduct($event)"
                />
              }
            </div>
          }
        }
      </div>
      @if (compareItems().length === 2) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-[#35251F]/50 p-4"
          (click)="clearCompare()"
        >
          <div
            class="w-full max-w-3xl rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] p-6 shadow-xl"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-center justify-between gap-3 border-b border-[#E9DCCE] pb-3">
              <h3 class="font-['Fraunces'] text-xl font-normal text-[#35251F]">Side-by-Side Gift Comparison</h3>
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  (click)="onCopyComparison()"
                  class="rounded-[2px] border border-[#B99B83] px-3 py-1 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC]"
                >
                  Copy Comparison
                </button>
                <button
                  type="button"
                  (click)="clearCompare()"
                  class="text-sm font-medium text-[#795747] hover:text-[#35251F]"
                >
                  ✕
                </button>
              </div>
            </div>
            <div class="mt-4 grid gap-4 sm:grid-cols-2">
              @for (item of compareItems(); track item.id) {
                <div class="flex flex-col border border-[#E9DCCE] bg-[#F8F3EC]/50 p-4">
                  <img
                    [src]="item.imageUrl"
                    [alt]="item.title"
                    class="h-40 w-full object-contain bg-[#FFFFFF] p-2"
                  />
                  <h4 class="mt-3 font-['Fraunces'] text-base font-medium text-[#35251F]">{{ item.title }}</h4>
                  <p class="mt-1 text-xs text-[#795747]">{{ item.merchant }} · {{ item.matchScore }}% Match</p>
                  <p class="mt-2 text-base font-semibold text-[#35251F]">
                    {{ currencyService.formatProductPrice(item.price, item.currency || 'INR').displayText }}
                  </p>
                  <p class="mt-2 flex-1 text-xs leading-relaxed text-[#795747]">{{ item.matchExplanation }}</p>
                  <a
                    [href]="item.productUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-[2px] bg-[#35251F] px-4 py-2 text-xs font-medium text-[#F8F3EC] hover:bg-[#795747]"
                  >
                    View on {{ item.merchant }} ↗
                  </a>
                </div>
              }
              @if (hiddenIds().size > 0) {
                <button
                  type="button"
                  (click)="restoreHidden()"
                  class="inline-flex min-h-[40px] shrink-0 items-center rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC] px-3 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/70"
                >
                  ↺ Restore hidden ({{ hiddenIds().size }})
                </button>
              }
              @if (savedIds().size > 0) {
                <a
                  routerLink="/wishlist"
                  class="inline-flex min-h-[40px] shrink-0 items-center rounded-[2px] border border-[#35251F]/40 bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC]"
                >
                  View Wishlist ({{ savedIds().size }}) →
                </a>
              }
            </div>
          </div>
        </div>
      }
      @if (noteModalProduct()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-[#35251F]/50 p-4"
          (click)="closeNoteModal()"
        >
          <div
            class="w-full max-w-lg rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] p-6 shadow-xl"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-start justify-between gap-4 border-b border-[#E9DCCE] pb-3">
              <div>
                <p class="text-[11px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  AI Gift Card Notes
                </p>
                <h3 class="mt-1 font-['Fraunces'] text-lg font-normal text-[#35251F]">
                  {{ noteModalProduct()!.title }}
                </h3>
              </div>
              <button
                type="button"
                (click)="closeNoteModal()"
                class="text-sm font-medium text-[#795747] hover:text-[#35251F]"
              >
                ✕
              </button>
            </div>
            @if (noteLoading()) {
              <p class="py-8 text-center text-sm text-[#795747]">Writing personalized card notes...</p>
            } @else {
              <div class="mt-4 space-y-3">
                @for (n of generatedNotes(); track n.tone) {
                  <div class="border border-[#E9DCCE] bg-[#F8F3EC]/60 p-3.5">
                    <div class="flex items-center justify-between">
                      <span class="text-[11px] font-semibold tracking-wider uppercase text-[#795747]">
                        {{ n.tone }}
                      </span>
                      <button
                        type="button"
                        (click)="copyNoteText(n.message)"
                        class="text-xs font-medium text-[#35251F] underline hover:text-[#795747]"
                      >
                        Copy
                      </button>
                    </div>
                    <p class="mt-1.5 text-sm leading-relaxed text-[#35251F]">{{ n.message }}</p>
                  </div>
                }
              </div>
              @if (wrappingIdeas().length > 0) {
                <div class="mt-5 border-t border-[#E9DCCE] pt-4">
                  <p class="text-[11px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                    Wrapping &amp; Unboxing Ideas
                  </p>
                  <ul class="mt-2.5 space-y-2">
                    @for (idea of wrappingIdeas(); track idea) {
                      <li class="flex items-start gap-2 text-xs leading-relaxed text-[#35251F]">
                        <span class="mt-0.5 shrink-0 text-[#795747]">✦</span>
                        <span>{{ idea }}</span>
                      </li>
                    }
                  </ul>
                </div>
              }
            }
          </div>
        </div>
      }
      @if (bundleItems().length > 0) {
        <div
          class="fixed right-4 bottom-4 left-4 z-40 mx-auto max-w-4xl rounded-[2px] border border-[#35251F] bg-[#35251F] px-5 py-3.5 text-[#F8F3EC] shadow-lg sm:right-6 sm:left-6"
        >
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <p class="text-xs font-semibold tracking-wider uppercase text-[#E9DCCE]">
                Custom Gift Hamper · {{ bundleItems().length }} {{ bundleItems().length === 1 ? 'item' : 'items' }}
              </p>
              <p class="mt-0.5 text-sm">
                Total: <strong>{{ currencyService.formatProductPrice(bundleTotal(), 'INR').displayText }}</strong>
                @if (splitCount() > 1) {
                  <span class="ml-2 text-xs text-[#E9DCCE]">
                    · {{ splitCount() }} people: <strong>{{ currencyService.formatProductPrice(perPersonSplit(), 'INR').displayText }} each</strong>
                  </span>
                }
                @if (result()?.preferences?.maxBudget) {
                  <span class="ml-2 text-xs" [class]="bundleOverBudget() ? 'text-amber-300' : 'text-[#E9DCCE]'">
                    ({{ bundleOverBudget() ? 'Above' : 'Within' }} {{ currencyService.formatProductPrice(result()!.preferences.maxBudget, 'INR').displayText }} budget)
                  </span>
                }
              </p>
            </div>
            <div class="flex shrink-0 flex-wrap items-center gap-2">
              <div class="inline-flex min-h-[40px] items-center rounded-[2px] border border-[#B99B83]/60 px-2 text-xs text-[#E9DCCE]">
                <span class="mr-2">Split:</span>
                <button type="button" (click)="adjustSplit(-1)" class="px-1.5 font-bold hover:text-[#FFFFFF]">-</button>
                <span class="min-w-[20px] text-center font-medium text-[#FFFFFF]">{{ splitCount() }}</span>
                <button type="button" (click)="adjustSplit(1)" class="px-1.5 font-bold hover:text-[#FFFFFF]">+</button>
              </div>
              <button
                type="button"
                (click)="onCopyBundle()"
                class="min-h-[40px] rounded-[2px] bg-[#F8F3EC] px-4 py-2 text-xs font-medium text-[#35251F] transition hover:bg-[#E9DCCE]"
              >
                Copy Hamper
              </button>
              <button
                type="button"
                (click)="clearBundle()"
                class="min-h-[40px] rounded-[2px] border border-[#B99B83]/60 px-3 py-2 text-xs font-medium text-[#E9DCCE] transition hover:border-[#F8F3EC] hover:text-[#FFFFFF]"
              >
                Clear
              </button>
            </div>
          </div>
          @if (hamperAddOn(); as addon) {
            <div class="mt-2.5 flex items-center justify-between gap-3 border-t border-[#B99B83]/30 pt-2.5 text-xs">
              <span class="min-w-0 truncate text-[#E9DCCE]">
                Pairs well with: <strong class="text-[#FFFFFF]">{{ addon.title }}</strong>
                ({{ currencyService.formatProductPrice(addon.price, addon.currency).displayText }})
              </span>
              <button
                type="button"
                (click)="onToggleBundle(addon)"
                class="shrink-0 rounded-[2px] border border-[#E9DCCE]/60 px-2.5 py-1 text-[11px] font-medium text-[#F8F3EC] transition hover:bg-[#F8F3EC] hover:text-[#35251F]"
              >
                + Add to Hamper
              </button>
            </div>
          }
        </div>
      }
      @if (showBackToTop()) {
        <button
          type="button"
          (click)="scrollToTop()"
          aria-label="Back to top"
          class="fixed right-6 bottom-6 z-30 inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-[#35251F] bg-[#35251F] px-4 py-2 text-xs font-medium tracking-wide text-[#F8F3EC] shadow-md transition hover:bg-[#795747]"
        >
          ↑ Top
        </button>
      }
    </div>
  `,
})
export class RecommendationsComponent implements OnInit {
  private readonly giftState = inject(GiftStateService);
  private readonly api = inject(ApiService);
  readonly currencyService = inject(CurrencyService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly result = this.giftState.latestResult;
  readonly loadingSavedSearch = signal(false);
  readonly savedSearchError = signal('');
  readonly viewMode = signal<ViewMode>('grouped');
  readonly merchantFilter = signal('ALL');
  readonly categoryFilter = signal('ALL');
  readonly sortBy = signal<SortOption>('match_desc');
  readonly surpriseProductId = signal<string | null>(null);
  readonly budgetCapOverride = signal<number | null>(null);
  readonly hiddenIds = signal<Set<string>>(new Set());
  readonly activeBudgetCap = computed(() => this.budgetCapOverride() ?? this.result()?.preferences?.maxBudget ?? null);
  readonly sliderMaxBudget = computed(() => Math.max(this.result()?.preferences?.maxBudget ?? 5000, 15000));

  readonly adultConsentConfirmed = signal<boolean | null>(null);
  readonly adultNoticeVisible = computed(() =>
    shouldShowAdultNotice(this.result()?.preferences, this.adultConsentConfirmed())
  );

  readonly savedIds = signal<Set<string>>(new Set());
  readonly savingId = signal<string | null>(null);

  readonly sourceSummary = computed(() => {
    const meta = this.result()?.meta.discoveryMeta;
    if (!meta) return 'Verified Multi-Store Curated Catalogue';
    const hasLiveResults = meta.providers.some((p) => p.used && (p.count || 0) > 0);
    if (hasLiveResults && meta.curatedFallbackUsed) {
      return 'Live Storefront Feeds + Verified Curated Catalogue';
    }
    if (hasLiveResults) {
      return 'Live Merchant & Storefront APIs';
    }
    return 'Verified Multi-Store Curated Catalogue';
  });

  readonly fallbackNote = computed<string | null>(() => {
    const groups = this.result()?.groupedRecommendations || [];
    const fallbackGroup = groups.find((group) => group.kind === 'fallback' && group.items.length > 0);
    return fallbackGroup?.note ?? null;
  });

  readonly availableMerchants = computed(() => {
    const items = this.result()?.recommendations || [];
    return Array.from(new Set(items.map((i) => i.merchant)));
  });

  readonly availableCategories = computed(() => {
    const items = this.result()?.recommendations || [];
    return Array.from(new Set(items.map((i) => i.category)));
  });

  readonly filteredProducts = computed(() => {
    return this.applyFiltersAndSort(this.result()?.recommendations || []);
  });

  readonly filteredGroups = computed<InterestRecommendationGroup[]>(() => {
    const res = this.result();
    if (!res) return [];
    const groups = res.groupedRecommendations || [];
    if (groups.length === 0) return [];

    return groups.map((group) => {
      const filteredItems = this.applyFiltersAndSort(group.items);
      return {
        ...group,
        items: filteredItems,
        count: filteredItems.length,
      };
    });
  });

  private async loadAdultConsent(): Promise<void> {
    try {
      const profile = await firstValueFrom(this.api.getMyProfile());
      this.adultConsentConfirmed.set(profile.adultConsent?.confirmed === true);
    } catch {
      // Unknown consent: the notice stays hidden rather than guessing.
      this.adultConsentConfirmed.set(null);
    }
  }

  ngOnInit(): void {
    void this.loadAdultConsent();
    this.route.queryParamMap
      .pipe(
        switchMap((params) => {
          const searchId = params.get('searchId');
          this.savedSearchError.set('');
          if (!searchId) {
            this.loadingSavedSearch.set(false);
            return EMPTY;
          }
          if (this.giftState.latestResult()?.searchId === searchId) {
            this.loadingSavedSearch.set(false);
            return EMPTY;
          }
          this.resetFilters();
          this.loadingSavedSearch.set(true);
          return this.api.getSearchHistoryById(searchId).pipe(
            tap((savedResult) => {
              this.giftState.setResult(savedResult);
              this.loadingSavedSearch.set(false);
            }),
            catchError((err) => {
              this.savedSearchError.set(
                err instanceof Error ? err.message : 'Could not load saved gift search.'
              );
              this.loadingSavedSearch.set(false);
              return of(null);
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();

    this.api.getWishlist().subscribe({
      next: (items) => {
        this.savedIds.set(new Set(items.map((w) => w.productId)));
      },
      error: () => {
        // Non-blocking if wishlist hasn't been configured yet
      },
    });
  }

  onSearchAgain(): void {
    const current = this.result();
    if (!current) {
      void this.router.navigate(['/quiz']);
      return;
    }
    this.giftState.setPrefillPreferences(current.preferences);
    void this.router.navigate(['/quiz'], {
      queryParams: current.searchId ? { searchId: current.searchId } : { reuse: '1' },
    });
  }

  resetFilters(): void {
    this.merchantFilter.set('ALL');
    this.categoryFilter.set('ALL');
    this.sortBy.set('match_desc');
    this.budgetCapOverride.set(null);
    this.hiddenIds.set(new Set());
  }

  onHideProduct(product: RecommendedProduct): void {
    this.hiddenIds.update((set) => {
      const next = new Set(set);
      next.add(product.id);
      return next;
    });
    this.toast.info(`Hidden "${product.title}"`);
  }

  restoreHidden(): void {
    this.hiddenIds.set(new Set());
    this.toast.info('Restored hidden gifts.');
  }

  async onSaveProduct(product: RecommendedProduct): Promise<void> {
    this.savingId.set(product.id);
    try {
      await firstValueFrom(
        this.api.addToWishlist({
          productId: product.id,
          title: product.title,
          description: product.description,
          imageUrl: product.imageUrl,
          imageType: product.imageType,
          price: product.price,
          priceStatus: product.priceStatus,
          currency: product.currency,
          merchant: product.merchant,
          productUrl: product.productUrl,
          category: product.category,
          matchScore: product.matchScore,
        })
      );
      this.savedIds.update((prev) => new Set([...prev, product.id]));
      this.toast.success('Saved to your Wishlist!');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      this.savingId.set(null);
    }
  }

  readonly showBackToTop = signal(false);
  readonly bundleIds = signal<Set<string>>(new Set());
  readonly splitCount = signal<number>(1);

  readonly perPersonSplit = computed(() =>
    Math.ceil(this.bundleTotal() / Math.max(1, this.splitCount()))
  );

  adjustSplit(delta: number): void {
    this.splitCount.update((n) => Math.max(1, Math.min(20, n + delta)));
  }
  readonly compareIds = signal<Set<string>>(new Set());

  readonly compareItems = computed(() => {
    const ids = this.compareIds();
    const all = this.result()?.recommendations || [];
    return all.filter((item) => ids.has(item.id)).slice(0, 2);
  });

  onToggleCompare(product: RecommendedProduct): void {
    this.compareIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(product.id)) {
        next.delete(product.id);
      } else if (next.size >= 2) {
        this.toast.info('Select up to 2 gifts to compare.');
      } else {
        next.add(product.id);
      }
      return next;
    });
  }

  clearCompare(): void {
    this.compareIds.set(new Set());
  }

  async onCopyComparison(): Promise<void> {
    const items = this.compareItems();
    if (items.length !== 2) return;
    const lines = items.map(
      (item, idx) =>
        `${idx + 1}. ${item.title} (${item.merchant}) — ${this.currencyService.formatProductPrice(item.price, item.currency).displayText} | Relevance: ${item.matchScore}/100\n   ${item.productUrl}`
    );
    try {
      await navigator.clipboard.writeText(`Side-by-Side Gift Comparison:\n\n${lines.join('\n\n')}`);
      this.toast.success('Comparison copied to clipboard!');
    } catch {
      this.toast.error('Could not copy comparison.');
    }
  }
  readonly noteModalProduct = signal<RecommendedProduct | null>(null);
  readonly noteLoading = signal(false);
  readonly generatedNotes = signal<Array<{ tone: string; message: string }>>([]);
  readonly wrappingIdeas = computed<string[]>(() => {
    const product = this.noteModalProduct();
    if (!product) return [];

    const category = (product.category || '').toLowerCase();
    const occasion = (this.result()?.preferences?.occasion || '').toLowerCase();
    const ideas: string[] = [];

    if (category.includes('jewel') || category.includes('fashion') || category.includes('access')) {
      ideas.push('Place it inside a velvet or linen drawstring pouch tucked into a kraft box with dried baby’s breath.');
    } else if (category.includes('tech') || category.includes('gadget') || category.includes('gaming')) {
      ideas.push('Wrap in matte charcoal or kraft paper with a minimalist twine bow and a small "unbox me" tag.');
    } else if (category.includes('coffee') || category.includes('tea') || category.includes('food')) {
      ideas.push('Pair it with a handwritten brewing or tasting note tied around the neck with jute twine.');
    } else if (category.includes('book') || category.includes('art') || category.includes('stationery')) {
      ideas.push('Wrap in brown kraft paper stamped or doodled with a personal motif, finished with a ribbon bookmark.');
    } else {
      ideas.push('Layer tissue paper in warm neutral tones inside a keepsake box so the unboxing feels intentional.');
    }

    if (occasion.includes('birthday')) {
      ideas.push('Slip a Polaroid or printed memory photo under the ribbon for a personal birthday reveal.');
    } else if (occasion.includes('anniversary') || occasion.includes('valentine') || occasion.includes('romantic')) {
      ideas.push('Seal the envelope with a wax stamp or pressed flower and spritz a hint of perfume on the card.');
    } else {
      ideas.push('Tuck the printed gift note inside the top fold so it is the very first thing they read.');
    }

    ideas.push('Add a small sprig of eucalyptus or cinnamon stick under the twine for an effortless tactile finish.');
    return ideas;
  });

  async onWriteNote(product: RecommendedProduct): Promise<void> {
    const res = this.result();
    this.noteModalProduct.set(product);
    this.noteLoading.set(true);
    this.generatedNotes.set([]);
    try {
      const data = await firstValueFrom(
        this.api.generateGiftNote({
          productTitle: product.title,
          relationship: res?.preferences?.relationship,
          occasion: res?.preferences?.occasion,
          personality: res?.preferences?.personality,
          recipientName: res?.preferences?.recipientName,
        })
      );
      this.generatedNotes.set(data.notes || []);
    } catch {
      this.toast.error('Could not generate gift notes right now.');
      this.noteModalProduct.set(null);
    } finally {
      this.noteLoading.set(false);
    }
  }

  closeNoteModal(): void {
    this.noteModalProduct.set(null);
  }

  async copyNoteText(message: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(message);
      this.toast.success('Gift note copied!');
    } catch {
      this.toast.error('Could not copy note.');
    }
  }

  readonly bundleItems = computed(() => {
    const ids = this.bundleIds();
    const all = this.result()?.recommendations || [];
    return all.filter((item) => ids.has(item.id));
  });

  readonly bundleTotal = computed(() =>
    this.bundleItems().reduce((sum, item) => sum + (typeof item.price === 'number' ? item.price : 0), 0)
  );
  readonly hamperAddOn = computed<RecommendedProduct | null>(() => {
    const items = this.bundleItems();
    const max = this.result()?.preferences?.maxBudget;
    if (!items.length || typeof max !== 'number') return null;

    const remaining = max - this.bundleTotal();
    if (remaining <= 0) return null;

    const selected = this.bundleIds();
    return (
      this.filteredProducts()
        .filter((p) => !selected.has(p.id) && typeof p.price === 'number' && p.price > 0 && p.price <= remaining)
        .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))[0] ?? null
    );
  });

  readonly bundleOverBudget = computed(() => {
    const max = this.result()?.preferences?.maxBudget;
    return typeof max === 'number' && this.bundleTotal() > max;
  });

  onToggleBundle(product: RecommendedProduct): void {
    this.bundleIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(product.id)) {
        next.delete(product.id);
      } else {
        next.add(product.id);
      }
      return next;
    });
  }

  clearBundle(): void {
    this.bundleIds.set(new Set());
  }

  onSurpriseMe(): void {
    const items = this.filteredProducts();
    if (!items.length) return;

    const topPool = [...items]
      .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))
      .slice(0, Math.min(5, items.length));

    const currentId = this.surpriseProductId();
    const candidates = topPool.length > 1 ? topPool.filter((p) => p.id !== currentId) : topPool;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];

    this.surpriseProductId.set(picked.id);
    this.toast.success(`Surprise pick: ${picked.title}`);

    if (typeof document !== 'undefined') {
      document.getElementById(`gift-card-${picked.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }

  async onCopyBundle(): Promise<void> {
    const res = this.result();
    const items = this.bundleItems();
    if (!res || items.length === 0) return;
    const totalText = this.currencyService.formatProductPrice(this.bundleTotal(), 'INR').displayText;
    const splitText =
      this.splitCount() > 1
        ? ` (${this.splitCount()} people · ${this.currencyService.formatProductPrice(this.perPersonSplit(), 'INR').displayText} each)`
        : '';
    const header = `Custom Gift Hamper for ${res.preferences.recipientName || res.preferences.relationship} (${res.preferences.occasion}) — Total: ${totalText}${splitText}`;
    const lines = items.map((p, idx) => {
      const priceText = this.currencyService.formatProductPrice(p.price, p.currency || 'INR').displayText;
      return `${idx + 1}. ${p.title} — ${priceText} (${p.merchant})\n${p.productUrl}`;
    });
    try {
      await navigator.clipboard.writeText(`${header}\n\n${lines.join('\n\n')}`);
      this.toast.success('Custom gift hamper copied to clipboard!');
    } catch {
      this.toast.error('Could not copy hamper.');
    }
  }

  onWindowScroll(): void {
    this.showBackToTop.set(typeof window !== 'undefined' && window.scrollY > 400);
  }

  scrollToTop(): void {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async onShareGiftList(): Promise<void> {
    const res = this.result();
    const picks = this.filteredProducts().slice(0, 6);
    if (!res || picks.length === 0) {
      this.toast.info('No gifts to share yet.');
      return;
    }
    const header = `Gift ideas for ${res.preferences.recipientName || res.preferences.relationship} (${res.preferences.occasion}):`;
    const lines = picks.map((p, idx) => {
      const priceText = this.currencyService.formatProductPrice(p.price, p.currency || 'INR').displayText;
      return `${idx + 1}. ${p.title} — ${priceText} (${p.merchant})\n${p.productUrl}`;
    });
    // A list is shared only when the owner asks: create a time-limited share first, then copy its link.
    let shareUrl = '';
    if (res.searchId && typeof window !== 'undefined') {
      try {
        await firstValueFrom(this.api.shareSearch(res.searchId));
      } catch {
        this.toast.error('Could not create a share link. Please try again.');
        return;
      }
      shareUrl = `\n\nView full list (link valid for 30 days): ${window.location.origin}/recommendations?shared=${res.searchId}`;
    }
    const text = `${header}\n\n${lines.join('\n\n')}${shareUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      this.toast.success('Gift list copied to clipboard!');
    } catch {
      this.toast.error('Could not copy to clipboard.');
    }
  }

  private applyFiltersAndSort(source: RecommendedProduct[]): RecommendedProduct[] {
    const merchant = this.merchantFilter();
    const category = this.categoryFilter();
    const sort = this.sortBy();
    const budgetCap = this.budgetCapOverride();
    const hidden = this.hiddenIds();

    const filtered = source.filter((item) => {
      if (hidden.has(item.id)) return false;
      if (merchant !== 'ALL' && item.merchant !== merchant) return false;
      if (category !== 'ALL' && item.category !== category) return false;
      if (budgetCap !== null && typeof item.price === 'number' && item.price > budgetCap) return false;
      return true;
    });

    if (sort === 'price_asc') {
      return [...filtered].sort(
        (a, b) =>
          (this.currencyService.convert(a.price, a.currency || 'INR').amount ?? Number.MAX_SAFE_INTEGER) -
          (this.currencyService.convert(b.price, b.currency || 'INR').amount ?? Number.MAX_SAFE_INTEGER)
      );
    }
    if (sort === 'price_desc') {
      return [...filtered].sort(
        (a, b) =>
          (this.currencyService.convert(b.price, b.currency || 'INR').amount ?? -1) -
          (this.currencyService.convert(a.price, a.currency || 'INR').amount ?? -1)
      );
    }
    return [...filtered].sort((a, b) => b.matchScore - a.matchScore);
  }
}