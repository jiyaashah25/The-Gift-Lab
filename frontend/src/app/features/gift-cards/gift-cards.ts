import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  DigitalGiftCard,
  GiftCardTemplate,
  GiftCardTheme,
  GiftCardTone,
} from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { GiftCardFaceComponent, GiftCardFaceInput } from './gift-card-face';
import {
  GIFT_CARD_TEMPLATE_OPTIONS,
  GIFT_CARD_THEMES,
  GIFT_CARD_TONE_OPTIONS,
  GiftCardThemeOption,
  GiftCardToneOption,
  downloadGiftCardPng,
} from './gift-card-design';

const THEME_CLASS_MAP = new Map<GiftCardTheme, string>(
  GIFT_CARD_THEMES.map((option) => [option.value, option.cardClass])
);

@Component({
  selector: 'app-gift-cards',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, GiftCardFaceComponent],
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      .card-heading {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }
    `,
  ],
  template: `
    <div class="overflow-x-hidden bg-[#F8F3EC] text-[#35251F]">
      <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        @if (isPublicView()) {
          <div class="mx-auto max-w-2xl">
            @if (loadingCard()) {
              <div
                class="border border-[#B99B83]/45 bg-[#E9DCCE]/60 p-5 sm:p-8"
                aria-label="Loading gift card"
              >
                <div class="h-72 animate-pulse border border-[#B99B83]/35 bg-[#FFFFFF] p-8">
                  <div class="h-3.5 w-32 bg-[#E9DCCE]"></div>
                  <div class="mt-5 h-8 w-56 bg-[#E9DCCE]"></div>
                  <div class="mt-6 h-20 w-full bg-[#E9DCCE]/70"></div>
                </div>
              </div>
            } @else if (cardError()) {
              <div class="border border-[#795747] bg-[#FFFFFF] p-8 text-center sm:p-12">
                <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
                  The Gift Lab · Keepsake Card
                </p>
                <h1 class="card-heading mt-3 font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
                  Gift Card Unavailable
                </h1>
                <p class="mt-2.5 text-sm text-[#795747]">{{ cardError() }}</p>
                <a
                  routerLink="/"
                  class="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-6 py-2.5 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
                >
                  Go to The Gift Lab
                </a>
              </div>
            } @else if (viewedCard(); as card) {
              <!-- Shared Public Greeting Card View -->
              <div class="border border-[#B99B83]/50 bg-[#E9DCCE]/75 p-4 sm:p-7">
                <app-gift-card-face [card]="card" />
              </div>

              <div class="mt-5 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  (click)="downloadCard(card)"
                  [disabled]="downloading()"
                  class="inline-flex min-h-[44px] items-center justify-center rounded-[2px] bg-[#35251F] px-6 py-2.5 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-60"
                >
                  {{ downloading() ? 'Preparing image...' : 'Download as PNG' }}
                </button>
                <a
                  [routerLink]="auth.isAuthenticated() ? '/gift-cards' : '/'"
                  class="inline-flex min-h-[40px] items-center border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
                >
                  {{
                    auth.isAuthenticated()
                      ? '← Back to Gift Card Studio'
                      : 'Create your own personalized gift & card →'
                  }}
                </a>
              </div>
            }
          </div>
        } @else {
          <!-- Studio Editorial Header -->
          <header class="flex flex-col justify-between gap-5 border-b border-[#B99B83]/45 pb-7 md:flex-row md:items-end">
            <div class="min-w-0">
              <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
                The Gift Lab · Digital Card Studio
              </p>
              <h1 class="card-heading mt-2.5 font-['Fraunces'] text-3xl leading-[1.1] font-normal text-[#35251F] sm:text-4xl lg:text-5xl">
                Create a Gift Card
              </h1>
              <p class="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                A little something special, made just for someone special.
              </p>
            </div>

            <div class="flex shrink-0 flex-wrap items-center gap-4">
              <span class="border border-[#B99B83]/50 bg-[#E9DCCE]/65 px-3 py-1.5 text-xs font-medium text-[#35251F]">
                Personal non-monetary card
              </span>
              <a
                routerLink="/dashboard"
                class="inline-flex min-h-[40px] items-center border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
              >
                Dashboard →
              </a>
            </div>
          </header>

          <!-- Main Two-Column Studio -->
          <div class="mt-8 grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
            <!-- Left: Customisation Controls -->
            <form
              [formGroup]="form"
              (ngSubmit)="onCreateCard()"
              class="min-w-0 space-y-5 border border-[#B99B83]/50 bg-[#FFFFFF] p-5 sm:p-8 lg:col-span-5"
            >
              <div class="border-b border-[#E9DCCE] pb-4">
                <p class="text-xs font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Card Details
                </p>
                <h2 class="card-heading mt-1 font-['Fraunces'] text-xl font-normal text-[#35251F]">
                  Personalize Your Greeting
                </h2>
              </div>

              @if (submitError()) {
                <div
                  role="alert"
                  class="rounded-[2px] border border-[#795747] bg-[#F8F3EC] p-3.5 text-xs font-medium text-[#35251F]"
                >
                  {{ submitError() }}
                </div>
              }

              @if (latestCreatedCard(); as created) {
                <div class="rounded-[2px] border border-[#35251F] bg-[#E9DCCE]/65 p-4 text-xs text-[#35251F]">
                  <p class="font-medium">
                    Card created for {{ created.recipientName }}!
                  </p>
                  <p class="mt-1 text-[#795747]">
                    Shareable link copied. You can open or re-copy it anytime below.
                  </p>
                  <div class="mt-3 flex flex-wrap gap-2">
                    <a
                      [routerLink]="['/gift-cards', created.id]"
                      class="inline-flex min-h-[36px] items-center rounded-[2px] bg-[#35251F] px-3.5 py-1.5 font-medium text-[#FFFFFF] hover:bg-[#795747]"
                    >
                      Open Card ↗
                    </a>
                    <button
                      type="button"
                      (click)="copyShareLink(created.id)"
                      class="min-h-[36px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-3.5 py-1.5 font-medium text-[#35251F] hover:border-[#35251F]"
                    >
                      Copy Link
                    </button>
                  </div>
                </div>
              }

              <div>
                <label
                  for="card-recipient"
                  class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                >
                  Recipient Name *
                </label>
                <input
                  id="card-recipient"
                  type="text"
                  formControlName="recipientName"
                  placeholder="e.g. Kabir"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#795747] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
                @if (form.controls.recipientName.touched && form.controls.recipientName.invalid) {
                  <p class="mt-1 text-xs text-[#795747]">Please enter a recipient name.</p>
                }
              </div>

              <div>
                <label
                  for="card-sender"
                  class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                >
                  Your Name *
                </label>
                <input
                  id="card-sender"
                  type="text"
                  formControlName="senderName"
                  placeholder="e.g. Jiya"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#795747] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
                @if (form.controls.senderName.touched && form.controls.senderName.invalid) {
                  <p class="mt-1 text-xs text-[#795747]">Please enter your name.</p>
                }
              </div>

              <div>
                <label
                  for="card-occasion"
                  class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                >
                  Occasion *
                </label>
                <input
                  id="card-occasion"
                  type="text"
                  formControlName="occasion"
                  placeholder="Birthday"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#795747] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
                @if (form.controls.occasion.touched && form.controls.occasion.invalid) {
                  <p class="mt-1 text-xs text-[#795747]">Please enter an occasion.</p>
                }
              </div>

              <!-- Template -->
              <div>
                <span class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Template
                </span>
                <div class="mt-2 grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
                  @for (t of templates; track t.value) {
                    <button
                      type="button"
                      (click)="form.controls.template.setValue(t.value)"
                      [attr.aria-pressed]="formValues().template === t.value"
                      class="min-h-[44px] rounded-[2px] border px-3 py-2 text-left transition"
                      [class]="
                        formValues().template === t.value
                          ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                          : 'border-[#B99B83]/60 bg-[#F8F3EC]/70 text-[#35251F] hover:border-[#35251F]'
                      "
                    >
                      <span class="block text-xs font-medium">{{ t.label }}</span>
                      <span class="mt-0.5 block text-[11px] opacity-75">{{ t.description }}</span>
                    </button>
                  }
                </div>
              </div>

              <!-- Background -->
              <div>
                <span class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Background
                </span>
                <div class="mt-2 grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
                  @for (t of themes; track t.value) {
                    <button
                      type="button"
                      (click)="form.controls.theme.setValue(t.value)"
                      [attr.aria-pressed]="formValues().theme === t.value"
                      class="flex min-h-[44px] items-center gap-2.5 rounded-[2px] border px-3 py-2 text-left text-xs font-medium transition"
                      [class]="
                        formValues().theme === t.value
                          ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                          : 'border-[#B99B83]/60 bg-[#F8F3EC]/70 text-[#35251F] hover:border-[#35251F]'
                      "
                    >
                      <span
                        [class]="'h-3.5 w-3.5 shrink-0 rounded-full border border-white/40 ' + t.swatchClass"
                        aria-hidden="true"
                      ></span>
                      <span class="truncate">{{ t.label }}</span>
                    </button>
                  }
                </div>
              </div>

              <!-- Colour tones -->
              <div>
                <span class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Border Colour
                </span>
                <div class="mt-2 flex flex-wrap gap-2">
                  @for (t of tones; track t.value) {
                    <button
                      type="button"
                      (click)="form.controls.borderTone.setValue(t.value)"
                      [attr.aria-pressed]="formValues().borderTone === t.value"
                      [attr.aria-label]="'Border colour: ' + t.label"
                      [title]="t.label"
                      class="flex h-9 min-w-9 items-center justify-center rounded-full border px-1 text-[10px] font-medium transition"
                      [class]="formValues().borderTone === t.value ? 'ring-2 ring-[#35251F] ring-offset-2' : ''"
                      [style.background-color]="t.hex ?? '#FFFFFF'"
                      [style.color]="t.hex ? '#35251F' : '#35251F'"
                      [style.border-color]="t.hex ?? '#B99B83'"
                    >
                      @if (!t.hex) {
                        Auto
                      }
                    </button>
                  }
                </div>
              </div>

              <div>
                <span class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Corner &amp; Accent Colour
                </span>
                <div class="mt-2 flex flex-wrap gap-2">
                  @for (t of tones; track t.value) {
                    <button
                      type="button"
                      (click)="form.controls.accentTone.setValue(t.value)"
                      [attr.aria-pressed]="formValues().accentTone === t.value"
                      [attr.aria-label]="'Accent colour: ' + t.label"
                      [title]="t.label"
                      class="flex h-9 min-w-9 items-center justify-center rounded-full border px-1 text-[10px] font-medium transition"
                      [class]="formValues().accentTone === t.value ? 'ring-2 ring-[#35251F] ring-offset-2' : ''"
                      [style.background-color]="t.hex ?? '#FFFFFF'"
                      [style.color]="'#35251F'"
                      [style.border-color]="t.hex ?? '#B99B83'"
                    >
                      @if (!t.hex) {
                        Auto
                      }
                    </button>
                  }
                </div>
              </div>

              <div>
                <span class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Text Colour
                </span>
                <div class="mt-2 flex flex-wrap gap-2">
                  @for (t of tones; track t.value) {
                    <button
                      type="button"
                      (click)="form.controls.textTone.setValue(t.value)"
                      [attr.aria-pressed]="formValues().textTone === t.value"
                      [attr.aria-label]="'Text colour: ' + t.label"
                      [title]="t.label"
                      class="flex h-9 min-w-9 items-center justify-center rounded-full border px-1 text-[10px] font-medium transition"
                      [class]="formValues().textTone === t.value ? 'ring-2 ring-[#35251F] ring-offset-2' : ''"
                      [style.background-color]="t.hex ?? '#FFFFFF'"
                      [style.color]="'#35251F'"
                      [style.border-color]="t.hex ?? '#B99B83'"
                    >
                      @if (!t.hex) {
                        Auto
                      }
                    </button>
                  }
                </div>
              </div>

              <div>
                <div class="flex items-baseline justify-between gap-2">
                  <label
                    for="card-message"
                    class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                  >
                    Personal Message *
                  </label>
                  <span class="text-xs text-[#795747]">
                    {{ (formValues().message || '').length }}/500
                  </span>
                </div>
                <textarea
                  id="card-message"
                  rows="4"
                  maxlength="500"
                  formControlName="message"
                  placeholder="Wishing you a year filled with curiosity, music, and good health!"
                  class="mt-1.5 w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#795747] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                ></textarea>
                @if (form.controls.message.touched && form.controls.message.invalid) {
                  <p class="mt-1 text-xs text-[#795747]">
                    Message must be between 5 and 500 characters.
                  </p>
                }
              </div>

              <button
                type="submit"
                [disabled]="saving()"
                class="inline-flex min-h-[46px] w-full items-center justify-center rounded-[2px] bg-[#35251F] px-6 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98] disabled:opacity-60"
              >
                {{ saving() ? 'Generating Card...' : 'Create & Get Shareable Link' }}
              </button>
              <p class="text-center text-xs text-[#795747]">
                Generates a private link you can share alongside your gift.
              </p>
            </form>

            <!-- Right: Live Gift Card Preview & Saved Cards -->
            <div class="min-w-0 lg:col-span-7">
              <div class="flex items-baseline justify-between gap-2">
                <p class="text-xs font-medium tracking-[0.2em] text-[#795747] uppercase">
                  Live Card Preview
                </p>
                <span class="text-xs text-[#795747]">Updates as you type</span>
              </div>

              <div class="mt-3 border border-[#B99B83]/50 bg-[#E9DCCE]/75 p-4 sm:p-7">
                <app-gift-card-face [card]="previewCard()" />
              </div>

              <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p class="text-xs text-[#795747]">Download a PNG to send by message or print.</p>
                <button
                  type="button"
                  (click)="downloadCard(previewCard())"
                  [disabled]="downloading()"
                  class="inline-flex min-h-[40px] items-center rounded-[2px] border border-[#35251F] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#35251F] transition hover:bg-[#35251F] hover:text-[#FFFFFF] disabled:opacity-60"
                >
                  {{ downloading() ? 'Preparing image...' : 'Download PNG' }}
                </button>
              </div>

              <!-- Recent Created Cards -->
              @if (loadingMyCards()) {
                <div class="mt-8 border border-[#B99B83]/45 bg-[#FFFFFF] p-6">
                  <div class="h-5 w-40 animate-pulse bg-[#E9DCCE]"></div>
                  <div class="mt-4 space-y-2.5">
                    <div class="h-14 animate-pulse bg-[#F8F3EC]"></div>
                    <div class="h-14 animate-pulse bg-[#F8F3EC]"></div>
                  </div>
                </div>
              } @else if (myCards().length > 0) {
                <div class="mt-8 border border-[#B99B83]/45 bg-[#FFFFFF] p-5 sm:p-7">
                  <div class="flex items-baseline justify-between gap-2 border-b border-[#E9DCCE] pb-3.5">
                    <div>
                      <span class="text-xs font-medium tracking-[0.18em] text-[#795747] uppercase">
                        Archive
                      </span>
                      <h3 class="card-heading mt-1 font-['Fraunces'] text-xl font-normal text-[#35251F]">
                        Your Recent Cards ({{ myCards().length }})
                      </h3>
                    </div>
                  </div>

                  <div class="mt-4 divide-y divide-[#E9DCCE]">
                    @for (card of myCards(); track card.id) {
                      <div class="flex flex-wrap items-center justify-between gap-3 py-3.5">
                        <div class="min-w-0 flex-1">
                          <p class="font-['Fraunces'] text-base text-[#35251F]">
                            To {{ card.recipientName }} · {{ card.occasion }}
                          </p>
                          <p class="mt-0.5 line-clamp-1 text-xs text-[#795747]">
                            {{ card.message }}
                          </p>
                        </div>
                        <div class="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                          <a
                            [routerLink]="['/gift-cards', card.id]"
                            class="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[2px] bg-[#35251F] px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747] sm:flex-none"
                          >
                            Open ↗
                          </a>
                          <button
                            type="button"
                            (click)="copyShareLink(card.id)"
                            class="min-h-[44px] flex-1 rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-3.5 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] sm:flex-none"
                          >
                            Copy Link
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class GiftCardsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);
  readonly downloading = signal(false);
  readonly submitError = signal('');
  readonly latestCreatedCard = signal<DigitalGiftCard | null>(null);
  readonly isPublicView = signal(false);
  readonly loadingCard = signal(false);
  readonly loadingMyCards = signal(false);
  readonly cardError = signal('');
  readonly viewedCard = signal<DigitalGiftCard | null>(null);
  readonly myCards = signal<DigitalGiftCard[]>([]);

  readonly themes: GiftCardThemeOption[] = GIFT_CARD_THEMES;
  readonly tones: GiftCardToneOption[] = GIFT_CARD_TONE_OPTIONS;
  readonly templates = GIFT_CARD_TEMPLATE_OPTIONS;

  readonly form = this.fb.nonNullable.group({
    recipientName: ['', Validators.required],
    senderName: [this.auth.user()?.displayName || '', Validators.required],
    occasion: ['Birthday', Validators.required],
    message: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(500)]],
    theme: ['terracotta-warm' as GiftCardTheme],
    template: ['classic' as GiftCardTemplate],
    borderTone: ['auto' as GiftCardTone],
    accentTone: ['auto' as GiftCardTone],
    textTone: ['auto' as GiftCardTone],
  });

  readonly formValues = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** Preview data with friendly fallbacks so the card never looks empty while typing. */
  readonly previewCard = computed<GiftCardFaceInput>(() => {
    const v = this.formValues();
    return {
      occasion: v.occasion || 'Celebration',
      recipientName: v.recipientName || 'Friend',
      senderName: v.senderName || 'You',
      message: v.message || '',
      theme: v.theme,
      template: v.template,
      borderTone: v.borderTone,
      accentTone: v.accentTone,
      textTone: v.textTone,
    };
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const cardId = params.get('id');
      if (cardId) {
        this.isPublicView.set(true);
        this.loadingCard.set(true);
        this.cardError.set('');
        this.viewedCard.set(null);

        this.api.getGiftCardById(cardId).subscribe({
          next: (card) => {
            this.viewedCard.set(card);
            this.loadingCard.set(false);
          },
          error: (err) => {
            const msg = err instanceof Error ? err.message : 'Gift card could not be found.';
            this.cardError.set(msg);
            this.loadingCard.set(false);
          },
        });
        return;
      }

      this.isPublicView.set(false);
      if (this.auth.isAuthenticated()) {
        this.loadingMyCards.set(true);
        this.api.getMyGiftCards().subscribe({
          next: (cards) => {
            this.myCards.set(cards);
            this.loadingMyCards.set(false);
          },
          error: () => {
            this.loadingMyCards.set(false);
          },
        });
      }
    });
  }

  cardThemeClasses(theme: GiftCardTheme): string {
    return (
      THEME_CLASS_MAP.get(theme) ||
      'bg-gradient-to-br from-[#795747] to-[#52392E] text-[#F8F3EC]'
    );
  }

  async downloadCard(card: GiftCardFaceInput | null): Promise<void> {
    if (!card || this.downloading()) return;
    this.downloading.set(true);
    try {
      await downloadGiftCardPng(card);
      this.toast.success('Card image downloaded!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not download the card.';
      this.toast.error(msg);
    } finally {
      this.downloading.set(false);
    }
  }

  async onCreateCard(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.submitError.set('');
    this.latestCreatedCard.set(null);

    try {
      const created = await firstValueFrom(this.api.createGiftCard(this.form.getRawValue()));
      this.myCards.update((list) => [created, ...list]);
      this.latestCreatedCard.set(created);
      await this.copyShareLink(created.id);
      this.form.patchValue({ message: '' });
      this.form.controls.message.markAsUntouched();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create gift card.';
      this.submitError.set(msg);
      this.toast.error(msg);
    } finally {
      this.saving.set(false);
    }
  }

  async copyShareLink(cardId: string): Promise<void> {
    const link = `${window.location.origin}/gift-cards/${cardId}`;
    try {
      await navigator.clipboard.writeText(link);
      this.toast.success('Gift card link copied to clipboard!');
    } catch {
      this.toast.info(`Share link: ${link}`);
    }
  }
}