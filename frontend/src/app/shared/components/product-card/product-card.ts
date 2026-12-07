import { Component, computed, input, output, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RecommendedProduct } from '../../../core/models/gift.models';

const PLACEHOLDER_IMAGE = '/assets/gifts/placeholder.svg';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CurrencyPipe],
  styles: [
    `
      .card-title {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }
    `,
  ],
  template: `
    <article
      class="group flex h-full flex-col overflow-hidden border border-[#B99B83]/45 bg-[#FFFFFF] transition duration-200 hover:border-[#35251F]"
    >
      <div class="relative aspect-[16/10] w-full overflow-hidden border-b border-[#E9DCCE] bg-[#F8F3EC]">
        <img
          [src]="displayImageUrl()"
          [alt]="product().title"
          (error)="onImageError()"
          referrerpolicy="no-referrer"
          class="h-full w-full object-contain p-3.5 transition duration-500 group-hover:scale-[1.03]"
          loading="lazy"
        />
        @if (secondaryImage(); as second) {
          <img
            [src]="second"
            [alt]="product().title + ' (alternate view)'"
            (error)="failedSecondaryUrl.set(second)"
            referrerpolicy="no-referrer"
            class="absolute inset-0 h-full w-full bg-[#F8F3EC] object-contain p-3.5 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            loading="lazy"
          />
        }
        <div class="absolute top-3 left-3 flex max-w-[64%] flex-wrap gap-1.5">
          <span class="bg-[#35251F] px-2.5 py-1 text-[10px] font-medium tracking-[0.12em] text-[#F8F3EC] uppercase">
            {{ product().merchant }}
          </span>
          <span class="border border-[#B99B83]/45 bg-[#FFFFFF]/95 px-2.5 py-1 text-[10px] font-medium text-[#795747]">
            {{ product().category }}
          </span>
        </div>

        <div
          class="absolute top-3 right-3 border border-[#B99B83]/45 bg-[#FFFFFF]/95 px-2.5 py-1 text-[11px] font-medium text-[#35251F]"
        >
          {{ product().matchScore }}% Match
        </div>

        @if (imageBadge()) {
          <span
            class="absolute right-3 bottom-2.5 border border-[#B99B83]/40 bg-[#FFFFFF]/95 px-2 py-0.5 text-[10px] font-medium text-[#795747]"
          >
            {{ imageBadge() }}
          </span>
        }
      </div>

      <div class="flex flex-1 flex-col p-5 sm:p-6">
        <h3 class="card-title line-clamp-2 min-h-[2.85rem] font-['Fraunces'] text-lg leading-snug font-normal text-[#35251F]">
          {{ product().title }}
        </h3>

        <div class="mt-2.5 flex flex-wrap items-center gap-2">
          @if (product().price !== null) {
            <span class="font-['Fraunces'] text-xl font-medium text-[#35251F]">
              {{ product().price | currency: product().currency : 'symbol' : '1.0-0' }}
            </span>
            @if (product().compareAtPrice && product().discountPercent) {
              <span class="text-sm text-[#B99B83] line-through">
                {{ product().compareAtPrice | currency: product().currency : 'symbol' : '1.0-0' }}
              </span>
              <span class="border border-[#B99B83]/50 bg-[#E9DCCE]/70 px-2 py-0.5 text-[10px] font-medium text-[#35251F] uppercase">
                {{ product().discountPercent }}% off
              </span>
            }
          } @else {
            <span class="text-sm font-medium text-[#795747]">Check live price</span>
          }

          <span
            class="border px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase"
            [class]="
              product().priceStatus === 'verified'
                ? 'border-[#B99B83]/50 bg-[#F8F3EC] text-[#35251F]'
                : 'border-[#B99B83]/40 bg-[#E9DCCE]/50 text-[#795747]'
            "
          >
            {{ product().priceStatus === 'verified' ? 'Verified live price' : 'Indicative price' }}
          </span>
        </div>

        <p class="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[#795747]">
          {{ product().description }}
        </p>

        <div class="mt-3.5 border border-[#E9DCCE] bg-[#F8F3EC]/80 p-3 text-xs leading-relaxed text-[#795747]">
          <span class="font-medium text-[#35251F]">Why it fits:</span>
          {{ product().matchExplanation }}
        </div>

        <div class="mt-3">
          <button
            type="button"
            (click)="showBreakdown.set(!showBreakdown())"
            class="border-b border-[#795747]/50 pb-0.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
          >
            {{ showBreakdown() ? 'Hide score breakdown' : 'View compatibility breakdown' }}
          </button>

          @if (showBreakdown()) {
            <div class="mt-2.5 grid grid-cols-2 gap-2 border border-[#B99B83]/45 bg-[#F8F3EC]/50 p-3 text-[11px]">
              <div>
                <span class="text-[#795747]">Interest (40%):</span>
                <strong class="ml-1 font-medium text-[#35251F]">{{ product().scoreBreakdown.interest }}%</strong>
              </div>
              <div>
                <span class="text-[#795747]">Personality (25%):</span>
                <strong class="ml-1 font-medium text-[#35251F]">{{ product().scoreBreakdown.personality }}%</strong>
              </div>
              <div>
                <span class="text-[#795747]">Occasion (20%):</span>
                <strong class="ml-1 font-medium text-[#35251F]">{{ product().scoreBreakdown.occasion }}%</strong>
              </div>
              <div>
                <span class="text-[#795747]">Budget (15%):</span>
                <strong class="ml-1 font-medium text-[#35251F]">{{ product().scoreBreakdown.budget }}%</strong>
              </div>
            </div>
          }
        </div>

        @if (product().lastVerifiedAt) {
          <p class="mt-2 text-[11px] text-[#B99B83]">
            Listing verified: {{ product().lastVerifiedAt }}
          </p>
        }

        <div class="mt-auto flex flex-wrap items-center gap-2.5 pt-5">
          <a
            [href]="product().productUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[2px] bg-[#35251F] px-4 py-2.5 text-center text-xs font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
          >
            View on {{ product().merchant }} ↗
          </a>
          <button
            type="button"
            (click)="saveRequested.emit(product())"
            [disabled]="saved() || saving()"
            class="min-h-[44px] rounded-[2px] border px-4 py-2.5 text-xs font-medium transition active:scale-[0.98]"
            [class]="
              saved()
                ? 'cursor-default border-[#35251F] bg-[#E9DCCE] text-[#35251F]'
                : 'border-[#B99B83] bg-[#F8F3EC] text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]/60 disabled:opacity-60'
            "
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

  readonly showBreakdown = signal(false);
  readonly failedImageUrl = signal<string | null>(null);
  readonly failedSecondaryUrl = signal<string | null>(null);

  readonly secondaryImage = computed(() => {
    const url = this.product().secondaryImageUrl?.trim();
    if (!url || url === this.product().imageUrl?.trim() || this.failedSecondaryUrl() === url) {
      return null;
    }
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
