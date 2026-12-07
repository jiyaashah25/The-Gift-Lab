import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { getMerchantBadgeClass, WishlistItem } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [RouterLink, CurrencyPipe, ConfirmDialogComponent],
  template: `
    <div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p class="text-xs font-semibold tracking-wider text-[#df5b33] uppercase">Saved Picks</p>
          <h1 class="mt-1 font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">Your Gift Wishlist</h1>
        </div>
        <a
          routerLink="/quiz"
          class="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#df5b33] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#c84520] sm:w-auto"
        >
          Find More Gifts
        </a>
      </div>

      @if (errorMsg()) {
        <div class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f1b8ad] bg-[#fdf2f0] p-4 text-sm text-[#8c2718]">
          <span>{{ errorMsg() }}</span>
          <button type="button" (click)="loadWishlist()" class="min-h-[40px] rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold">
            Retry
          </button>
        </div>
      }

      @if (loading()) {
        <div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          @for (n of [1, 2, 3]; track n) {
            <div class="h-64 animate-pulse rounded-2xl border border-[#e8e2da] bg-white p-5"></div>
          }
        </div>
      } @else if (items().length === 0) {
        <div class="mt-8 rounded-3xl border border-[#e8e2da] bg-white p-12 text-center">
          <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">Your wishlist is empty</h2>
          <p class="mt-2 text-sm text-[#453f3a]">
            Save products from your recommendation results to keep track of your favorite options.
          </p>
          <a
            routerLink="/quiz"
            class="mt-5 inline-block rounded-xl bg-[#df5b33] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Start Gift Quiz
          </a>
        </div>
      } @else {
        <div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          @for (item of items(); track item.id) {
            <article class="flex flex-col overflow-hidden rounded-2xl border border-[#e8e2da] bg-white shadow-xs">
              <div class="relative aspect-[16/10] bg-[#f5efe8]">
                <img
                  [src]="item.imageUrl || '/assets/gifts/placeholder.svg'"
                  [alt]="item.title"
                  (error)="onImageError($event)"
                  referrerpolicy="no-referrer"
                  class="h-full w-full object-contain p-3"
                  loading="lazy"
                />
                <span
                  class="absolute top-3 left-3 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-xs"
                  [class]="merchantBadgeClass(item.merchant)"
                >
                  {{ item.merchant }}
                </span>
                @if (item.matchScore) {
                  <span class="absolute top-3 right-3 rounded-full bg-[#3d6b52] px-2.5 py-1 text-[11px] font-bold text-white">
                    {{ item.matchScore }}% Match
                  </span>
                }
              </div>

              <div class="flex flex-1 flex-col p-5">
                <h3 class="line-clamp-2 font-['Fraunces'] text-lg font-semibold text-[#1a1816]">
                  {{ item.title }}
                </h3>
                <p class="mt-2 text-lg font-bold text-[#1a1816]">
                  @if (item.price !== null) {
                    {{ item.price | currency: item.currency : 'symbol' : '1.0-0' }}
                  } @else {
                    Check merchant price
                  }
                  <span class="ml-1.5 text-xs font-medium text-[#786f67]">
                    ({{ item.priceStatus === 'verified' ? 'Verified' : 'Indicative' }})
                  </span>
                </p>

                <div class="mt-auto flex flex-wrap gap-2.5 pt-5">
                  <a
                    [href]="item.productUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#df5b33] px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-[#c84520]"
                  >
                    View Product ↗
                  </a>
                  <button
                    type="button"
                    (click)="confirmDeleteId.set(item.id)"
                    class="min-h-[44px] rounded-xl border border-[#dfd7cd] bg-white px-4 py-2.5 text-sm font-medium text-[#8c2718] hover:bg-[#fdf2f0]"
                  >
                    Remove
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
  `,
})
export class WishlistComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly errorMsg = signal('');
  readonly items = signal<WishlistItem[]>([]);
  readonly confirmDeleteId = signal<string | null>(null);
  readonly merchantBadgeClass = getMerchantBadgeClass;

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

    try {
      await firstValueFrom(this.api.removeFromWishlist(id));
      this.items.update((list) => list.filter((i) => i.id !== id));
      this.toast.success('Removed from wishlist.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not remove item.');
    }
  }
}

