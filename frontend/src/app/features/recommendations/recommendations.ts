import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { InterestRecommendationGroup, RecommendedProduct } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { GiftStateService } from '../../core/services/gift-state.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductCardComponent } from '../../shared/components/product-card/product-card';

type SortOption = 'match_desc' | 'price_asc' | 'price_desc';
type ViewMode = 'grouped' | 'all';

@Component({
  selector: 'app-recommendations',
  standalone: true,
  imports: [RouterLink, FormsModule, ProductCardComponent],
  template: `
    <div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      @if (!result()) {
        <div class="mx-auto max-w-xl rounded-3xl border border-[#e8e2da] bg-white p-10 text-center">
          <h1 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816]">
            No active recommendation session yet
          </h1>
          <p class="mt-2 text-sm text-[#453f3a]">
            Complete our 4-step gift quiz so Gemini AI and our matching engine can rank real gifts for your recipient.
          </p>
          <a
            routerLink="/quiz"
            class="mt-6 inline-block rounded-xl bg-[#df5b33] px-6 py-3 text-sm font-semibold text-white hover:bg-[#c84520]"
          >
            Take the Gift Quiz
          </a>
        </div>
      } @else {
        <!-- AI Strategy Banner -->
        <section class="rounded-3xl border border-[#e8e2da] bg-white p-5 sm:p-8">
          <div class="flex flex-col justify-between gap-4 md:flex-row md:items-start">
            <div class="min-w-0">
              <span class="text-xs font-semibold tracking-wider text-[#3d6b52] uppercase">
                AI Preference Intelligence
              </span>
              <h1 class="mt-1 font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
                Gifts for {{ result()!.preferences.recipientName || result()!.preferences.relationship }}
                ({{ result()!.preferences.occasion }})
              </h1>
              <p class="mt-1 text-xs break-words font-medium text-[#786f67]">
                Relationship: {{ result()!.preferences.relationship }}
                @if (result()!.preferences.gender) {
                  • Gender: {{ result()!.preferences.gender }}
                }
                • Traits: {{ result()!.preferences.personality.join(', ') }} • Budget:
                ₹{{ result()!.preferences.minBudget }}–₹{{ result()!.preferences.maxBudget }}
              </p>
              <p class="mt-2.5 max-w-3xl text-sm leading-relaxed text-[#453f3a]">
                {{ result()!.intelligence.reasoning }}
              </p>
            </div>
            <a
              routerLink="/quiz"
              class="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-4 py-2.5 text-sm font-semibold text-[#1a1816] hover:bg-[#f2ece4] md:w-auto"
            >
              Adjust Preferences
            </a>
          </div>

          <div class="mt-5 flex flex-wrap gap-2">
            @for (cat of result()!.intelligence.categories; track cat) {
              <span class="rounded-full bg-[#fdf5f2] px-3 py-1 text-xs font-semibold text-[#a53517]">
                {{ cat }}
              </span>
            }
            @for (kw of result()!.intelligence.keywords.slice(0, 6); track kw) {
              <span class="rounded-full bg-[#f3f7f4] px-3 py-1 text-xs font-medium text-[#3d6b52]">
                #{{ kw }}
              </span>
            }
          </div>

          <!-- Transparent Data Source Disclosure -->
          <div class="mt-5 flex flex-wrap gap-3 border-t border-[#f0eae1] pt-4 text-xs text-[#786f67]">
            <span>
              AI Engine:
              <strong class="text-[#1a1816]">
                {{
                  result()!.meta.aiStatus.usedFallback
                    ? 'Rule-based fallback (Gemini key missing)'
                    : 'Google Gemini (' + result()!.meta.aiStatus.model + ')'
                }}
              </strong>
            </span>
            <span>•</span>
            <span>
              Product Source:
              <strong class="text-[#1a1816]">
                {{ sourceSummary() }}
              </strong>
            </span>
          </div>
        </section>

        <!-- Filter, View Toggle & Sort Toolbar -->
        <div class="mt-6 flex flex-col justify-between gap-3.5 rounded-2xl border border-[#e8e2da] bg-white p-4 sm:mt-8 lg:flex-row lg:items-center lg:gap-4">
          <div class="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center">
            <div class="inline-flex w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] p-1 sm:w-auto">
              <button
                type="button"
                (click)="viewMode.set('grouped')"
                class="min-h-[38px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none"
                [class]="
                  viewMode() === 'grouped'
                    ? 'bg-[#1a1816] text-white'
                    : 'text-[#453f3a] hover:text-[#1a1816]'
                "
              >
                By Interest
              </button>
              <button
                type="button"
                (click)="viewMode.set('all')"
                class="min-h-[38px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none"
                [class]="
                  viewMode() === 'all'
                    ? 'bg-[#1a1816] text-white'
                    : 'text-[#453f3a] hover:text-[#1a1816]'
                "
              >
                All Ranked
              </button>
            </div>

            <label class="flex flex-col gap-1 text-xs font-semibold text-[#453f3a] sm:flex-row sm:items-center sm:gap-1.5">
              <span>Merchant:</span>
              <select
                [ngModel]="merchantFilter()"
                (ngModelChange)="merchantFilter.set($event)"
                class="min-h-[40px] w-full rounded-lg border border-[#dfd7cd] bg-[#faf8f5] px-2.5 py-1.5 text-xs font-medium sm:w-auto"
              >
                <option value="ALL">All Merchants</option>
                @for (merchant of availableMerchants(); track merchant) {
                  <option [value]="merchant">{{ merchant }}</option>
                }
              </select>
            </label>

            <label class="flex flex-col gap-1 text-xs font-semibold text-[#453f3a] sm:flex-row sm:items-center sm:gap-1.5">
              <span>Category:</span>
              <select
                [ngModel]="categoryFilter()"
                (ngModelChange)="categoryFilter.set($event)"
                class="min-h-[40px] w-full max-w-full rounded-lg border border-[#dfd7cd] bg-[#faf8f5] px-2.5 py-1.5 text-xs font-medium sm:w-auto"
              >
                <option value="ALL">All Categories</option>
                @for (cat of availableCategories(); track cat) {
                  <option [value]="cat">{{ cat }}</option>
                }
              </select>
            </label>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 sm:justify-start">
            <span class="text-xs text-[#786f67]">{{ filteredProducts().length }} results</span>
            <label class="flex flex-1 items-center justify-end gap-1.5 text-xs font-semibold text-[#453f3a] sm:flex-none">
              <span>Sort:</span>
              <select
                [ngModel]="sortBy()"
                (ngModelChange)="sortBy.set($event)"
                class="min-h-[40px] max-w-full rounded-lg border border-[#dfd7cd] bg-[#faf8f5] px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="match_desc">Highest Match</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </label>
          </div>
        </div>

        <!-- Product Results -->
        @if (result()!.recommendations.length === 0) {
          <div class="mt-8 rounded-2xl border border-[#e8e2da] bg-white p-10 text-center">
            <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">
              No verified products matched those strict interest &amp; budget constraints
            </h2>
            <p class="mt-2 text-sm text-[#453f3a]">
              We avoided showing unrelated products. Try raising your maximum budget or selecting an additional interest in the quiz.
            </p>
            <a
              routerLink="/quiz"
              class="mt-5 inline-block rounded-xl bg-[#df5b33] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Adjust Quiz Search
            </a>
          </div>
        } @else if (viewMode() === 'grouped' && filteredGroups().length > 0) {
          <div class="mt-8 space-y-10">
            @for (group of filteredGroups(); track group.interest) {
              <section>
                <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#e8e2da] pb-3">
                  <h2 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816]">
                    {{ group.interest }}
                  </h2>
                  <span class="rounded-full bg-[#fdf5f2] px-3 py-1 text-xs font-semibold text-[#a53517]">
                    {{ group.items.length }} {{ group.items.length === 1 ? 'option' : 'options' }}
                  </span>
                </div>

                @if (group.items.length === 0) {
                  <div class="mt-4 rounded-2xl border border-[#eee7de] bg-white p-6 text-sm text-[#453f3a]">
                    {{
                      group.emptyReason ||
                        'No verified products matched this interest under your current filters.'
                    }}
                  </div>
                } @else {
                  <div class="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    @for (product of group.items; track product.id) {
                      <app-product-card
                        [product]="product"
                        [saved]="savedIds().has(product.id)"
                        [saving]="savingId() === product.id"
                        (saveRequested)="onSaveProduct($event)"
                      />
                    }
                  </div>
                }
              </section>
            }
          </div>
        } @else if (filteredProducts().length === 0) {
          <div class="mt-8 rounded-2xl border border-[#e8e2da] bg-white p-10 text-center">
            <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">
              No matches fit these filter settings
            </h2>
            <p class="mt-2 text-sm text-[#453f3a]">
              Try resetting your merchant/category filter or raising your maximum budget in the quiz.
            </p>
            <button
              type="button"
              (click)="resetFilters()"
              class="mt-4 rounded-xl bg-[#df5b33] px-5 py-2 text-sm font-semibold text-white"
            >
              Reset Filters
            </button>
          </div>
        } @else {
          <div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            @for (product of filteredProducts(); track product.id) {
              <app-product-card
                [product]="product"
                [saved]="savedIds().has(product.id)"
                [saving]="savingId() === product.id"
                (saveRequested)="onSaveProduct($event)"
              />
            }
          </div>
        }
      }
    </div>
  `,
})
export class RecommendationsComponent implements OnInit {
  private readonly giftState = inject(GiftStateService);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly result = this.giftState.latestResult;
  readonly viewMode = signal<ViewMode>('grouped');
  readonly merchantFilter = signal('ALL');
  readonly categoryFilter = signal('ALL');
  readonly sortBy = signal<SortOption>('match_desc');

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

  ngOnInit(): void {
    this.api.getWishlist().subscribe({
      next: (items) => {
        this.savedIds.set(new Set(items.map((w) => w.productId)));
      },
      error: () => {
        // Non-blocking if wishlist hasn't been configured yet
      },
    });
  }

  resetFilters(): void {
    this.merchantFilter.set('ALL');
    this.categoryFilter.set('ALL');
    this.sortBy.set('match_desc');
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

  private applyFiltersAndSort(source: RecommendedProduct[]): RecommendedProduct[] {
    const merchant = this.merchantFilter();
    const category = this.categoryFilter();
    const sort = this.sortBy();

    const filtered = source.filter((item) => {
      if (merchant !== 'ALL' && item.merchant !== merchant) return false;
      if (category !== 'ALL' && item.category !== category) return false;
      return true;
    });

    if (sort === 'price_asc') {
      return [...filtered].sort(
        (a, b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER)
      );
    }
    if (sort === 'price_desc') {
      return [...filtered].sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
    }
    return [...filtered].sort((a, b) => b.matchScore - a.matchScore);
  }
}
