import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AgeGroup, GiftPreferences } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { GiftStateService } from '../../core/services/gift-state.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-gift-quiz',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div class="rounded-3xl border border-[#e8e2da] bg-white p-6 shadow-sm sm:p-10">
        <!-- Progress Header -->
        <div class="flex items-center justify-between text-xs font-semibold text-[#786f67]">
          <span>STEP {{ currentStep() }} OF 4</span>
          <span>{{ progressPercent() }}% COMPLETE</span>
        </div>
        <div class="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#f0eae1]">
          <div
            class="h-full rounded-full bg-[#df5b33] transition-all duration-300"
            [style.width.%]="progressPercent()"
          ></div>
        </div>

        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="mt-8">
          <!-- Step 1: Recipient & Age -->
          @if (currentStep() === 1) {
            <div>
              <h1 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
                Who are we shopping for?
              </h1>
              <p class="mt-1.5 text-sm text-[#453f3a]">
                Tell us their age group and your relationship so our matches feel personal.
              </p>

              <div class="mt-6 space-y-5">
                <div class="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label for="recipientName" class="block text-xs font-semibold text-[#453f3a]">
                      Recipient Name (Optional)
                    </label>
                    <input
                      id="recipientName"
                      type="text"
                      formControlName="recipientName"
                      placeholder="e.g. Riya"
                      class="mt-1.5 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm outline-none focus:border-[#df5b33] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label for="exactAge" class="block text-xs font-semibold text-[#453f3a]">
                      Exact Age (Optional)
                    </label>
                    <input
                      id="exactAge"
                      type="number"
                      min="1"
                      max="120"
                      formControlName="age"
                      placeholder="e.g. 24"
                      class="mt-1.5 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm outline-none focus:border-[#df5b33] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <span class="block text-xs font-semibold text-[#453f3a]">Age Group *</span>
                  <div class="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    @for (group of ageGroups; track group.value) {
                      <button
                        type="button"
                        (click)="form.controls.ageGroup.setValue(group.value)"
                        class="rounded-xl border px-3 py-2.5 text-left text-xs transition"
                        [class]="
                          form.controls.ageGroup.value === group.value
                            ? 'border-[#df5b33] bg-[#fdf5f2] font-semibold text-[#a53517]'
                            : 'border-[#e8e2da] bg-[#faf8f5] text-[#453f3a] hover:bg-[#f2ece4]'
                        "
                      >
                        <span class="block font-semibold">{{ group.label }}</span>
                        <span class="text-[10px] opacity-75">{{ group.range }}</span>
                      </button>
                    }
                  </div>
                </div>

                <div>
                  <span class="block text-xs font-semibold text-[#453f3a]">Relationship *</span>
                  <div class="mt-2 flex flex-wrap gap-2">
                    @for (rel of relationships; track rel) {
                      <button
                        type="button"
                        (click)="form.controls.relationship.setValue(rel)"
                        class="rounded-full border px-4 py-2 text-xs font-medium transition"
                        [class]="
                          form.controls.relationship.value === rel
                            ? 'border-[#df5b33] bg-[#df5b33] text-white'
                            : 'border-[#e8e2da] bg-[#faf8f5] text-[#453f3a] hover:bg-[#f2ece4]'
                        "
                      >
                        {{ rel }}
                      </button>
                    }
                  </div>
                </div>
              </div>
            </div>
          }

          <!-- Step 2: Interests -->
          @if (currentStep() === 2) {
            <div>
              <h1 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
                What do they love doing?
              </h1>
              <p class="mt-1.5 text-sm text-[#453f3a]">
                Pick 1 to 6 interests &amp; hobbies (Interests carry 40% of the compatibility score).
              </p>

              <div class="mt-6 flex flex-wrap gap-2.5">
                @for (interest of interestOptions; track interest) {
                  <button
                    type="button"
                    (click)="toggleSelection('interests', interest, 6)"
                    class="rounded-xl border px-4 py-2.5 text-sm font-medium transition"
                    [class]="
                      selectedInterests().includes(interest)
                        ? 'border-[#df5b33] bg-[#fdf5f2] font-semibold text-[#a53517] shadow-2xs'
                        : 'border-[#e8e2da] bg-[#faf8f5] text-[#453f3a] hover:bg-[#f2ece4]'
                    "
                  >
                    {{ interest }}
                  </button>
                }
              </div>

              @if (stepError()) {
                <p class="mt-4 text-xs font-medium text-[#a53517]">{{ stepError() }}</p>
              }
            </div>
          }

          <!-- Step 3: Personality & Occasion -->
          @if (currentStep() === 3) {
            <div>
              <h1 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
                Personality &amp; Occasion
              </h1>
              <p class="mt-1.5 text-sm text-[#453f3a]">
                Select up to 4 personality traits and the occasion you are celebrating.
              </p>

              <div class="mt-6 space-y-6">
                <div>
                  <span class="block text-xs font-semibold text-[#453f3a]">Personality Traits (1–4) *</span>
                  <div class="mt-2.5 flex flex-wrap gap-2.5">
                    @for (trait of personalityOptions; track trait) {
                      <button
                        type="button"
                        (click)="toggleSelection('personality', trait, 4)"
                        class="rounded-xl border px-4 py-2 text-sm font-medium transition"
                        [class]="
                          selectedPersonality().includes(trait)
                            ? 'border-[#3d6b52] bg-[#f3f7f4] font-semibold text-[#224733]'
                            : 'border-[#e8e2da] bg-[#faf8f5] text-[#453f3a] hover:bg-[#f2ece4]'
                        "
                      >
                        {{ trait }}
                      </button>
                    }
                  </div>
                </div>

                <div>
                  <span class="block text-xs font-semibold text-[#453f3a]">Occasion *</span>
                  <div class="mt-2.5 flex flex-wrap gap-2">
                    @for (occ of occasionOptions; track occ) {
                      <button
                        type="button"
                        (click)="form.controls.occasion.setValue(occ)"
                        class="rounded-full border px-4 py-2 text-xs font-medium transition"
                        [class]="
                          form.controls.occasion.value === occ
                            ? 'border-[#df5b33] bg-[#df5b33] text-white'
                            : 'border-[#e8e2da] bg-[#faf8f5] text-[#453f3a] hover:bg-[#f2ece4]'
                        "
                      >
                        {{ occ }}
                      </button>
                    }
                  </div>
                </div>
              </div>

              @if (stepError()) {
                <p class="mt-4 text-xs font-medium text-[#a53517]">{{ stepError() }}</p>
              }
            </div>
          }

          <!-- Step 4: Budget & Notes -->
          @if (currentStep() === 4) {
            <div>
              <h1 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
                Set your budget range (INR)
              </h1>
              <p class="mt-1.5 text-sm text-[#453f3a]">
                Products exceeding your maximum budget are strictly filtered out.
              </p>

              <div class="mt-5 flex flex-wrap gap-2">
                @for (preset of budgetPresets; track preset.label) {
                  <button
                    type="button"
                    (click)="applyBudgetPreset(preset.min, preset.max)"
                    class="rounded-full border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-1.5 text-xs font-medium text-[#453f3a] hover:border-[#df5b33] hover:text-[#a53517]"
                  >
                    {{ preset.label }}
                  </button>
                }
              </div>

              <div class="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label for="minBudget" class="block text-xs font-semibold text-[#453f3a]">
                    Minimum Budget (₹) *
                  </label>
                  <input
                    id="minBudget"
                    type="number"
                    min="0"
                    formControlName="minBudget"
                    class="mt-1.5 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm outline-none focus:border-[#df5b33] focus:bg-white"
                  />
                </div>
                <div>
                  <label for="maxBudget" class="block text-xs font-semibold text-[#453f3a]">
                    Maximum Budget (₹) *
                  </label>
                  <input
                    id="maxBudget"
                    type="number"
                    min="100"
                    formControlName="maxBudget"
                    class="mt-1.5 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm outline-none focus:border-[#df5b33] focus:bg-white"
                  />
                </div>
              </div>

              <div class="mt-5">
                <label for="notes" class="block text-xs font-semibold text-[#453f3a]">
                  Extra Context for AI (Optional)
                </label>
                <textarea
                  id="notes"
                  rows="3"
                  formControlName="notes"
                  placeholder="e.g. Just moved into a new apartment, loves pastel colors, avoids loud gadgets..."
                  class="mt-1.5 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm outline-none focus:border-[#df5b33] focus:bg-white"
                ></textarea>
              </div>

              @if (stepError()) {
                <p class="mt-4 text-xs font-medium text-[#a53517]">{{ stepError() }}</p>
              }

              @if (api.slowBackendNotice()) {
                <p class="mt-4 rounded-xl bg-[#fdf5f2] p-3 text-xs font-medium text-[#a53517]">
                  Analyzing preferences and waking up backend service — thank you for waiting a few seconds...
                </p>
              }
            </div>
          }

          <!-- Navigation Buttons -->
          <div class="mt-8 flex items-center justify-between border-t border-[#f0eae1] pt-6">
            @if (currentStep() > 1) {
              <button
                type="button"
                (click)="prevStep()"
                [disabled]="submitting()"
                class="rounded-xl border border-[#dfd7cd] bg-white px-5 py-2.5 text-sm font-semibold text-[#453f3a] hover:bg-[#f5efe8]"
              >
                ← Back
              </button>
            } @else {
              <span></span>
            }

            @if (currentStep() < 4) {
              <button
                type="button"
                (click)="nextStep()"
                class="rounded-xl bg-[#df5b33] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#c84520]"
              >
                Continue →
              </button>
            } @else {
              <button
                type="submit"
                [disabled]="submitting()"
                class="rounded-xl bg-[#3d6b52] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#2f5440] disabled:opacity-60"
              >
                {{ submitting() ? 'Finding Best Matches...' : 'Find Personalized Gifts' }}
              </button>
            }
          </div>
        </form>
      </div>
    </div>
  `,
})
export class GiftQuizComponent {
  private readonly fb = inject(FormBuilder);
  readonly api = inject(ApiService);
  private readonly giftState = inject(GiftStateService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly currentStep = signal(1);
  readonly submitting = signal(false);
  readonly stepError = signal('');
  readonly progressPercent = computed(() => Math.round((this.currentStep() / 4) * 100));

  readonly ageGroups: Array<{ value: AgeGroup; label: string; range: string }> = [
    { value: 'kids', label: 'Kids', range: '3–12 yrs' },
    { value: 'teens', label: 'Teens', range: '13–19 yrs' },
    { value: 'young_adults', label: 'Young Adult', range: '20–30 yrs' },
    { value: 'adults', label: 'Adult', range: '31–59 yrs' },
    { value: 'seniors', label: 'Senior', range: '60+ yrs' },
  ];

  readonly relationships = [
    'Best Friend',
    'Partner / Spouse',
    'Sibling',
    'Parent',
    'Colleague',
    'Mentor / Teacher',
    'Other',
  ];

  readonly interestOptions = [
    'Technology',
    'Fashion',
    'Beauty',
    'Books',
    'Gaming',
    'Sports',
    'Art',
    'Music',
    'Travel',
    'Fitness',
    'Photography',
    'Home decor',
  ];

  readonly personalityOptions = [
    'Creative',
    'Practical',
    'Adventurous',
    'Minimalist',
    'Sentimental',
    'Trendy',
    'Introverted',
    'Extroverted',
  ];

  readonly occasionOptions = [
    'Birthday',
    'Anniversary',
    'Graduation',
    'Wedding',
    "Valentine's Day",
    'Friendship Day',
    'Festivals',
    'Other',
  ];

  readonly budgetPresets = [
    { label: 'Under ₹1,000', min: 200, max: 1000 },
    { label: '₹1,000 – ₹3,000', min: 1000, max: 3000 },
    { label: '₹3,000 – ₹8,000', min: 3000, max: 8000 },
    { label: '₹8,000 – ₹15,000', min: 8000, max: 15000 },
  ];

  readonly form = this.fb.group({
    recipientName: [''],
    age: [null as number | null],
    ageGroup: ['young_adults' as AgeGroup, Validators.required],
    relationship: ['Best Friend', Validators.required],
    interests: [[] as string[], Validators.required],
    personality: [[] as string[], Validators.required],
    occasion: ['Birthday', Validators.required],
    minBudget: [500, [Validators.required, Validators.min(0)]],
    maxBudget: [8000, [Validators.required, Validators.min(100)]],
    notes: [''],
  });

  selectedInterests(): string[] {
    return this.form.controls.interests.value || [];
  }

  selectedPersonality(): string[] {
    return this.form.controls.personality.value || [];
  }

  toggleSelection(field: 'interests' | 'personality', item: string, maxItems: number): void {
    this.stepError.set('');
    const current = [...(this.form.controls[field].value || [])];
    const index = current.indexOf(item);
    if (index >= 0) {
      current.splice(index, 1);
    } else if (current.length < maxItems) {
      current.push(item);
    } else {
      this.stepError.set(`You can select up to ${maxItems} items here.`);
      return;
    }
    this.form.controls[field].setValue(current);
  }

  applyBudgetPreset(min: number, max: number): void {
    this.form.patchValue({ minBudget: min, maxBudget: max });
    this.stepError.set('');
  }

  nextStep(): void {
    this.stepError.set('');
    const step = this.currentStep();

    if (step === 2 && this.selectedInterests().length === 0) {
      this.stepError.set('Please select at least one interest to continue.');
      return;
    }
    if (step === 3 && this.selectedPersonality().length === 0) {
      this.stepError.set('Please select at least one personality trait to continue.');
      return;
    }

    this.currentStep.set(Math.min(4, step + 1));
  }

  prevStep(): void {
    this.stepError.set('');
    this.currentStep.set(Math.max(1, this.currentStep() - 1));
  }

  async onSubmit(): Promise<void> {
    this.stepError.set('');
    const raw = this.form.getRawValue();
    const minB = Number(raw.minBudget ?? 0);
    const maxB = Number(raw.maxBudget ?? 0);

    if (maxB < minB || maxB <= 0) {
      this.stepError.set('Maximum budget must be positive and at least equal to minimum budget.');
      return;
    }

    const payload: GiftPreferences = {
      recipientName: raw.recipientName?.trim() || '',
      age: raw.age ? Number(raw.age) : undefined,
      ageGroup: raw.ageGroup || 'young_adults',
      interests: raw.interests || [],
      personality: raw.personality || [],
      relationship: raw.relationship || 'Friend',
      occasion: raw.occasion || 'Birthday',
      minBudget: minB,
      maxBudget: maxB,
      notes: raw.notes?.trim() || '',
    };

    this.submitting.set(true);
    try {
      const result = await firstValueFrom(this.api.recommendGifts(payload));
      this.giftState.setResult(result);
      this.toast.success(`Found ${result.recommendations.length} personalized gift matches!`);
      await this.router.navigate(['/recommendations']);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch gift recommendations.';
      this.stepError.set(msg);
      this.toast.error(msg);
    } finally {
      this.submitting.set(false);
    }
  }
}

