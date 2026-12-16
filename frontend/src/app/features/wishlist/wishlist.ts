import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { WishlistItem } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { CurrencyService } from '../../core/services/currency.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [RouterLink, ConfirmDialogComponent],
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      .wishlist-heading {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }
    `,
  ],
  template: `
    <div class="overflow-x-hidden bg-[#F8F3EC] text-[#35251F]">
      <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <!-- Editorial Wishlist Header -->
        <header class="flex flex-col justify-between gap-6 border-b border-[#B99B83]/45 pb-8 md:flex-row md:items-end">
          <div class="min-w-0">
            <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
              The Gift Lab · Saved Shortlist
            </p>
            <div class="mt-2.5 flex flex-wrap items-baseline gap-3">
              <h1 class="wishlist-heading font-['Fraunces'] text-3xl leading-[1.1] font-normal text-[#35251F] sm:text-4xl lg:text-5xl">
                Your Wishlist
              </h1>
              @if (!loading()) {
                <span class="border border-[#B99B83]/50 bg-[#E9DCCE]/75 px-3 py-1 text-xs font-medium text-[#35251F]">
                  {{ items().length }} {{ items().length === 1 ? 'saved gift' : 'saved gifts' }}
                </span>
              }
            </div>
            <p class="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#795747] sm:text-[15px]">
              All the gifts you've fallen in love with, in one place.
            </p>
          </div>

          <div class="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
            <a
              routerLink="/quiz"
              class="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] bg-[#35251F] px-6 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition duration-200 hover:bg-[#795747] active:scale-[0.98] sm:w-auto"
            >
              <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
                <path d="M8 3.75v8.5M3.75 8h8.5" />
              </svg>
              <span class="sr-only">+{{ ' ' }}</span><span>Explore Gifts</span>
            </a>
            <a
              routerLink="/dashboard"
              class="inline-flex min-h-[40px] items-center justify-center whitespace-nowrap border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
            >
              Back to Dashboard →
            </a>
          </div>
        </header>

        @if (errorMsg()) {
          <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border border-[#795747] bg-[#FFFFFF] p-4 text-sm text-[#35251F]">
            <span>{{ errorMsg() }}</span>
            <button
              type="button"
              (click)="loadWishlist()"
              class="min-h-[40px] rounded-[2px] bg-[#35251F] px-4 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
            >
              Retry
            </button>
          </div>
        }

        @if (loading()) {
          <div
            class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading saved wishlist gifts"
          >
            @for (n of [1, 2, 3]; track n) {
              <div class="flex h-[420px] animate-pulse flex-col border border-[#B99B83]/35 bg-[#FFFFFF]">
                <div class="aspect-[16/10] w-full bg-[#E9DCCE]/70"></div>
                <div class="flex flex-1 flex-col p-6">
                  <div class="h-5 w-3/4 bg-[#E9DCCE]"></div>
                  <div class="mt-3 h-4 w-1/3 bg-[#E9DCCE]/80"></div>
                  <div class="mt-4 h-3.5 w-full bg-[#E9DCCE]/60"></div>
                  <div class="mt-2 h-3.5 w-5/6 bg-[#E9DCCE]/60"></div>
                  <div class="mt-auto h-11 w-full bg-[#E9DCCE]"></div>
                </div>
              </div>
            }
          </div>
        } @else if (items().length === 0 && !errorMsg()) {
          <!-- Empty Wishlist Editorial State -->
          <section class="mt-10 border border-[#B99B83]/45 bg-[#FFFFFF] p-6 sm:p-10 lg:p-14">
            <div class="mx-auto grid max-w-4xl items-center gap-8 md:grid-cols-12 md:gap-10">
              <div class="md:col-span-5">
                <div class="border border-[#B99B83]/40 bg-[#E9DCCE] p-4">
                  <div class="overflow-hidden bg-[#F8F3EC]">
                    <img
                      src="/assets/landing/gift-card-moment.jpg"
                      alt="Wrapped artisanal gift parcel with linen ribbon in warm cream tones"
                      class="aspect-[4/3] w-full object-cover object-center"
                    />
                  </div>
                </div>
              </div>

              <div class="text-center md:col-span-7 md:text-left">
                <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
                  Curated Shortlist
                </p>
                <h2 class="wishlist-heading mt-3 font-['Fraunces'] text-2xl leading-[1.15] font-normal text-[#35251F] sm:text-3xl">
                  Your wishlist is waiting for a little magic!
                </h2>
                <p class="mt-3 text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                  Explore gifts you love and save your favourites here.
                </p>
                <div class="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center md:justify-start">
                  <a
                    routerLink="/quiz"
                    class="inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-7 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition duration-200 hover:bg-[#795747] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#795747] active:scale-[0.98]"
                  >
                    Start the gift quiz
                  </a>
                  <a
                    routerLink="/recommendations"
                    class="inline-flex min-h-[40px] items-center justify-center border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
                  >
                    View Latest Results →
                  </a>
                </div>
              </div>
            </div>
          </section>
        } @else {
          <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              [value]="searchQuery()"
              (input)="searchQuery.set($any($event.target).value)"
              placeholder="Search saved gifts by title, merchant, or note..."
              class="min-h-[42px] w-full max-w-md rounded-[2px] border border-[#B99B83]/70 bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#B99B83] outline-none focus:border-[#35251F]"
            />
            @if (searchQuery().trim()) {
              <span class="text-xs text-[#795747]">
                Showing {{ filteredItems().length }} of {{ items().length }}
              </span>
            }
            <button
              type="button"
              (click)="onCopyShortlist()"
              class="min-h-[42px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC]"
            >
              Copy Shortlist
            </button>
          </div>
          <!-- Saved Gifts Grid -->
          <div class="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr">
            @for (item of filteredItems(); track item.id) {
              <article
                class="group flex h-full flex-col overflow-hidden border border-[#B99B83]/45 bg-[#FFFFFF] transition duration-200 hover:border-[#35251F]"
              >
                <div class="relative aspect-[16/10] w-full overflow-hidden border-b border-[#E9DCCE] bg-[#F8F3EC]">
                  <img
                    [src]="item.imageUrl || '/assets/gifts/placeholder.svg'"
                    [alt]="item.title"
                    (error)="onImageError($event)"
                    referrerpolicy="no-referrer"
                    class="h-full w-full object-contain p-3.5 transition duration-500 ease-out group-hover:scale-[1.03]"
                    loading="lazy"
                  />

                  <div class="absolute top-3 left-3 flex max-w-[58%] flex-wrap gap-1.5">
                    <span class="bg-[#35251F] px-2.5 py-1 text-xs font-medium tracking-[0.12em] text-[#F8F3EC] uppercase">
                      {{ item.merchant }}
                    </span>
                    @if (item.category) {
                      <span class="truncate border border-[#B99B83]/45 bg-[#FFFFFF]/95 px-2.5 py-1 text-xs font-medium text-[#795747]">
                        {{ item.category }}
                      </span>
                    }
                  </div>

                  @if (item.matchScore) {
                    <span class="absolute top-3 right-3 border border-[#B99B83]/45 bg-[#FFFFFF]/95 px-2.5 py-1 text-xs font-medium text-[#35251F]">
                      {{ item.matchScore }}% Match
                    </span>
                  }
                </div>

                <div class="flex flex-1 flex-col p-5 sm:p-6">
                  <h2 class="wishlist-heading line-clamp-2 min-h-[2.85rem] font-['Fraunces'] text-lg leading-snug font-normal text-[#35251F]">
                    {{ item.title }}
                  </h2>

                  <div class="mt-2.5 flex flex-wrap items-center gap-2">
                    @if (item.price !== null) {
                      <span class="font-['Fraunces'] text-xl font-medium text-[#35251F]">
                        {{ currencyService.formatProductPrice(item.price, item.currency || 'INR').displayText }}
                      </span>
                    } @else {
                      <span class="text-sm font-medium text-[#795747]">Check merchant price</span>
                    }

                    <span
                      class="border px-2 py-0.5 text-xs font-medium tracking-wide uppercase"
                      [class]="
                        item.priceStatus === 'verified'
                          ? 'border-[#B99B83]/50 bg-[#F8F3EC] text-[#35251F]'
                          : 'border-[#B99B83]/40 bg-[#E9DCCE]/50 text-[#795747]'
                      "
                    >
                      {{ item.priceStatus === 'verified' ? 'Verified live price' : 'Indicative price' }}
                    </span>
                  </div>
                  @if (item.price !== null && currencyService.formatProductPrice(item.price, item.currency || 'INR').isConverted) {
                    <p class="mt-1 text-xs text-[#795747]">
                      Approximate converted price · Original: {{ currencyService.formatProductPrice(item.price, item.currency || 'INR').originalText }}
                    </p>
                  }

                  <p class="mt-3 line-clamp-2 min-h-[2.6rem] text-sm leading-relaxed text-[#795747]">
                    {{ item.description || 'Curated present saved to your personal Gift Lab shortlist.' }}
                  </p>

                  <div class="mt-3">
                    <input
                      type="text"
                      maxlength="80"
                      [value]="getNote(item.id)"
                      (input)="updateNote(item.id, $any($event.target).value)"
                      placeholder="Add a note (e.g. For Mom's 50th)..."
                      class="w-full rounded-[2px] border border-[#E9DCCE] bg-[#F8F3EC]/60 px-2.5 py-1.5 text-xs text-[#35251F] placeholder:text-[#B99B83] outline-none focus:border-[#35251F]"
                    />
                  </div>

                  <div class="mt-auto flex items-center gap-2.5 border-t border-[#E9DCCE] pt-4">
                    <a
                      [href]="item.productUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[2px] bg-[#35251F] px-4 py-2.5 text-center text-xs font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
                    >
                      View Product ↗
                    </a>
                    <button
                      type="button"
                      (click)="confirmDeleteId.set(item.id)"
                      [disabled]="removingId() === item.id"
                      [attr.aria-label]="'Remove ' + item.title + ' from wishlist'"
                      title="Remove from wishlist"
                      class="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-3 text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE] active:scale-[0.98] disabled:opacity-50"
                    >
                      <svg
                        class="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              </article>
            }
          </div>
        }

        <app-confirm-dialog
          [open]="confirmDeleteId() !== null"
          title="Remove from Wishlist?"
          message="This product will be removed from your saved wishlist."
          confirmLabel="Remove"
          (confirmed)="onConfirmRemove()"
          (cancelled)="confirmDeleteId.set(null)"
        />
      </div>
    </div>
  @if (showBackToTop()) {
    <button
      type="button"
      (click)="scrollToTop()"
      aria-label="Back to top"
      class="fixed right-6 bottom-6 z-30 rounded-[2px] border border-[#B99B83] bg-[#FFFFFF]/95 px-3.5 py-2 text-xs font-medium text-[#35251F] shadow-md transition hover:border-[#35251F] hover:bg-[#F8F3EC]"
    >
      ↑ Top
    </button>
  }
  `,
})
export class WishlistComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  readonly currencyService = inject(CurrencyService);

  readonly loading = signal(true);
  readonly errorMsg = signal('');
  readonly items = signal<WishlistItem[]>([]);
  readonly confirmDeleteId = signal<string | null>(null);
  readonly removingId = signal<string | null>(null);

  readonly showBackToTop = signal(false);

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (typeof window !== 'undefined') {
      this.showBackToTop.set(window.scrollY > 400);
    }
  }

  scrollToTop(): void {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  readonly searchQuery = signal('');
  readonly filteredItems = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.items();
    return this.items().filter((item) => {
      const note = this.getNote(item.id).toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.merchant.toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q) ||
        note.includes(q)
      );
    });
  });

  readonly itemNotes = signal<Record<string, string>>(this.loadNotes());

  private loadNotes(): Record<string, string> {
    if (typeof localStorage === 'undefined') return {};
    try {
      const raw = localStorage.getItem('giftlab_wishlist_notes');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  getNote(id: string): string {
    return this.itemNotes()[id] || '';
  }

  updateNote(id: string, text: string): void {
    const next = { ...this.itemNotes(), [id]: text };
    this.itemNotes.set(next);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('giftlab_wishlist_notes', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
  }

  async onCopyShortlist(): Promise<void> {
    const list = this.filteredItems();
    if (!list.length) return;
    const lines = list.map((item, idx) => {
      const price = item.price !== null ? this.currencyService.formatProductPrice(item.price, item.currency || 'INR').displayText : 'Check price';
      const note = this.getNote(item.id).trim();
      const noteText = note ? ` [Note: ${note}]` : '';
      return `${idx + 1}. ${item.title} (${item.merchant}) — ${price}${noteText}\n   ${item.productUrl}`;
    });
    try {
      await navigator.clipboard.writeText(`My Gift Lab Wishlist:\n\n${lines.join('\n\n')}`);
      this.toast.success('Wishlist copied to clipboard!');
    } catch {
      this.toast.error('Could not copy wishlist.');
    }
  }

  ngOnInit(): void {
    this.loadWishlist();
  }

  loadWishlist(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    this.api.getWishlist().subscribe({
      next: (data) => {
        this.items.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMsg.set(err instanceof Error ? err.message : 'Unable to load wishlist.');
        this.loading.set(false);
      },
    });
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && !img.src.endsWith('/assets/gifts/placeholder.svg')) {
      img.src = '/assets/gifts/placeholder.svg';
    }
  }

  async onConfirmRemove(): Promise<void> {
    const id = this.confirmDeleteId();
    if (!id) return;
    this.confirmDeleteId.set(null);
    this.removingId.set(id);

    try {
      await firstValueFrom(this.api.removeFromWishlist(id));
      this.items.update((list) => list.filter((i) => i.id !== id));
      this.toast.success('Removed from wishlist.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not remove item.');
    } finally {
      this.removingId.set(null);
    }
  }
}
