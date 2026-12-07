import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DigitalGiftCard, GiftCardTheme } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-gift-cards',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      @if (isPublicView()) {
        <div class="mx-auto max-w-2xl">
          @if (loadingCard()) {
            <div class="h-72 animate-pulse rounded-3xl border border-[#e8e2da] bg-white p-10">
              <div class="h-4 w-32 rounded bg-[#efe9e0]"></div>
              <div class="mt-4 h-8 w-56 rounded bg-[#f5efe8]"></div>
              <div class="mt-6 h-20 w-full rounded bg-[#f5efe8]"></div>
            </div>
          } @else if (cardError()) {
            <div class="rounded-3xl border border-[#f1b8ad] bg-[#fdf2f0] p-8 text-center text-[#8c2718]">
              <h1 class="font-['Fraunces'] text-2xl font-semibold">Gift Card Unavailable</h1>
              <p class="mt-2 text-sm">{{ cardError() }}</p>
              <a
                routerLink="/"
                class="mt-6 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#1a1816] shadow-xs"
              >
                Go to The Gift Lab
              </a>
            </div>
          } @else if (viewedCard(); as card) {
            <!-- Shared Public Greeting Card View -->
            <div [class]="cardThemeClasses(card.theme) + ' rounded-3xl p-6 shadow-lg sm:p-12'">
              <p class="text-xs font-semibold tracking-widest uppercase opacity-80">
                {{ card.occasion }} Greeting
              </p>
              <h1 class="mt-3 font-['Fraunces'] text-2xl break-words font-semibold sm:text-4xl">
                Dear {{ card.recipientName }},
              </h1>
              <p class="mt-6 text-base leading-relaxed whitespace-pre-line sm:text-lg">
                {{ card.message }}
              </p>
              <p class="mt-8 font-['Fraunces'] text-xl font-medium">
                Warmly, {{ card.senderName }}
              </p>
              <p class="mt-8 border-t border-current/20 pt-4 text-[11px] opacity-75">
                {{ card.disclaimer }}
              </p>
            </div>
            <div class="mt-6 text-center">
              <a
                [routerLink]="auth.isAuthenticated() ? '/gift-cards' : '/'"
                class="text-xs font-semibold text-[#df5b33] hover:underline"
              >
                {{ auth.isAuthenticated() ? '← Back to Gift Card Studio' : 'Create your own personalized gift & card →' }}
              </a>
            </div>
          }
        </div>
      } @else {
        <div class="max-w-2xl">
          <p class="text-xs font-semibold tracking-wider text-[#df5b33] uppercase">Personal Touch</p>
          <h1 class="mt-1 font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
            Digital Greeting Card Studio
          </h1>
          <p class="mt-1.5 text-sm text-[#453f3a]">
            Create a personalized greeting card to share alongside your gift. (Non-monetary greeting card — not a store voucher.)
          </p>
        </div>

        <div class="mt-8 grid gap-8 lg:grid-cols-12">
          <!-- Form -->
          <form
            [formGroup]="form"
            (ngSubmit)="onCreateCard()"
            class="space-y-4 rounded-3xl border border-[#e8e2da] bg-white p-5 sm:p-6 lg:col-span-5"
          >
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Recipient Name *</label>
              <input
                type="text"
                formControlName="recipientName"
                placeholder="e.g. Kabir"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Your Name *</label>
              <input
                type="text"
                formControlName="senderName"
                placeholder="e.g. Jiya"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Occasion *</label>
              <input
                type="text"
                formControlName="occasion"
                placeholder="Birthday"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Theme</label>
              <div class="mt-1.5 grid grid-cols-2 gap-2">
                @for (t of themes; track t.value) {
                  <button
                    type="button"
                    (click)="form.controls.theme.setValue(t.value)"
                    class="min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition"
                    [class]="
                      form.controls.theme.value === t.value
                        ? 'border-[#1a1816] bg-[#1a1816] text-white'
                        : 'border-[#e8e2da] bg-[#faf8f5] text-[#453f3a]'
                    "
                  >
                    {{ t.label }}
                  </button>
                }
              </div>
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Personal Message *</label>
              <textarea
                rows="4"
                formControlName="message"
                placeholder="Wishing you a year filled with curiosity, music, and good health!"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm"
              ></textarea>
            </div>

            <button
              type="submit"
              [disabled]="saving()"
              class="w-full rounded-xl bg-[#df5b33] px-5 py-3 text-sm font-semibold text-white hover:bg-[#c84520] disabled:opacity-60"
            >
              {{ saving() ? 'Saving Card...' : 'Create & Get Shareable Link' }}
            </button>
          </form>

          <!-- Live Preview -->
          <div class="lg:col-span-7">
            <p class="mb-2.5 text-xs font-semibold tracking-wider text-[#786f67] uppercase">Live Card Preview</p>
            <div [class]="cardThemeClasses(form.controls.theme.value) + ' rounded-3xl p-6 shadow-md sm:p-10'">
              <p class="text-xs font-semibold tracking-widest uppercase opacity-80">
                {{ form.controls.occasion.value || 'Celebration' }} Greeting
              </p>
              <h2 class="mt-3 font-['Fraunces'] text-2xl break-words font-semibold sm:text-3xl">
                Dear {{ form.controls.recipientName.value || 'Friend' }},
              </h2>
              <p class="mt-5 min-h-[5rem] text-base leading-relaxed whitespace-pre-line">
                {{ form.controls.message.value || 'Your personal message will appear right here.' }}
              </p>
              <p class="mt-6 font-['Fraunces'] text-lg font-medium">
                Warmly, {{ form.controls.senderName.value || 'You' }}
              </p>
              <p class="mt-6 border-t border-current/20 pt-3 text-[11px] opacity-75">
                Personal digital greeting card by The Gift Lab (non-monetary; not a merchant voucher).
              </p>
            </div>

            @if (myCards().length > 0) {
              <div class="mt-8 rounded-2xl border border-[#e8e2da] bg-white p-5">
                <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">Your Recent Cards</h3>
                <div class="mt-3 space-y-2.5">
                  @for (card of myCards(); track card.id) {
                    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#faf8f5] p-3 text-sm">
                      <div class="min-w-0 flex-1">
                        <p class="font-semibold text-[#1a1816]">To {{ card.recipientName }} ({{ card.occasion }})</p>
                        <p class="line-clamp-1 text-xs text-[#786f67]">{{ card.message }}</p>
                      </div>
                      <div class="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                        <a
                          [routerLink]="['/gift-cards', card.id]"
                          class="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-lg border border-[#dfd7cd] bg-white px-3 py-1.5 text-xs font-semibold text-[#df5b33] sm:flex-none"
                        >
                          Open ↗
                        </a>
                        <button
                          type="button"
                          (click)="copyShareLink(card.id)"
                          class="min-h-[38px] flex-1 rounded-lg border border-[#dfd7cd] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1816] sm:flex-none"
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
  `,
})
export class GiftCardsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);
  readonly isPublicView = signal(false);
  readonly loadingCard = signal(false);
  readonly cardError = signal('');
  readonly viewedCard = signal<DigitalGiftCard | null>(null);
  readonly myCards = signal<DigitalGiftCard[]>([]);

  readonly themes: Array<{ value: GiftCardTheme; label: string }> = [
    { value: 'terracotta-warm', label: 'Terracotta Warm' },
    { value: 'botanical-sage', label: 'Botanical Sage' },
    { value: 'midnight-gold', label: 'Midnight Gold' },
    { value: 'berry-blush', label: 'Berry Blush' },
  ];

  readonly form = this.fb.nonNullable.group({
    recipientName: ['', Validators.required],
    senderName: [this.auth.user()?.displayName || '', Validators.required],
    occasion: ['Birthday', Validators.required],
    message: ['', [Validators.required, Validators.minLength(5)]],
    theme: ['terracotta-warm' as GiftCardTheme],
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
        this.api.getMyGiftCards().subscribe({
          next: (cards) => this.myCards.set(cards),
          error: () => {
            // Non-blocking
          },
        });
      }
    });
  }

  cardThemeClasses(theme: GiftCardTheme): string {
    switch (theme) {
      case 'botanical-sage':
        return 'bg-[#2f5440] text-[#f3f7f4]';
      case 'midnight-gold':
        return 'bg-[#1a1816] text-[#f7e7ce]';
      case 'berry-blush':
        return 'bg-[#6b2d43] text-[#fdf2f5]';
      default:
        return 'bg-[#df5b33] text-white';
    }
  }

  async onCreateCard(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    try {
      const created = await firstValueFrom(this.api.createGiftCard(this.form.getRawValue()));
      this.myCards.update((list) => [created, ...list]);
      await this.copyShareLink(created.id);
      this.form.patchValue({ message: '' });
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Failed to create gift card.');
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
