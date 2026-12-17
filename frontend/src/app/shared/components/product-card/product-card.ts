import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RecommendedProduct } from '../../../core/models/gift.models';
import { CurrencyService } from '../../../core/services/currency.service';

const PLACEHOLDER_IMAGE = '/assets/gifts/placeholder.svg';

export type ProductFeedbackAction = 'opened' | 'saved' | 'dismissed';

export interface ProductFeedbackEvent {
  action: ProductFeedbackAction;
  product: RecommendedProduct;
  searchId: string | null;
  rank: number;
}

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [],
  styles: [
    `
      .card-title {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }
      .carousel-track {
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .carousel-track::-webkit-scrollbar {
        display: none;
      }
    `,
  ],
  template: `
    @if (dismissed()) {
      <article
        class="flex h-full flex-col items-start justify-center gap-2 border border-dashed border-[#B99B83]/60 bg-[#F8F3EC] p-5 text-sm text-[#795747]"
        role="status"
      >
        <p>Removed from your results. We'll show fewer picks like this.</p>
      </article>
    } @else {
    <article
      class="group flex h-full flex-col overflow-hidden border border-[#B99B83]/45 bg-[#FFFFFF] transition duration-200 hover:border-[#35251F]"
    >
      <div
        class="relative aspect-[16/10] w-full overflow-hidden border-b border-[#E9DCCE] bg-[#F8F3EC]"
        (mouseenter)="onMouseEnter()"
        (mouseleave)="onMouseLeave()"
      >
        @if (isTopPick()) {
          <span
            class="absolute top-2.5 left-2.5 z-10 rounded-[2px] bg-[#35251F] px-2.5 py-1 text-[10px] font-semibold tracking-[0.12em] uppercase text-[#F8F3EC] shadow-xs"
          >
            Top Pick
          </span>
        }
        <div
          #carouselTrack
          (scroll)="onCarouselScroll()"
          class="carousel-track flex h-full w-full snap-x snap-mandatory overflow-x-auto scroll-smooth"
          role="region"
          [attr.aria-label]="product().title + ' images'"
        >
          @for (imgUrl of galleryImages(); track imgUrl; let i = $index) {
            <div class="h-full w-full shrink-0 snap-center">
              <img
                [src]="imgUrl"
                [alt]="i === 0 ? product().title : product().title + ' (view ' + (i + 1) + ')'"
                (error)="onImageError(imgUrl)"
                referrerpolicy="no-referrer"
                class="h-full w-full object-contain p-3.5 transition duration-500 group-hover:scale-[1.03]"
                [attr.loading]="isTopPick() && i === 0 ? 'eager' : 'lazy'"
              />
            </div>
          }
        </div>

        @if (hasMultipleImages()) {
          <button
            type="button"
            (click)="prevSlide($event)"
            aria-label="Previous product image"
            class="absolute top-1/2 left-2 z-10 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#B99B83]/60 bg-[#FFFFFF]/95 text-sm font-medium text-[#35251F] opacity-90 shadow-xs transition hover:bg-[#35251F] hover:text-[#FFFFFF] sm:h-7 sm:w-7 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
          >
            ‹
          </button>
          <button
            type="button"
            (click)="nextSlide($event)"
            aria-label="Next product image"
            class="absolute top-1/2 right-2 z-10 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#B99B83]/60 bg-[#FFFFFF]/95 text-sm font-medium text-[#35251F] opacity-90 shadow-xs transition hover:bg-[#35251F] hover:text-[#FFFFFF] sm:h-7 sm:w-7 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
          >
            ›
          </button>

          <div
            class="absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#35251F]/45 px-2.5 py-1 backdrop-blur-[2px]"
            role="tablist"
            aria-label="Product image slides"
          >
            @for (imgUrl of galleryImages(); track imgUrl; let i = $index) {
              <button
                type="button"
                (click)="goToSlide(i, $event)"
                [attr.aria-label]="'Show image ' + (i + 1) + ' of ' + galleryImages().length"
                [attr.aria-selected]="safeIndex() === i ? 'true' : 'false'"
                class="cursor-pointer rounded-full transition-all duration-200"
                [class]="
                  safeIndex() === i
                    ? 'h-2 w-2 scale-110 bg-[#FFFFFF]'
                    : 'h-1.5 w-1.5 bg-[#FFFFFF]/55 hover:bg-[#FFFFFF]/85'
                "
              ></button>
            }
          </div>
        }

        <div class="pointer-events-none absolute top-3 left-3 flex max-w-[58%] flex-wrap gap-1.5">
          <span class="bg-[#35251F] px-2.5 py-1 text-xs font-medium tracking-[0.12em] text-[#F8F3EC] uppercase">
            {{ product().merchant }}
          </span>
          <span class="truncate border border-[#B99B83]/45 bg-[#FFFFFF]/95 px-2.5 py-1 text-xs font-medium text-[#795747]">
            {{ product().category }}
          </span>
        </div>

        <div
          class="absolute top-3 right-3 border border-[#B99B83]/45 bg-[#FFFFFF]/95 px-2.5 py-1 text-xs font-medium text-[#35251F]"
        >
          {{ product().fallbackMatch ? 'Closest fit' : 'Relevance: ' + product().matchScore + '/100' }}
        </div>

        @if (imageBadge()) {
          <span
            class="absolute right-3 bottom-2.5 border border-[#B99B83]/40 bg-[#FFFFFF]/95 px-2 py-0.5 text-xs font-medium text-[#795747]"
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
          @if (priceDisplay().displayText) {
            <span class="font-['Fraunces'] text-xl font-medium text-[#35251F]">
              {{ priceDisplay().displayText }}
            </span>
            @if (compareAtDisplay().displayText && product().discountPercent) {
              <span class="text-sm text-[#795747] line-through">
                {{ compareAtDisplay().displayText }}
              </span>
              <span class="border border-[#B99B83]/50 bg-[#E9DCCE]/70 px-2 py-0.5 text-xs font-medium text-[#35251F] uppercase">
                {{ product().discountPercent }}% off
              </span>
            }
          } @else {
            <span class="text-sm font-medium text-[#795747]">Check live price</span>
          }

          <span
            class="border px-2 py-0.5 text-xs font-medium tracking-wide uppercase"
            [class]="
              product().priceStatus === 'verified'
                ? 'border-[#B99B83]/50 bg-[#F8F3EC] text-[#35251F]'
                : 'border-[#B99B83]/40 bg-[#E9DCCE]/50 text-[#795747]'
            "
          >
            {{ product().priceStatus === 'verified' ? 'Verified live price' : 'Indicative price' }}
          </span>
          @if (isBudgetFriendlyAlternative()) {
            <span class="border border-[#B99B83]/50 bg-[#E9DCCE]/70 px-2 py-0.5 text-xs font-medium text-[#35251F]">
              Budget-friendly alternative
            </span>
          }
        </div>
        @if (priceDisplay().isConverted && priceDisplay().originalText) {
          <p class="mt-1 text-xs text-[#795747]">
            Approximate converted price · Original: {{ priceDisplay().originalText }}
          </p>
        } @else if (priceDisplay().rateUnavailable) {
          <p class="mt-1 text-xs text-[#795747]">
            Original merchant price (conversion unavailable)
          </p>
        }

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
            <div class="mt-2.5 grid grid-cols-2 gap-2 border border-[#B99B83]/45 bg-[#F8F3EC]/50 p-3 text-xs">
              <div>
                <span class="text-[#795747]">Interest (35%):</span>
                <strong class="ml-1 font-medium text-[#35251F]">{{ product().scoreBreakdown.interest }}%</strong>
              </div>
              <div>
                <span class="text-[#795747]">Personality (15%):</span>
                <strong class="ml-1 font-medium text-[#35251F]">{{ product().scoreBreakdown.personality }}%</strong>
              </div>
              <div>
                <span class="text-[#795747]">Relationship + occasion (40%):</span>
                <strong class="ml-1 font-medium text-[#35251F]">{{ product().scoreBreakdown.context }}%</strong>
              </div>
              <div>
                <span class="text-[#795747]">Budget (10%):</span>
                <strong class="ml-1 font-medium text-[#35251F]">{{ product().scoreBreakdown.budget }}%</strong>
              </div>
            </div>
          }
        </div>

        @if (product().lastVerifiedAt) {
          <p class="mt-2 text-xs text-[#B99B83]">
            @if (product().priceStatus === 'verified') {
              Listing verified: {{ product().lastVerifiedAt }}
            } @else {
              Price indicative · listing last checked: {{ product().lastVerifiedAt }}
            }
          </p>
        }

        <div class="mt-auto flex flex-wrap items-center gap-2.5 pt-5">
          <a
            [href]="product().productUrl"
            target="_blank"
            rel="noopener noreferrer"
            (click)="onOpen()"
            class="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[2px] bg-[#35251F] px-4 py-2.5 text-center text-xs font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
          >
            View on {{ product().merchant }} ↗
          </a>
          <button
            type="button"
            (click)="onSave()"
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
          <button
            type="button"
            (click)="onHide()"
            title="Hide this gift"
            class="min-h-[44px] rounded-[2px] border border-[#E9DCCE] px-3 py-2.5 text-xs font-medium text-[#795747] transition hover:border-[#35251F] hover:text-[#35251F]"
          >
            ✕ Hide
          </button>
          <button
            type="button"
            (click)="onToggleBundle()"
            class="min-h-[44px] rounded-[2px] border px-3 py-2.5 text-xs font-medium transition active:scale-[0.98]"
            [class]="
              inBundle()
                ? 'border-[#35251F] bg-[#35251F] text-[#F8F3EC]'
                : 'border-[#B99B83] bg-[#F8F3EC] text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]/60'
            "
          >
            {{ inBundle() ? 'In Bundle ✓' : '+ Bundle' }}
          </button>
          <button
            type="button"
            (click)="onToggleCompare()"
            class="min-h-[44px] rounded-[2px] border px-3 py-2.5 text-xs font-medium transition active:scale-[0.98]"
            [class]="
              inCompare()
                ? 'border-[#35251F] bg-[#35251F] text-[#F8F3EC]'
                : 'border-[#B99B83] bg-[#F8F3EC] text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]/60'
            "
          >
            {{ inCompare() ? 'Comparing ✓' : 'Compare' }}
          </button>
          <button
            type="button"
            (click)="onWriteNote()"
            class="min-h-[44px] rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-3 py-2.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/60 active:scale-[0.98]"
          >
            Write Note
          </button>
          <button
            type="button"
            (click)="onCopyLink()"
            class="min-h-[44px] rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-3 py-2.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/60 active:scale-[0.98]"
          >
            {{ copied() ? 'Copied ✓' : 'Copy Link' }}
          </button>
          <button
            type="button"
            (click)="onDismiss()"
            class="min-h-[44px] rounded-[2px] border border-transparent px-3 py-2.5 text-xs font-medium text-[#795747] underline-offset-2 transition hover:text-[#35251F] hover:underline"
          >
            Not for me
          </button>
        </div>
      </div>
    </article>
    }
  `,
})
export class ProductCardComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly currencyService = inject(CurrencyService);

  readonly product = input.required<RecommendedProduct>();
  readonly inBundle = input<boolean>(false);
  readonly bundleToggled = output<RecommendedProduct>();
  readonly inCompare = input<boolean>(false);
  readonly compareToggled = output<RecommendedProduct>();
  readonly noteRequested = output<RecommendedProduct>();
  readonly hideRequested = output<RecommendedProduct>();

  onHide(): void {
    this.hideRequested.emit(this.product());
  }
  readonly copied = signal(false);

  onToggleCompare(): void {
    this.compareToggled.emit(this.product());
  }

  onWriteNote(): void {
    this.noteRequested.emit(this.product());
  }

  onToggleBundle(): void {
    this.bundleToggled.emit(this.product());
  }

  async onCopyLink(): Promise<void> {
    const url = this.product().productUrl;
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // Ignore clipboard permission errors silently
    }
  }

  readonly priceDisplay = computed(() =>
    this.currencyService.formatProductPrice(
      this.product().price,
      this.product().currency || 'INR'
    )
  );

  readonly compareAtDisplay = computed(() =>
    this.currencyService.formatProductPrice(
      this.product().compareAtPrice ?? null,
      this.product().currency || 'INR'
    )
  );
  readonly minBudget = input<number | null>(null);
  readonly isTopPick = input<boolean>(false);
  readonly saved = input(false);
  readonly saving = input(false);
  readonly hoverIntervalMs = input(1500);
  // The parent passes the search this card came from and its position in the results.
  readonly searchId = input<string | null>(null);
  readonly rank = input(0);

  readonly saveRequested = output<RecommendedProduct>();
  readonly feedbackRequested = output<ProductFeedbackEvent>();

  readonly carouselTrack = viewChild<ElementRef<HTMLDivElement>>('carouselTrack');

  readonly showBreakdown = signal(false);
  readonly dismissed = signal(false);
  readonly failedImageUrls = signal<Set<string>>(new Set());
  readonly activeIndex = signal(0);
  readonly isHovered = signal(false);

  readonly isBudgetFriendlyAlternative = computed(() => {
    const minBudget = this.minBudget();
    const price = this.product().price;
    return minBudget !== null && price !== null && price < minBudget;
  });

  private hoverTimer: ReturnType<typeof setInterval> | null = null;
  private programmaticScrollUntil = 0;

  constructor() {
    effect(() => {
      this.product().id;
      this.activeIndex.set(0);
      this.scrollTrackTo(0, false);
    });
    this.destroyRef.onDestroy(() => this.stopAutoCycle());
  }

  readonly galleryImages = computed(() => {
    const prod = this.product();
    if (prod.imageType === 'placeholder') {
      return [PLACEHOLDER_IMAGE];
    }

    const failed = this.failedImageUrls();
    const candidates = [
      ...(Array.isArray(prod.images) ? prod.images : []),
      prod.imageUrl,
      prod.secondaryImageUrl,
    ];
    const unique: string[] = [];
    for (const candidate of candidates) {
      const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
      if (trimmed && !failed.has(trimmed) && !unique.includes(trimmed)) {
        unique.push(trimmed);
      }
    }
    return unique.length > 0 ? unique : [PLACEHOLDER_IMAGE];
  });

  readonly hasMultipleImages = computed(() => this.galleryImages().length > 1);

  readonly safeIndex = computed(() => {
    const len = this.galleryImages().length;
    return len === 0 ? 0 : Math.min(this.activeIndex(), len - 1);
  });

  readonly displayImageUrl = computed(() => this.galleryImages()[0] || PLACEHOLDER_IMAGE);

  readonly imageBadge = computed(() => {
    const prod = this.product();
    if (
      prod.imageType === 'placeholder' ||
      (this.galleryImages().length === 1 && this.displayImageUrl() === PLACEHOLDER_IMAGE)
    ) {
      return 'Image unavailable';
    }
    if (
      prod.imageType === 'category-illustration' ||
      this.displayImageUrl().startsWith('/assets/gifts/')
    ) {
      return 'Category illustration';
    }
    return null;
  });

  onOpen(): void {
    this.emitFeedback('opened');
  }

  onSave(): void {
    this.saveRequested.emit(this.product());
    this.emitFeedback('saved');
  }

  onDismiss(): void {
    this.dismissed.set(true);
    this.emitFeedback('dismissed');
  }

  private emitFeedback(action: ProductFeedbackAction): void {
    this.feedbackRequested.emit({
      action,
      product: this.product(),
      searchId: this.searchId(),
      rank: this.rank(),
    });
  }

  onMouseEnter(): void {
    this.isHovered.set(true);
    this.startAutoCycle();
  }

  onMouseLeave(): void {
    this.isHovered.set(false);
    this.stopAutoCycle();
  }

  prevSlide(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const total = this.galleryImages().length;
    if (total <= 1) return;
    const prev = (this.safeIndex() - 1 + total) % total;
    this.goToSlide(prev);
  }

  nextSlide(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const total = this.galleryImages().length;
    if (total <= 1) return;
    const next = (this.safeIndex() + 1) % total;
    this.goToSlide(next);
  }

  goToSlide(index: number, event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const total = this.galleryImages().length;
    if (total === 0) return;
    const clamped = Math.max(0, Math.min(index, total - 1));
    this.activeIndex.set(clamped);
    this.scrollTrackTo(clamped, true);
    this.restartAutoCycleIfHovered();
  }

  onCarouselScroll(): void {
    if (Date.now() < this.programmaticScrollUntil) return;
    const el = this.carouselTrack()?.nativeElement;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    const total = this.galleryImages().length;
    const clamped = Math.max(0, Math.min(idx, Math.max(0, total - 1)));
    if (clamped !== this.activeIndex()) {
      this.activeIndex.set(clamped);
      this.restartAutoCycleIfHovered();
    }
  }

  onImageError(failedUrl: string): void {
    if (!failedUrl || failedUrl === PLACEHOLDER_IMAGE) return;
    this.failedImageUrls.update((prev) => {
      const next = new Set(prev);
      next.add(failedUrl);
      return next;
    });
  }

  private startAutoCycle(): void {
    this.stopAutoCycle();
    if (this.galleryImages().length <= 1) return;
    const intervalMs = Math.max(400, this.hoverIntervalMs());
    this.hoverTimer = setInterval(() => {
      const total = this.galleryImages().length;
      if (total <= 1) {
        this.stopAutoCycle();
        return;
      }
      const next = (this.safeIndex() + 1) % total;
      this.activeIndex.set(next);
      this.scrollTrackTo(next, true);
    }, intervalMs);
  }

  private restartAutoCycleIfHovered(): void {
    if (this.isHovered()) {
      this.startAutoCycle();
    }
  }

  private stopAutoCycle(): void {
    if (this.hoverTimer !== null) {
      clearInterval(this.hoverTimer);
      this.hoverTimer = null;
    }
  }

  private scrollTrackTo(index: number, smooth: boolean): void {
    const el = this.carouselTrack()?.nativeElement;
    if (!el) return;
    const targetLeft = index * (el.clientWidth || 0);
    if (smooth) {
      this.programmaticScrollUntil = Date.now() + 450;
    }
    if (typeof el.scrollTo === 'function') {
      el.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
    } else {
      el.scrollLeft = targetLeft;
    }
  }
}