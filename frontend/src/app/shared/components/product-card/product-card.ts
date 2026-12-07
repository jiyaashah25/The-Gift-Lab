import { Component, computed, input, output, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { getMerchantBadgeClass, RecommendedProduct } from '../../../core/models/gift.models';

const PLACEHOLDER_IMAGE = '/assets/gifts/placeholder.svg';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CurrencyPipe],
  template: `
    <article
      class="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#e8e2da] bg-white shadow-xs transition hover:border-[#d7cdc0] hover:shadow-md"
    >
      <div class="relative aspect-[16/10] w-full overflow-hidden bg-[#f5efe8]">
        <img
          [src]="displayImageUrl()"
          [alt]="product().title"
          (error)="onImageError()"
          referrerpolicy="no-referrer"
          class="h-full w-full object-contain p-3"
          loading="lazy"
        />
        @if (secondaryImage(); as second) {
          <img
            [src]="second"
            [alt]="product().title + ' (alternate view)'"
            (error)="failedSecondaryUrl.set(second)"
            referrerpolicy="no-referrer"
            class="absolute inset-0 h-full w-full bg-[#f5efe8] object-contain p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            loading="lazy"
          />
        }
        <div class="absolute top-3 left-3 flex max-w-[65%] flex-wrap gap-1.5">
          <span
            class="rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide shadow-xs"
            [class]="merchantBadgeClass(product().merchant)"
          >
            {{ product().merchant }}
          </span>
          <span class="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#453f3a] shadow-xs">
            {{ product().category }}
          </span>
        </div>

        <div
          class="absolute top-3 right-3 rounded-full bg-[#3d6b52] px-2.5 py-1 text-xs font-bold text-white shadow-xs"
        >
          {{ product().matchScore }}% Match
        </div>

        @if (imageBadge()) {
          <span
            class="absolute right-3 bottom-2.5 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#786f67] shadow-2xs"
          >
            {{ imageBadge() }}
          </span>
        }
      </div>

      <div class="flex flex-1 flex-col p-5">
        <h3 class="line-clamp-2 font-['Fraunces'] text-lg leading-snug font-semibold text-[#1a1816]">
          {{ product().title }}
        </h3>

        <div class="mt-2.5 flex flex-wrap items-center gap-2">
          @if (product().price !== null) {
            <span class="text-xl font-bold text-[#1a1816]">
              {{ product().price | currency: product().currency : 'symbol' : '1.0-0' }}
            </span>
            @if (product().compareAtPrice && product().discountPercent) {
              <span class="text-sm text-[#786f67] line-through">
                {{ product().compareAtPrice | currency: product().currency : 'symbol' : '1.0-0' }}
              </span>
              <span class="rounded-md bg-[#fdf5f2] px-2 py-0.5 text-[11px] font-semibold text-[#a53517]">
                {{ product().discountPercent }}% off
              </span>
            }
          } @else {
            <span class="text-sm font-semibold text-[#786f67]">Check live price</span>
          }

          <span
            class="rounded-md px-2 py-0.5 text-[11px] font-medium"
            [class]="
              product().priceStatus === 'verified'
                ? 'bg-[#f3f7f4] text-[#3d6b52]'
                : 'bg-[#fdf5f2] text-[#a53517]'
            "
          >
            {{ product().priceStatus === 'verified' ? 'Verified live price' : 'Indicative price' }}
          </span>
        </div>

        <p class="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[#453f3a]">
          {{ product().description }}
        </p>

        <div class="mt-3.5 rounded-xl bg-[#faf8f5] p-3 text-xs leading-relaxed text-[#453f3a]">
          <span class="font-semibold text-[#1a1816]">Why it fits:</span>
          {{ product().matchExplanation }}
        </div>

        <div class="mt-3">
          <button
            type="button"
            (click)="showBreakdown.set(!showBreakdown())"
            class="text-xs font-semibold text-[#3d6b52] hover:underline"
          >
            {{ showBreakdown() ? 'Hide score breakdown' : 'View compatibility breakdown' }}
          </button>

          @if (showBreakdown()) {
            <div class="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-[#eee7de] p-2.5 text-[11px]">
              <div>
                <span class="text-[#786f67]">Interest (40%):</span>
                <strong class="ml-1 text-[#1a1816]">{{ product().scoreBreakdown.interest }}%</strong>
              </div>
              <div>
                <span class="text-[#786f67]">Personality (25%):</span>
                <strong class="ml-1 text-[#1a1816]">{{ product().scoreBreakdown.personality }}%</strong>
              </div>
              <div>
                <span class="text-[#786f67]">Occasion (20%):</span>
                <strong class="ml-1 text-[#1a1816]">{{ product().scoreBreakdown.occasion }}%</strong>
              </div>
              <div>
                <span class="text-[#786f67]">Budget (15%):</span>
                <strong class="ml-1 text-[#1a1816]">{{ product().scoreBreakdown.budget }}%</strong>
              </div>
            </div>
          }
        </div>

        @if (product().lastVerifiedAt) {
          <p class="mt-2 text-[11px] text-[#786f67]">
            Listing verified: {{ product().lastVerifiedAt }}
          </p>
        }

        <div class="mt-auto flex flex-wrap items-center gap-2.5 pt-4">
          <a
            [href]="product().productUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#df5b33] px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#c84520]"
          >
            View on {{ product().merchant }} ↗
          </a>
          <button
            type="button"
            (click)="saveRequested.emit(product())"
            [disabled]="saved() || saving()"
            class="min-h-[44px] rounded-xl border border-[#dfd7cd] bg-white px-4 py-2.5 text-sm font-semibold text-[#453f3a] transition hover:bg-[#f5efe8] disabled:cursor-default disabled:border-[#b9d6c4] disabled:bg-[#f3f7f4] disabled:text-[#3d6b52]"
          >
            @if (saved()) {
              Saved ✓
            } @else if (saving()) {
              Saving...
            } @else {
              Save
            }
          </button>
        </div>
      </div>
    </article>
  `,
})
export class ProductCardComponent {
  readonly product = input.required<RecommendedProduct>();
  readonly saved = input(false);
  readonly saving = input(false);
  readonly saveRequested = output<RecommendedProduct>();
  readonly merchantBadgeClass = getMerchantBadgeClass;

  readonly showBreakdown = signal(false);
  readonly failedImageUrl = signal<string | null>(null);
  readonly failedSecondaryUrl = signal<string | null>(null);

  readonly secondaryImage = computed(() => {
    const url = this.product().secondaryImageUrl?.trim();
    if (!url || url === this.product().imageUrl?.trim() || this.failedSecondaryUrl() === url) {
      return null;
    }
    // Only show an alternate view when the main image is a real marketplace photo
    return this.displayImageUrl().startsWith('/assets/') ? null : url;
  });

  readonly displayImageUrl = computed(() => {
    const url = this.product().imageUrl?.trim();
    if (!url || this.failedImageUrl() === url) return PLACEHOLDER_IMAGE;
    return url;
  });

  readonly imageBadge = computed(() => {
    const url = this.product().imageUrl?.trim();
    if (!url || this.failedImageUrl() === url || this.product().imageType === 'placeholder') {
      return 'Image unavailable';
    }
    if (
      this.product().imageType === 'category-illustration' ||
      this.displayImageUrl().startsWith('/assets/gifts/')
    ) {
      return 'Category illustration';
    }
    return null;
  });

  onImageError(): void {
    const url = this.product().imageUrl?.trim();
    if (url) {
      this.failedImageUrl.set(url);
    }
  }
}