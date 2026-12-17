import { Component, computed, input } from '@angular/core';
import { GiftCardDesignInput, GiftCardContent, resolveGiftCardDesign } from './gift-card-design';

/** Anything with card content and design settings, e.g. a saved DigitalGiftCard. */
export type GiftCardFaceInput = GiftCardContent & GiftCardDesignInput;

@Component({
    selector: 'app-gift-card-face',
    standalone: true,
    styles: [
        `
      .card-heading {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }

      .serif-card {
        font-family: 'Fraunces', Georgia, serif;
      }
    `,
    ],
    template: `
    @let d = design();
    <div
      [class]="'relative overflow-hidden transition-all duration-300 ' + d.bgClass + ' ' + outerPadding()"
      [style.color]="d.text"
    >
      @if (d.template === 'corners') {
        <span class="absolute left-5 top-5 h-12 w-12 border-l-2 border-t-2 sm:left-7 sm:top-7" [style.border-color]="d.accent"></span>
        <span class="absolute right-5 top-5 h-12 w-12 border-r-2 border-t-2 sm:right-7 sm:top-7" [style.border-color]="d.accent"></span>
        <span class="absolute bottom-5 left-5 h-12 w-12 border-b-2 border-l-2 sm:bottom-7 sm:left-7" [style.border-color]="d.accent"></span>
        <span class="absolute bottom-5 right-5 h-12 w-12 border-b-2 border-r-2 sm:bottom-7 sm:right-7" [style.border-color]="d.accent"></span>
      }

      @if (d.template === 'classic') {
        <span class="pointer-events-none absolute inset-3 border sm:inset-4" [style.border-color]="d.border"></span>
      }

      <div [class]="contentClass()">
        @if (d.template === 'minimal') {
          <span class="block h-[3px] w-12" [style.background-color]="d.accent"></span>
        }

        <p
          [class]="'text-xs font-medium tracking-[0.22em] uppercase opacity-80 ' + (d.template === 'centered' ? 'text-center' : '')"
        >
          {{ card().occasion || 'Celebration' }} Greeting
        </p>

        <h2
          [class]="
            'card-heading serif-card font-normal leading-tight break-words ' +
            (d.template === 'minimal' ? 'mt-6 text-3xl sm:text-5xl' : 'mt-5 text-3xl sm:text-5xl') +
            (d.template === 'centered' ? ' text-center' : '')
          "
        >
          Dear {{ card().recipientName || 'Friend' }},
        </h2>

        <p
          [class]="
            'mt-6 text-base leading-relaxed whitespace-pre-line break-words opacity-95 sm:text-lg ' +
            (d.template === 'centered' ? 'text-center' : '')
          "
        >
          {{ card().message || 'Your personal message will appear right here.' }}
        </p>

        @if (d.template === 'centered') {
          <span class="mx-auto mt-8 block h-[3px] w-16" [style.background-color]="d.accent"></span>
          <p class="card-heading serif-card mt-5 text-center text-xl font-normal sm:text-2xl">
            Warmly, {{ card().senderName || 'You' }}
          </p>
        } @else {
          <div
            class="mt-8 flex flex-wrap items-baseline justify-between gap-3 border-t pt-5"
            [style.border-color]="d.border"
          >
            <p class="card-heading serif-card text-xl font-normal sm:text-2xl">
              Warmly, {{ card().senderName || 'You' }}
            </p>
          </div>
        }

        <p
          [class]="'mt-4 text-[11px] leading-relaxed opacity-70 sm:text-xs ' + (d.template === 'centered' ? 'text-center' : '')"
        >
          {{ card().disclaimer || 'Personal digital greeting card by The Gift Lab (non-monetary; not a merchant voucher).' }}
        </p>
      </div>

      <!-- Small corner watermark: a quiet brand mark, not the headline -->
      <span
        [class]="
          'pointer-events-none absolute text-[9px] font-semibold tracking-[0.28em] uppercase opacity-50 sm:text-[10px] ' +
          watermarkPosition()
        "
        aria-hidden="true"
      >
        The Gift Lab
      </span>
    </div>
  `,
})
export class GiftCardFaceComponent {
    readonly card = input.required<GiftCardFaceInput>();

    readonly design = computed(() => resolveGiftCardDesign(this.card()));

    /** Corner ornaments take the bottom-right corner, so the watermark steps inward there. */
    readonly watermarkPosition = computed(() =>
        this.design().template === 'corners'
            ? 'bottom-9 right-12 sm:bottom-12 sm:right-16'
            : 'bottom-3 right-4 sm:bottom-4 sm:right-6'
    );

    readonly outerPadding = computed(() => (this.design().template === 'minimal' ? 'p-6 sm:p-10' : 'p-6 sm:p-9'));

    readonly contentClass = computed(() => {
        const base = 'relative break-words';
        switch (this.design().template) {
            case 'classic':
                return `${base} px-5 py-8 sm:px-9 sm:py-12 pb-10`;
            case 'corners':
                return `${base} px-8 py-10 sm:px-14 sm:py-14 pb-12`;
            case 'centered':
                return `${base} text-center px-4 py-8 sm:px-10 sm:py-12 pb-10`;
            case 'minimal':
            default:
                return `${base} px-2 py-4 sm:px-4 pb-10`;
        }
    });
}