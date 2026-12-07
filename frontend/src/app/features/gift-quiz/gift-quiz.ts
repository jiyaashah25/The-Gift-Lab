import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AgeGroup, GiftPreferences, RecipientGender } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { GiftStateService } from '../../core/services/gift-state.service';
import { ToastService } from '../../core/services/toast.service';

interface InterestGroup {
  group: string;
  items: Array<{ label: string; subcategories: string[] }>;
}

interface RelationshipGroup {
  group: string;
  options: string[];
}

interface PersonalityGroup {
  group: string;
  items: Array<{ label: string; hint: string }>;
}

@Component({
  selector: 'app-gift-quiz',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  template: `
    <div class="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div class="rounded-3xl border border-[#e8e2da] bg-white p-5 shadow-sm sm:p-10">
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
          <!-- Step 1: Recipient, Age & Relationship -->
          @if (currentStep() === 1) {
            <div>
              <h1 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
                Who are we shopping for?
              </h1>
              <p class="mt-1.5 text-sm text-[#453f3a]">
                Tell us their age group and your exact relationship so gift tone and picks match naturally.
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
                        class="min-h-[44px] rounded-xl border px-3 py-2.5 text-left text-xs transition"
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

                <!-- Compulsory Gender Selector (3 exact options) -->
                <div>
                  <span class="block text-xs font-semibold text-[#453f3a]">
                    What is the recipient's gender? *
                  </span>
                  <div class="mt-2 grid grid-cols-3 gap-2 sm:gap-2.5">
                    @for (option of genderOptions; track option) {
                      <button
                        type="button"
                        (click)="selectGender(option)"
                        class="min-h-[44px] rounded-xl border px-2 py-2.5 text-center text-xs font-medium transition sm:px-3"
                        [class]="
                          formValues().gender === option
                            ? 'border-[#df5b33] bg-[#fdf5f2] font-semibold text-[#a53517]'
                            : 'border-[#e8e2da] bg-[#faf8f5] text-[#453f3a] hover:bg-[#f2ece4]'
                        "
                      >
                        {{ option }}
                      </button>
                    }
                  </div>
                </div>

                <!-- Expanded Relationship Picker (No Scroll) -->
                <div>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-[#453f3a]">
                      Relationship *
                      <span class="ml-1 font-normal text-[#786f67]">
                        ({{ formValues().relationship }})
                      </span>
                    </span>
                    <div class="flex w-full items-center gap-1.5 sm:w-auto">
                      <input
                        type="search"
                        [ngModel]="relationshipQuery()"
                        (ngModelChange)="relationshipQuery.set($event)"
                        [ngModelOptions]="{ standalone: true }"
                        placeholder="Filter relationships..."
                        class="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#dfd7cd] bg-[#faf8f5] px-3 py-1.5 text-xs outline-none focus:border-[#df5b33] focus:bg-white sm:w-48 sm:flex-none"
                      />
                      @if (relationshipQuery()) {
                        <button
                          type="button"
                          (click)="relationshipQuery.set('')"
                          class="min-h-[40px] rounded-lg border border-[#dfd7cd] px-2.5 py-1 text-[11px] font-medium text-[#453f3a] hover:bg-[#f2ece4]"
                        >
                          Clear
                        </button>
                      }
                    </div>
                  </div>

                  <div class="mt-2.5 space-y-3.5 rounded-2xl border border-[#eee7de] bg-[#faf8f5]/60 p-3.5">
                    @if (filteredRelationshipGroups().length === 0) {
                      <p class="text-xs text-[#786f67]">
                        No relationships match "{{ relationshipQuery() }}".
                      </p>
                    } @else {
                      @for (group of filteredRelationshipGroups(); track group.group) {
                        <div>
                          <p class="text-[11px] font-semibold tracking-wider text-[#786f67] uppercase">
                            {{ group.group }}
                          </p>
                          <div class="mt-1.5 flex flex-wrap gap-1.5">
                            @for (rel of group.options; track rel) {
                              <button
                                type="button"
                                (click)="selectRelationship(rel)"
                                class="rounded-full border px-3 py-1.5 text-xs font-medium transition"
                                [class]="
                                  formValues().relationship === rel
                                    ? 'border-[#df5b33] bg-[#df5b33] text-white'
                                    : 'border-[#e8e2da] bg-white text-[#453f3a] hover:bg-[#f2ece4]'
                                "
                              >
                                {{ rel }}
                              </button>
                            }
                          </div>
                        </div>
                      }
                    }
                  </div>

                  @if (formValues().relationship === 'Other') {
                    <div class="mt-2.5">
                      <input
                        type="text"
                        [ngModel]="customRelationship()"
                        (ngModelChange)="customRelationship.set($event)"
                        [ngModelOptions]="{ standalone: true }"
                        placeholder="Specify relationship (optional, e.g. Neighbor, Client)..."
                        class="w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-xs outline-none focus:border-[#df5b33] focus:bg-white"
                      />
                    </div>
                  }
                </div>
              </div>

              @if (stepError()) {
                <p class="mt-4 text-xs font-medium text-[#a53517]">{{ stepError() }}</p>
              }
            </div>
          }

          <!-- Step 2: Unlimited Interests & Subcategories (Original Chip Format, No Scroll) -->
          @if (currentStep() === 2) {
            <div>
              <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <h1 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
                    What do they love doing?
                  </h1>
                  <p class="mt-1.5 text-sm text-[#453f3a]">
                    Select as many interests as fit (40% of compatibility score). Results stay focused strictly on these interests.
                  </p>
                </div>
                <span class="shrink-0 rounded-full bg-[#fdf5f2] px-3 py-1 text-xs font-semibold text-[#a53517]">
                  {{ selectedInterests().length }} selected
                </span>
              </div>

              <!-- Search / Filter Box + Bulk Actions -->
              <div class="mt-5 flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  [ngModel]="interestQuery()"
                  (ngModelChange)="interestQuery.set($event)"
                  [ngModelOptions]="{ standalone: true }"
                  placeholder="Search interests (e.g. coffee, anime, pets, jewellery, gaming)..."
                  class="min-h-[44px] w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm outline-none focus:border-[#df5b33] focus:bg-white sm:min-w-[12rem] sm:flex-1"
                />
                @if (interestQuery()) {
                  <button
                    type="button"
                    (click)="interestQuery.set('')"
                    class="min-h-[42px] shrink-0 rounded-xl border border-[#dfd7cd] px-3 py-2 text-xs font-semibold text-[#453f3a]"
                  >
                    Clear
                  </button>
                }
                <button
                  type="button"
                  (click)="selectAllInterests()"
                  class="min-h-[42px] shrink-0 rounded-xl border border-[#df5b33]/40 bg-[#fdf5f2] px-3 py-2 text-xs font-semibold text-[#a53517] hover:bg-[#fae8e2]"
                >
                  Select All
                </button>
                @if (selectedInterests().length > 0) {
                  <button
                    type="button"
                    (click)="clearAllInterests()"
                    class="min-h-[42px] shrink-0 rounded-xl border border-[#dfd7cd] bg-white px-3 py-2 text-xs font-semibold text-[#453f3a] hover:bg-[#f2ece4]"
                  >
                    Clear All
                  </button>
                }
              </div>

              <!-- Selected Chips Summary -->
              @if (selectedInterests().length > 0) {
                <div class="mt-3 flex flex-wrap gap-1.5">
                  @for (sel of selectedInterests(); track sel) {
                    <button
                      type="button"
                      (click)="toggleSelection('interests', sel)"
                      class="rounded-full bg-[#df5b33] px-3 py-1 text-xs font-semibold text-white"
                    >
                      {{ sel }} ✕
                    </button>
                  }
                </div>
              }

              <!-- Grouped Interest Categories (Original Chip Format, No Scroll) -->
              <div class="mt-5 space-y-5">
                @if (filteredInterestGroups().length === 0) {
                  <p class="rounded-xl bg-[#faf8f5] p-4 text-sm text-[#786f67]">
                    No interest matches "{{ interestQuery() }}". Try clearing the filter.
                  </p>
                } @else {
                  @for (group of filteredInterestGroups(); track group.group) {
                    <div>
                      <h2 class="text-xs font-semibold tracking-wider text-[#786f67] uppercase">
                        {{ group.group }}
                      </h2>
                      <div class="mt-2 flex flex-wrap gap-2">
                        @for (item of group.items; track item.label) {
                          <button
                            type="button"
                            (click)="toggleSelection('interests', item.label)"
                            class="rounded-xl border px-3.5 py-2 text-xs font-medium transition sm:text-sm"
                            [class]="
                              selectedInterests().includes(item.label)
                                ? 'border-[#df5b33] bg-[#fdf5f2] font-semibold text-[#a53517] shadow-2xs'
                                : 'border-[#e8e2da] bg-[#faf8f5] text-[#453f3a] hover:bg-[#f2ece4]'
                            "
                          >
                            {{ item.label }}
                          </button>
                        }
                      </div>
                    </div>
                  }
                }
              </div>

              <!-- Optional Subcategories for Selected Interests -->
              @if (availableSubcategories().length > 0) {
                <div class="mt-5 rounded-2xl border border-[#eee7de] bg-[#faf8f5] p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="text-xs font-semibold text-[#3d6b52]">
                      Optional focus tags (refine keywords further)
                    </p>
                    <div class="flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="selectAllSubInterests()"
                        class="rounded-lg border border-[#3d6b52]/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#224733] hover:bg-[#f3f7f4]"
                      >
                        Select All
                      </button>
                      @if (selectedSubInterests().length > 0) {
                        <button
                          type="button"
                          (click)="clearAllSubInterests()"
                          class="rounded-lg border border-[#dfd7cd] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#453f3a] hover:bg-[#f2ece4]"
                        >
                          Clear All
                        </button>
                      }
                    </div>
                  </div>
                  <div class="mt-2 flex flex-wrap gap-2">
                    @for (sub of availableSubcategories(); track sub) {
                      <button
                        type="button"
                        (click)="toggleSubInterest(sub)"
                        class="rounded-full border px-3 py-1 text-xs font-medium transition"
                        [class]="
                          selectedSubInterests().includes(sub)
                            ? 'border-[#3d6b52] bg-[#3d6b52] text-white'
                            : 'border-[#dfd7cd] bg-white text-[#453f3a] hover:bg-[#f3f7f4]'
                        "
                      >
                        + {{ sub }}
                      </button>
                    }
                  </div>
                </div>
              }

              @if (stepError()) {
                <p class="mt-4 text-xs font-medium text-[#a53517]">{{ stepError() }}</p>
              }
            </div>
          }

          <!-- Step 3: Expanded Personality & Occasion (Original 2-Col Format, No Scroll) -->
          @if (currentStep() === 3) {
            <div>
              <div class="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h1 class="font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
                    Personality &amp; Occasion
                  </h1>
                  <p class="mt-1.5 text-sm text-[#453f3a]">
                    Pick all personality traits that describe them and the occasion you are celebrating.
                  </p>
                </div>
                <span class="rounded-full bg-[#f3f7f4] px-3 py-1 text-xs font-semibold text-[#224733]">
                  {{ selectedPersonality().length }} selected
                </span>
              </div>

              <div class="mt-5 space-y-6">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="w-full text-xs font-semibold text-[#453f3a] sm:mr-auto sm:w-auto">Personality Traits *</span>
                    <input
                      type="search"
                      [ngModel]="personalityQuery()"
                      (ngModelChange)="personalityQuery.set($event)"
                      [ngModelOptions]="{ standalone: true }"
                      placeholder="Filter traits (e.g. romantic, bookworm, calm)..."
                      class="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#dfd7cd] bg-[#faf8f5] px-3 py-1.5 text-xs outline-none focus:border-[#3d6b52] focus:bg-white sm:w-56 sm:flex-none"
                    />
                    @if (personalityQuery()) {
                      <button
                        type="button"
                        (click)="personalityQuery.set('')"
                        class="min-h-[40px] rounded-lg border border-[#dfd7cd] px-2.5 py-1 text-[11px] font-medium text-[#453f3a] hover:bg-[#f2ece4]"
                      >
                        Clear
                      </button>
                    }
                    <button
                      type="button"
                      (click)="selectAllPersonalities()"
                      class="min-h-[40px] rounded-lg border border-[#3d6b52]/40 bg-[#f3f7f4] px-3 py-1 text-xs font-semibold text-[#224733] hover:bg-[#e5efe8]"
                    >
                      Select All
                    </button>
                    @if (selectedPersonality().length > 0) {
                      <button
                        type="button"
                        (click)="clearAllPersonalities()"
                        class="min-h-[40px] rounded-lg border border-[#dfd7cd] bg-white px-3 py-1 text-xs font-semibold text-[#453f3a] hover:bg-[#f2ece4]"
                      >
                        Clear All
                      </button>
                    }
                  </div>

                  @if (selectedPersonality().length > 0) {
                    <div class="mt-2.5 flex flex-wrap gap-1.5">
                      @for (trait of selectedPersonality(); track trait) {
                        <button
                          type="button"
                          (click)="toggleSelection('personality', trait)"
                          class="rounded-full bg-[#3d6b52] px-3 py-1 text-xs font-semibold text-white"
                        >
                          {{ trait }} ✕
                        </button>
                      }
                    </div>
                  }

                  <div class="mt-3 space-y-4 rounded-2xl border border-[#eee7de] bg-[#faf8f5]/60 p-3.5">
                    @if (filteredPersonalityGroups().length === 0) {
                      <p class="text-xs text-[#786f67]">
                        No traits match "{{ personalityQuery() }}".
                      </p>
                    } @else {
                      @for (group of filteredPersonalityGroups(); track group.group) {
                        <div>
                          <p class="text-[11px] font-semibold tracking-wider text-[#786f67] uppercase">
                            {{ group.group }}
                          </p>
                          <div class="mt-2 grid gap-2 sm:grid-cols-2">
                            @for (trait of group.items; track trait.label) {
                              <button
                                type="button"
                                (click)="toggleSelection('personality', trait.label)"
                                class="rounded-xl border px-3 py-2 text-left transition"
                                [class]="
                                  selectedPersonality().includes(trait.label)
                                    ? 'border-[#3d6b52] bg-[#f3f7f4] text-[#224733]'
                                    : 'border-[#e8e2da] bg-white text-[#453f3a] hover:bg-[#f2ece4]'
                                "
                              >
                                <span class="block text-xs font-semibold">{{ trait.label }}</span>
                                <span class="block text-[11px] text-[#786f67]">{{ trait.hint }}</span>
                              </button>
                            }
                          </div>
                        </div>
                      }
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

              <label class="mt-4 flex items-start gap-2.5 rounded-xl border border-[#eee7de] bg-[#faf8f5] p-3 text-xs text-[#453f3a]">
                <input
                  type="checkbox"
                  formControlName="allowBroaderSuggestions"
                  class="mt-0.5 h-4 w-4 accent-[#3d6b52]"
                />
                <span>
                  <strong class="text-[#1a1816]">Allow broader complementary suggestions</strong>
                  (Leave unchecked to strictly show gifts matching your selected interests only.)
                </span>
              </label>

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
          <div class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0eae1] pt-6">
            @if (currentStep() > 1) {
              <button
                type="button"
                (click)="prevStep()"
                [disabled]="submitting()"
                class="min-h-[44px] rounded-xl border border-[#dfd7cd] bg-white px-5 py-2.5 text-sm font-semibold text-[#453f3a] hover:bg-[#f5efe8]"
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
                class="min-h-[44px] rounded-xl bg-[#df5b33] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#c84520]"
              >
                Continue →
              </button>
            } @else {
              <button
                type="submit"
                [disabled]="submitting()"
                class="min-h-[44px] w-full rounded-xl bg-[#3d6b52] px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#2f5440] disabled:opacity-60 sm:w-auto"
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
  readonly interestQuery = signal('');
  readonly relationshipQuery = signal('');
  readonly personalityQuery = signal('');
  readonly customRelationship = signal('');
  readonly progressPercent = computed(() => Math.round((this.currentStep() / 4) * 100));

  readonly ageGroups: Array<{ value: AgeGroup; label: string; range: string }> = [
    { value: 'kids', label: 'Kids', range: '3–12 yrs' },
    { value: 'teens', label: 'Teens', range: '13–19 yrs' },
    { value: 'young_adults', label: 'Young Adult', range: '20–30 yrs' },
    { value: 'adults', label: 'Adult', range: '31–59 yrs' },
    { value: 'seniors', label: 'Senior', range: '60+ yrs' },
  ];

  readonly genderOptions: RecipientGender[] = ['Male', 'Female', 'Other'];

  readonly relationshipGroups: RelationshipGroup[] = [
    {
      group: 'Immediate Family',
      options: ['Mother', 'Father', 'Sister', 'Brother', 'Daughter', 'Son'],
    },
    {
      group: 'Partner & Romance',
      options: ['Wife', 'Husband', 'Girlfriend', 'Boyfriend', 'Fiancé / Fiancée', 'Partner'],
    },
    {
      group: 'Extended Family',
      options: [
        'Grandmother',
        'Grandfather',
        'Aunt',
        'Uncle',
        'Cousin',
        'Female Cousin',
        'Male Cousin',
        'Niece',
        'Nephew',
      ],
    },
    {
      group: 'Friends',
      options: ['Best Friend', 'Close Friend', 'Friend', 'Female Friend', 'Male Friend'],
    },
    {
      group: 'Work, School & Daily Life',
      options: ['Colleague', 'Boss', 'Mentor', 'Teacher', 'Classmate', 'Roommate', 'Other'],
    },
  ];

  readonly interestGroups: InterestGroup[] = [
    {
      group: 'Tech, Gaming & Screen',
      items: [
        { label: 'Technology and Gadgets', subcategories: ['Audio & ANC', 'Smartwatches', 'Power Banks', 'Desk Gear'] },
        { label: 'Gaming', subcategories: ['Gaming Headsets', 'Mechanical Keyboards', 'Gaming Mice', 'Console Controllers'] },
        { label: 'Movies and Entertainment', subcategories: ['Streaming Devices', 'Home Projectors', 'Game Nights'] },
        { label: 'Anime and Pop Culture', subcategories: ['Manga', 'Collectibles'] },
        { label: 'Cars and Automobiles', subcategories: ['Car Gadgets', 'Road Trip Gear'] },
      ],
    },
    {
      group: 'Style, Beauty & Luxury',
      items: [
        { label: 'Fashion and Accessories', subcategories: ['Watches', 'Backpacks & Bags'] },
        { label: 'Beauty and Skincare', subcategories: ['Clean Skincare', 'Ayurvedic Self-Care'] },
        { label: 'Makeup', subcategories: ['Lip & Cheek Combos', 'Eye Makeup'] },
        { label: 'Jewellery', subcategories: ['Sterling Silver', 'Minimalist Pendants'] },
        { label: 'Luxury and Lifestyle', subcategories: ['Premium Gift Boxes', 'Elevated Classics'] },
      ],
    },
    {
      group: 'Creative, Books & Keepsakes',
      items: [
        { label: 'Books and Literature', subcategories: ['Self-Growth', 'Mindfulness', 'Finance & Mindset', 'Manga'] },
        { label: 'Art and Creativity', subcategories: ['Sketching', 'Botanical Building'] },
        { label: 'Music and Instruments', subcategories: ['ANC Headphones', 'Portable Speakers', 'Earbuds & Neckbands'] },
        { label: 'Photography', subcategories: ['Instant Cameras', 'Tripods & Mounts', 'Studio & Ring Lights', 'Photo Film'] },
        { label: 'Stationery', subcategories: ['Fine Pens', 'Artist Sketchbooks'] },
        { label: 'DIY and Crafts', subcategories: ['Model Kits', 'Sketch & Craft'] },
        { label: 'Personalised Gifts', subcategories: ['Photo Keepsakes', 'Meaningful Tokens'] },
      ],
    },
    {
      group: 'Lifestyle, Food & Outdoors',
      items: [
        { label: 'Fitness and Sports', subcategories: ['Yoga & Mobility', 'Racket Sports', 'Fitness Wearables'] },
        { label: 'Travel and Adventure', subcategories: ['Daypacks', 'Portable Power & Sound'] },
        { label: 'Food and Cooking', subcategories: ['Kitchen Appliances', 'Chocolates & Gourmet'] },
        { label: 'Coffee and Tea', subcategories: ['French Press Coffee', 'Artisanal Loose-Leaf Tea'] },
        { label: 'Home Decor', subcategories: ['Indoor Plants', 'Desk Decor', 'Home Entertainment'] },
        { label: 'Gardening and Nature', subcategories: ['Indoor Air Plants', 'Botanical Sets'] },
        { label: 'Pets', subcategories: ['Dog Toys & Comfort', 'Pet Care'] },
        { label: 'Experiences and Activities', subcategories: ['Outdoor Sound', 'Board Games', 'Instant Photos'] },
      ],
    },
  ];

  readonly personalityGroups: PersonalityGroup[] = [
    {
      group: 'Creative & Aesthetic',
      items: [
        { label: 'Creative', hint: 'Loves making, designing, or expressing ideas' },
        { label: 'Artistic', hint: 'Drawn to visual beauty, art, and craft' },
        { label: 'Fashion-conscious', hint: 'Cares about personal style and aesthetics' },
        { label: 'Trendy', hint: 'Enjoys current releases and modern design' },
        { label: 'Beauty enthusiast', hint: 'Enjoys skincare, makeup, and self-care' },
        { label: 'DIY enthusiast', hint: 'Likes hands-on building and crafting' },
        { label: 'Luxury-loving', hint: 'Appreciates premium finishes and gift sets' },
        { label: 'Minimalist', hint: 'Prefers clean, clutter-free essentials' },
      ],
    },
    {
      group: 'Interests & Passions',
      items: [
        { label: 'Tech-savvy', hint: 'Always excited by smart gadgets and gear' },
        { label: 'Gamer', hint: 'Loves console, PC, or tabletop gaming' },
        { label: 'Bookworm', hint: 'Never without a book or reading list' },
        { label: 'Music lover', hint: 'Lives with headphones or speakers on' },
        { label: 'Foodie', hint: 'Enjoys gourmet flavors, coffee, tea, or cooking' },
        { label: 'Travel enthusiast', hint: 'Always planning the next trip or getaway' },
        { label: 'Nature lover', hint: 'Finds joy in plants, outdoors, and greenery' },
        { label: 'Fitness enthusiast', hint: 'Prioritizes workouts, yoga, and wellness' },
        { label: 'Sporty', hint: 'Active and loves playing sports' },
        { label: 'Collector', hint: 'Treasures editions, series, and keepsakes' },
      ],
    },
    {
      group: 'Social & Energy',
      items: [
        { label: 'Introverted', hint: 'Recharges with quiet, solo activities' },
        { label: 'Extroverted', hint: 'Energized by friends, parties, and groups' },
        { label: 'Social butterfly', hint: 'Loves hosting and group hangouts' },
        { label: 'Homebody', hint: 'Happiest making home cozy and inviting' },
        { label: 'Adventurous', hint: 'Seeks thrills, outdoors, and new places' },
        { label: 'Experience-seeker', hint: 'Prefers memories and activities over clutter' },
        { label: 'Spontaneous', hint: 'Loves surprises and unplanned fun' },
        { label: 'Playful', hint: 'Lighthearted and young at heart' },
        { label: 'Funny', hint: 'Appreciates humor and witty moments' },
        { label: 'Competitive', hint: 'Enjoys challenges, games, and winning' },
      ],
    },
    {
      group: 'Mindset & Values',
      items: [
        { label: 'Practical', hint: 'Values useful items used every day' },
        { label: 'Organised', hint: 'Loves neat setups, planners, and structure' },
        { label: 'Ambitious', hint: 'Driven toward career or personal goals' },
        { label: 'Intellectual', hint: 'Enjoys deep ideas, learning, and strategy' },
        { label: 'Curious', hint: 'Always exploring new skills and topics' },
        { label: 'Sentimental', hint: 'Treasures emotional meaning and memories' },
        { label: 'Romantic', hint: 'Appreciates heartfelt, affectionate gestures' },
        { label: 'Traditional', hint: 'Values timeless classics and heritage' },
        { label: 'Calm', hint: 'Drawn to peaceful, mindful, soothing gifts' },
        { label: 'Spiritual', hint: 'Mindful, reflective, and inner-peace oriented' },
        { label: 'Eco-conscious', hint: 'Prefers sustainable, natural, lasting choices' },
      ],
    },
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
    gender: [null as RecipientGender | null, Validators.required],
    relationship: ['Best Friend', Validators.required],
    interests: [[] as string[], Validators.required],
    subInterests: [[] as string[]],
    personality: [[] as string[], Validators.required],
    occasion: ['Birthday', Validators.required],
    minBudget: [500, [Validators.required, Validators.min(0)]],
    maxBudget: [8000, [Validators.required, Validators.min(100)]],
    notes: [''],
    allowBroaderSuggestions: [false],
  });

  readonly formValues = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  readonly selectedInterests = computed(() => this.formValues().interests || []);
  readonly selectedSubInterests = computed(() => this.formValues().subInterests || []);
  readonly selectedPersonality = computed(() => this.formValues().personality || []);

  readonly filteredRelationshipGroups = computed(() => {
    const q = this.relationshipQuery().trim().toLowerCase();
    if (!q) return this.relationshipGroups;
    return this.relationshipGroups
      .map((g) => ({
        group: g.group,
        options: g.options.filter((opt) => opt.toLowerCase().includes(q)),
      }))
      .filter((g) => g.options.length > 0);
  });

  readonly filteredInterestGroups = computed(() => {
    const q = this.interestQuery().trim().toLowerCase();
    if (!q) return this.interestGroups;

    return this.interestGroups
      .map((group) => ({
        group: group.group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.subcategories.some((sub) => sub.toLowerCase().includes(q))
        ),
      }))
      .filter((group) => group.items.length > 0);
  });

  readonly filteredPersonalityGroups = computed(() => {
    const q = this.personalityQuery().trim().toLowerCase();
    if (!q) return this.personalityGroups;

    return this.personalityGroups
      .map((group) => ({
        group: group.group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q)
        ),
      }))
      .filter((group) => group.items.length > 0);
  });

  readonly availableSubcategories = computed(() => {
    const selected = new Set(this.selectedInterests());
    const subs = new Set<string>();
    for (const group of this.interestGroups) {
      for (const item of group.items) {
        if (selected.has(item.label)) {
          for (const sub of item.subcategories) subs.add(sub);
        }
      }
    }
    return Array.from(subs);
  });

  selectGender(option: RecipientGender): void {
    this.stepError.set('');
    this.form.controls.gender.setValue(option);
  }

  selectRelationship(rel: string): void {
    this.form.controls.relationship.setValue(rel);
    if (rel !== 'Other') {
      this.customRelationship.set('');
    }
  }

  toggleSelection(field: 'interests' | 'personality', item: string): void {
    this.stepError.set('');
    const current = [...(this.form.controls[field].value || [])];
    const index = current.indexOf(item);
    if (index >= 0) {
      current.splice(index, 1);
    } else {
      current.push(item);
    }
    this.form.controls[field].setValue(current);

    if (field === 'interests') {
      this.pruneInvalidSubInterests();
    }
  }

  selectAllInterests(): void {
    this.stepError.set('');
    const visibleLabels = this.filteredInterestGroups().flatMap((g) => g.items.map((i) => i.label));
    const merged = Array.from(new Set([...this.selectedInterests(), ...visibleLabels]));
    this.form.controls.interests.setValue(merged);
  }

  clearAllInterests(): void {
    this.stepError.set('');
    this.form.controls.interests.setValue([]);
    this.form.controls.subInterests.setValue([]);
  }

  toggleSubInterest(sub: string): void {
    const current = [...this.selectedSubInterests()];
    const index = current.indexOf(sub);
    if (index >= 0) {
      current.splice(index, 1);
    } else {
      current.push(sub);
    }
    this.form.controls.subInterests.setValue(current);
  }

  selectAllSubInterests(): void {
    const merged = Array.from(
      new Set([...this.selectedSubInterests(), ...this.availableSubcategories()])
    );
    this.form.controls.subInterests.setValue(merged);
  }

  clearAllSubInterests(): void {
    this.form.controls.subInterests.setValue([]);
  }

  selectAllPersonalities(): void {
    this.stepError.set('');
    const visibleLabels = this.filteredPersonalityGroups().flatMap((g) =>
      g.items.map((i) => i.label)
    );
    const merged = Array.from(new Set([...this.selectedPersonality(), ...visibleLabels]));
    this.form.controls.personality.setValue(merged);
  }

  clearAllPersonalities(): void {
    this.stepError.set('');
    this.form.controls.personality.setValue([]);
  }

  private pruneInvalidSubInterests(): void {
    const validSubs = new Set(this.availableSubcategories());
    this.form.controls.subInterests.setValue(
      this.selectedSubInterests().filter((sub) => validSubs.has(sub))
    );
  }

  applyBudgetPreset(min: number, max: number): void {
    this.form.patchValue({ minBudget: min, maxBudget: max });
    this.stepError.set('');
  }

  nextStep(): void {
    this.stepError.set('');
    const step = this.currentStep();

    if (step === 1 && !this.form.controls.gender.value) {
      this.stepError.set("Please select the recipient's gender to continue.");
      return;
    }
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
    if (!raw.gender) {
      this.stepError.set("Please select the recipient's gender.");
      return;
    }
    const minB = Number(raw.minBudget ?? 0);
    const maxB = Number(raw.maxBudget ?? 0);

    if (maxB < minB || maxB <= 0) {
      this.stepError.set('Maximum budget must be positive and at least equal to minimum budget.');
      return;
    }

    const resolvedRelationship =
      raw.relationship === 'Other' && this.customRelationship().trim().length >= 2
        ? this.customRelationship().trim()
        : raw.relationship || 'Friend';

    const payload: GiftPreferences = {
      recipientName: raw.recipientName?.trim() || '',
      age: raw.age ? Number(raw.age) : undefined,
      ageGroup: raw.ageGroup || 'young_adults',
      ...(raw.gender ? { gender: raw.gender } : {}),
      interests: raw.interests || [],
      subInterests: raw.subInterests || [],
      personality: raw.personality || [],
      relationship: resolvedRelationship,
      occasion: raw.occasion || 'Birthday',
      minBudget: minB,
      maxBudget: maxB,
      notes: raw.notes?.trim() || '',
      allowBroaderSuggestions: Boolean(raw.allowBroaderSuggestions),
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
