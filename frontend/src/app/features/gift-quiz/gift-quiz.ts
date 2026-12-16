import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, firstValueFrom, of, switchMap, tap } from 'rxjs';
import { AgeGroup, GiftPreferences, RecipientGender } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { CurrencyService } from '../../core/services/currency.service';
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

const QUIZ_PROGRESS_STORAGE_KEY = 'the-gift-lab:gift-quiz-progress:v1';

interface SavedQuizProgress {
  version: 1;
  currentStep: number;
  recipientName: string;
  age: number | null;
  ageGroup: AgeGroup | null;
  gender: RecipientGender | null;
  relationship: string | null;
  customRelationship: string;
  interests: string[];
  subInterests: string[];
  personality: string[];
  occasion: string;
  minBudget: number;
  maxBudget: number;
  notes: string;
  allowBroaderSuggestions: boolean;
}

@Component({
  selector: 'app-gift-quiz',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, RouterLink],
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      .quiz-heading {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }
    `,
  ],
  template: `
    <div class="overflow-x-hidden bg-[#F8F3EC] text-[#35251F]">
      <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <!-- Editorial Quiz Masthead -->
        <div class="flex flex-col justify-between gap-4 border-b border-[#B99B83]/45 pb-6 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
              Gift Finder Studio · 4-Step Preference Curation
            </p>
            <h1 class="quiz-heading mt-2.5 font-['Fraunces'] text-3xl leading-[1.1] font-normal text-[#35251F] sm:text-4xl">
              Discover a gift with
              <em class="font-normal italic text-[#795747]">quiet certainty.</em>
            </h1>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-xs">
            <span class="border border-[#B99B83]/50 bg-[#E9DCCE]/60 px-3 py-1.5 font-medium text-[#35251F]">
              Weighted Scoring: 40 / 25 / 20 / 15
            </span>
            <a
              routerLink="/dashboard"
              class="border-b border-[#795747]/60 pb-0.5 font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
            >
              Dashboard →
            </a>
          </div>
        </div>

        <div class="mt-8 grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
          <!-- Main Interactive Quiz Canvas -->
          <div class="min-w-0 lg:col-span-8">
            <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-5 sm:p-8 lg:p-10">
              @if (submitting()) {
                <!-- AI Recommendation Loading State -->
                <div class="py-8 text-center sm:py-12" aria-live="polite">
                  <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">
                    Consulting Gemini &amp; Verified Stores
                  </p>
                  <h2 class="quiz-heading mt-3 font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
                    Curating personalized gift matches...
                  </h2>
                  <p class="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#795747]">
                    We are translating {{ formValues().recipientName || 'your recipient' }}'s
                    interests and personality into verified retail listings within ₹{{ formValues().minBudget }}–₹{{ formValues().maxBudget }}.
                  </p>

                  <div class="mx-auto mt-8 max-w-md space-y-3 text-left">
                    <div class="flex items-center justify-between border border-[#B99B83]/45 bg-[#F8F3EC] px-4 py-3 text-xs font-medium text-[#35251F]">
                      <span>01 · Interpreting interests &amp; personality nuance</span>
                      <span class="text-[#795747]">Active</span>
                    </div>
                    <div class="flex items-center justify-between border border-[#B99B83]/45 bg-[#F8F3EC] px-4 py-3 text-xs font-medium text-[#35251F]">
                      <span>02 · Searching verified Amazon, Flipkart &amp; curated stores</span>
                      <span class="animate-pulse text-[#795747]">Running</span>
                    </div>
                    <div class="flex items-center justify-between border border-[#B99B83]/45 bg-[#E9DCCE]/60 px-4 py-3 text-xs font-medium text-[#35251F]">
                      <span>03 · Applying strict interest &amp; budget scoring</span>
                      <span class="text-[#795747]">Queued</span>
                    </div>
                  </div>

                  @if (api.slowBackendNotice()) {
                    <p class="mx-auto mt-6 max-w-md border border-[#B99B83] bg-[#E9DCCE]/60 px-4 py-3 text-xs font-medium text-[#35251F]">
                      Analyzing preferences and waking up backend service — thank you for waiting a few seconds...
                    </p>
                  }
                </div>
              } @else {
                <!-- Step Progress Header & Clickable Step Nav -->
                <div class="border-b border-[#E9DCCE] pb-5">
                  <div class="flex items-center justify-between text-xs font-medium tracking-[0.18em] text-[#795747] uppercase">
                    <span>Step {{ currentStep() }} of 4</span>
                    <div class="flex items-center gap-3">
                      <button
                        type="button"
                        (click)="resetQuiz()"
                        class="text-[11px] font-medium tracking-wider text-[#795747] underline underline-offset-2 hover:text-[#35251F]"
                      >
                        Reset Quiz
                      </button>
                      <span>{{ progressPercent() }}% Complete</span>
                    </div>
                  </div>
                  <div class="mt-2.5 h-1.5 w-full overflow-hidden bg-[#E9DCCE]">
                    <div
                      class="h-full bg-[#35251F] transition-all duration-300"
                      [style.width.%]="progressPercent()"
                    ></div>
                  </div>

                  <div class="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
                    @for (stepItem of stepLabels; track stepItem.step) {
                      <button
                        type="button"
                        (click)="goToCompletedStep(stepItem.step)"
                        [disabled]="stepItem.step > currentStep()"
                        class="min-h-[38px] border px-2 py-1.5 text-center text-xs font-medium transition sm:text-xs"
                        [class]="
                          currentStep() === stepItem.step
                            ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                            : stepItem.step < currentStep()
                              ? 'cursor-pointer border-[#B99B83]/60 bg-[#F8F3EC] text-[#35251F] hover:border-[#35251F]'
                              : 'cursor-default border-[#E9DCCE] bg-[#FFFFFF] text-[#B99B83]'
                        "
                      >
                        @if (stepItem.step < currentStep()) {
                          <span class="mr-1">✓</span>
                        }
                        <span class="hidden sm:inline">0{{ stepItem.step }} · </span>{{ stepItem.label }}
                      </button>
                    }
                  </div>
                </div>

                <form [formGroup]="form" (ngSubmit)="onSubmit()" (keydown.enter)="onFormEnter($event)" class="mt-7">
                  <!-- Step 1: Recipient, Age, Gender & Relationship -->
                  @if (currentStep() === 1) {
                    <div>
                      <h2 class="quiz-heading font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
                        Who are we shopping for?
                      </h2>
                      <p class="mt-1.5 text-sm leading-relaxed text-[#795747]">
                        Tell us their age group, gender, and your relationship so tone and picks fit naturally.
                      </p>

                      <div class="mt-4 flex flex-wrap items-center gap-2">
                        <span class="text-[11px] font-medium tracking-[0.14em] text-[#795747] uppercase">
                          Quick Presets:
                        </span>
                        <button
                          type="button"
                          (click)="applyQuickPreset('birthday')"
                          class="rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC] px-2.5 py-1 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/70"
                        >
                          🎂 Last-Minute Birthday
                        </button>
                        <button
                          type="button"
                          (click)="applyQuickPreset('anniversary')"
                          class="rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC] px-2.5 py-1 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/70"
                        >
                          💝 Romantic Anniversary
                        </button>
                        <button
                          type="button"
                          (click)="applyQuickPreset('secret_santa')"
                          class="rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC] px-2.5 py-1 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/70"
                        >
                          🎁 Secret Santa Under ₹1,000
                        </button>
                      </div>
                      @if (recentQuizzes().length > 0) {
                        <div class="mt-3 flex flex-wrap items-center gap-2">
                          <span class="text-[11px] font-medium tracking-[0.14em] text-[#795747] uppercase">
                            Recent Searches:
                          </span>
                          @for (recent of recentQuizzes(); track recent.label) {
                            <button
                              type="button"
                              (click)="applyRecentQuiz(recent)"
                              class="rounded-[2px] border border-[#E9DCCE] bg-[#FFFFFF] px-2.5 py-1 text-xs text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC]"
                            >
                              ↺ {{ recent.label }}
                            </button>
                          }
                        </div>
                      }

                      <div class="mt-6 space-y-6">
                        <div class="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label
                              for="recipientName"
                              class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                            >
                              Recipient Name (Optional)
                            </label>
                            <input
                              id="recipientName"
                              type="text"
                              formControlName="recipientName"
                              placeholder="e.g. Riya"
                              class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#B99B83] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                            />
                          </div>
                          <div>
                            <label
                              for="exactAge"
                              class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                            >
                              Exact Age (Optional)
                            </label>
                            <input
                              id="exactAge"
                              type="number"
                              min="1"
                              max="120"
                              formControlName="age"
                              placeholder="e.g. 24"
                              class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#B99B83] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                            />
                            @if (form.controls.age.invalid && (form.controls.age.dirty || form.controls.age.touched)) {
                              <p class="mt-1 text-xs text-[#795747]">
                                Enter a whole age between 1 and 120, or leave blank.
                              </p>
                            }
                            @if (showAdultPicksHint()) {
                              <p class="mt-1 text-xs text-[#795747]">
                                Add an exact age of 21 or over to include adult couples' gifts. They are never shown without it.
                              </p>
                            }
                          </div>
                        </div>

                        <div>
                          <span class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                            Age Group *
                          </span>
                          <div class="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                            @for (group of ageGroups; track group.value) {
                              <button
                                type="button"
                                (click)="selectAgeGroup(group.value)"
                                class="min-h-[54px] rounded-[2px] border px-3 py-2.5 text-left transition"
                                [class]="
                                  formValues().ageGroup === group.value
                                    ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                                    : 'border-[#B99B83]/50 bg-[#F8F3EC]/60 text-[#35251F] hover:border-[#35251F]'
                                "
                              >
                                <span class="block text-xs font-medium">{{ group.label }}</span>
                                <span
                                  class="mt-0.5 block text-xs"
                                  [class]="formValues().ageGroup === group.value ? 'text-[#E9DCCE]' : 'text-[#795747]'"
                                >
                                  {{ group.range }}
                                </span>
                              </button>
                            }
                          </div>
                        </div>

                        <!-- Compulsory Gender Selector (3 exact options) -->
                        <div>
                          <span class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                            What is the recipient's gender? *
                          </span>
                          <div class="mt-2.5 grid grid-cols-3 gap-2 sm:gap-2.5">
                            @for (option of genderOptions; track option) {
                              <button
                                type="button"
                                (click)="selectGender(option)"
                                class="min-h-[46px] min-w-0 rounded-[2px] border px-2 py-2.5 text-center text-xs font-medium transition sm:px-3 sm:text-sm"
                                [class]="
                                  formValues().gender === option
                                    ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                                    : 'border-[#B99B83]/50 bg-[#F8F3EC]/60 text-[#35251F] hover:border-[#35251F]'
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
                            <span class="text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                              Relationship *
                              @if (formValues().relationship) {
                                <span class="ml-1 font-normal tracking-normal text-[#795747] normal-case">
                                  ({{ formValues().relationship }})
                                </span>
                              }
                            </span>
                            <div class="flex w-full items-center gap-2 sm:w-auto">
                              <input
                                type="search"
                                [ngModel]="relationshipQuery()"
                                (ngModelChange)="relationshipQuery.set($event)"
                                [ngModelOptions]="{ standalone: true }"
                                placeholder="Filter relationships..."
                                class="min-h-[40px] min-w-0 flex-1 rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/70 px-3 py-1.5 text-xs text-[#35251F] placeholder:text-[#B99B83] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF] sm:w-52 sm:flex-none"
                              />
                              @if (relationshipQuery()) {
                                <button
                                  type="button"
                                  (click)="relationshipQuery.set('')"
                                  class="min-h-[40px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#35251F] hover:border-[#35251F]"
                                >
                                  Clear
                                </button>
                              }
                            </div>
                          </div>

                          <div class="mt-3 space-y-4 border border-[#B99B83]/45 bg-[#E9DCCE]/35 p-4 sm:p-5">
                            @if (filteredRelationshipGroups().length === 0) {
                              <p class="text-xs text-[#795747]">
                                No relationships match "{{ relationshipQuery() }}".
                              </p>
                            } @else {
                              @for (group of filteredRelationshipGroups(); track group.group) {
                                <div>
                                  <p class="text-xs font-medium tracking-[0.18em] text-[#795747] uppercase">
                                    {{ group.group }}
                                  </p>
                                  <div class="mt-2 flex flex-wrap gap-2">
                                    @for (rel of group.options; track rel) {
                                      <button
                                        type="button"
                                        (click)="selectRelationship(rel)"
                                        class="min-h-[36px] rounded-[2px] border px-3 py-1.5 text-xs font-medium transition"
                                        [class]="
                                          formValues().relationship === rel
                                            ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                                            : 'border-[#B99B83]/50 bg-[#FFFFFF] text-[#35251F] hover:border-[#35251F]'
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
                            <div class="mt-3">
                              <input
                                type="text"
                                [ngModel]="customRelationship()"
                                (ngModelChange)="customRelationship.set($event)"
                                [ngModelOptions]="{ standalone: true }"
                                placeholder="Specify relationship (optional, e.g. Neighbor, Client)..."
                                class="min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-xs text-[#35251F] placeholder:text-[#B99B83] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                              />
                            </div>
                          }
                        </div>
                      </div>

                      @if (stepError()) {
                        <p class="mt-5 border border-[#795747] bg-[#F8F3EC] px-3.5 py-2.5 text-xs font-medium text-[#35251F]">
                          {{ stepError() }}
                        </p>
                      }
                    </div>
                  }

                  <!-- Step 2: Unlimited Interests & Subcategories -->
                  @if (currentStep() === 2) {
                    <div>
                      <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                        <div>
                          <h2 class="quiz-heading font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
                            What do they love doing?
                          </h2>
                          <p class="mt-1.5 text-sm leading-relaxed text-[#795747]">
                            Select as many interests as fit (35% of compatibility score). Results stay focused strictly on these categories.
                          </p>
                        </div>
                        <span class="shrink-0 self-start border border-[#B99B83]/50 bg-[#E9DCCE]/70 px-3 py-1 text-xs font-medium text-[#35251F] sm:self-auto">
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
                          class="min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/70 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#B99B83] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF] sm:min-w-[12rem] sm:flex-1"
                        />
                        @if (interestQuery()) {
                          <button
                            type="button"
                            (click)="interestQuery.set('')"
                            class="min-h-[44px] shrink-0 rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#35251F] hover:border-[#35251F]"
                          >
                            Clear
                          </button>
                        }
                        <button
                          type="button"
                          (click)="selectAllInterests()"
                          class="min-h-[44px] shrink-0 rounded-[2px] border border-[#B99B83] bg-[#E9DCCE]/70 px-3.5 py-2 text-xs font-medium text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]"
                        >
                          Select All
                        </button>
                        @if (selectedInterests().length > 0) {
                          <button
                            type="button"
                            (click)="clearAllInterests()"
                            class="min-h-[44px] shrink-0 rounded-[2px] border border-[#B99B83]/60 bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#795747] hover:border-[#35251F] hover:text-[#35251F]"
                          >
                            Clear All
                          </button>
                        }
                      </div>

                      <!-- Selected Chips Summary -->
                      @if (selectedInterests().length > 0) {
                        <div class="mt-3.5 flex flex-wrap gap-1.5 border border-[#E9DCCE] bg-[#F8F3EC]/70 p-3">
                          @for (sel of selectedInterests(); track sel) {
                            <button
                              type="button"
                              (click)="toggleSelection('interests', sel)"
                              class="inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] bg-[#35251F] px-3 py-1 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
                            >
                              <span>{{ sel }}</span>
                              <span aria-hidden="true">✕</span>
                            </button>
                          }
                        </div>
                      }

                      <!-- Grouped Interest Categories -->
                      <div class="mt-6 space-y-6">
                        @if (filteredInterestGroups().length === 0) {
                          <p class="border border-[#E9DCCE] bg-[#F8F3EC] p-4 text-sm text-[#795747]">
                            No interest matches "{{ interestQuery() }}". Try clearing the filter.
                          </p>
                        } @else {
                          @for (group of filteredInterestGroups(); track group.group) {
                            <div>
                              <h3 class="text-xs font-medium tracking-[0.18em] text-[#795747] uppercase">
                                {{ group.group }}
                              </h3>
                              <div class="mt-2.5 flex flex-wrap gap-2">
                                @for (item of group.items; track item.label) {
                                  <button
                                    type="button"
                                    (click)="toggleSelection('interests', item.label)"
                                    class="min-h-[42px] rounded-[2px] border px-3.5 py-2 text-xs font-medium transition sm:text-sm"
                                    [class]="
                                      selectedInterests().includes(item.label)
                                        ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                                        : 'border-[#B99B83]/50 bg-[#F8F3EC]/65 text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]/45'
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
                        <div class="mt-6 border border-[#B99B83]/45 bg-[#E9DCCE]/45 p-4 sm:p-5">
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <p class="text-xs font-medium text-[#35251F]">
                              Optional focus tags (refine keywords further)
                            </p>
                            <div class="flex items-center gap-2">
                              <button
                                type="button"
                                (click)="selectAllSubInterests()"
                                class="min-h-[34px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#35251F] hover:border-[#35251F]"
                              >
                                Select All
                              </button>
                              @if (selectedSubInterests().length > 0) {
                                <button
                                  type="button"
                                  (click)="clearAllSubInterests()"
                                  class="min-h-[34px] rounded-[2px] border border-[#B99B83]/60 bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#795747] hover:border-[#35251F]"
                                >
                                  Clear All
                                </button>
                              }
                            </div>
                          </div>
                          <div class="mt-3 flex flex-wrap gap-2">
                            @for (sub of availableSubcategories(); track sub) {
                              <button
                                type="button"
                                (click)="toggleSubInterest(sub)"
                                class="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-[2px] border px-3 py-1 text-xs font-medium transition"
                                [class]="
                                  selectedSubInterests().includes(sub)
                                    ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                                    : 'border-[#B99B83]/60 bg-[#FFFFFF] text-[#35251F] hover:border-[#35251F]'
                                "
                              >
                                <svg class="h-3 w-3 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
                                  <path d="M8 3.75v8.5M3.75 8h8.5" />
                                </svg>
                                <span class="sr-only">+{{ ' ' }}</span><span>{{ sub }}</span>
                              </button>
                            }
                          </div>
                        </div>
                      }

                      @if (stepError()) {
                        <p class="mt-5 border border-[#795747] bg-[#F8F3EC] px-3.5 py-2.5 text-xs font-medium text-[#35251F]">
                          {{ stepError() }}
                        </p>
                      }
                    </div>
                  }

                  <!-- Step 3: Expanded Personality & Occasion -->
                  @if (currentStep() === 3) {
                    <div>
                      <div class="flex flex-wrap items-end justify-between gap-2">
                        <div>
                          <h2 class="quiz-heading font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
                            Personality &amp; Occasion
                          </h2>
                          <p class="mt-1.5 text-sm leading-relaxed text-[#795747]">
                            Pick all personality traits that describe them and the occasion you are celebrating.
                          </p>
                        </div>
                        <span class="border border-[#B99B83]/50 bg-[#E9DCCE]/70 px-3 py-1 text-xs font-medium text-[#35251F]">
                          {{ selectedPersonality().length }} selected
                        </span>
                      </div>

                      <div class="mt-6 space-y-6">
                        <div>
                          <div class="flex flex-wrap items-center gap-2">
                            <span class="w-full text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase sm:mr-auto sm:w-auto">
                              Personality Traits *
                            </span>
                            <input
                              type="search"
                              [ngModel]="personalityQuery()"
                              (ngModelChange)="personalityQuery.set($event)"
                              [ngModelOptions]="{ standalone: true }"
                              placeholder="Filter traits (e.g. romantic, bookworm, calm)..."
                              class="min-h-[40px] min-w-0 flex-1 rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/70 px-3 py-1.5 text-xs text-[#35251F] placeholder:text-[#B99B83] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF] sm:w-56 sm:flex-none"
                            />
                            @if (personalityQuery()) {
                              <button
                                type="button"
                                (click)="personalityQuery.set('')"
                                class="min-h-[40px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#35251F] hover:border-[#35251F]"
                              >
                                Clear
                              </button>
                            }
                            <button
                              type="button"
                              (click)="selectAllPersonalities()"
                              class="min-h-[40px] rounded-[2px] border border-[#B99B83] bg-[#E9DCCE]/70 px-3 py-1 text-xs font-medium text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]"
                            >
                              Select All
                            </button>
                            @if (selectedPersonality().length > 0) {
                              <button
                                type="button"
                                (click)="clearAllPersonalities()"
                                class="min-h-[40px] rounded-[2px] border border-[#B99B83]/60 bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#795747] hover:border-[#35251F] hover:text-[#35251F]"
                              >
                                Clear All
                              </button>
                            }
                          </div>

                          @if (selectedPersonality().length > 0) {
                            <div class="mt-3 flex flex-wrap gap-1.5 border border-[#E9DCCE] bg-[#F8F3EC]/70 p-3">
                              @for (trait of selectedPersonality(); track trait) {
                                <button
                                  type="button"
                                  (click)="toggleSelection('personality', trait)"
                                  class="inline-flex min-h-[34px] items-center gap-1.5 rounded-[2px] bg-[#35251F] px-3 py-1 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
                                >
                                  <span>{{ trait }}</span>
                                  <span aria-hidden="true">✕</span>
                                </button>
                              }
                            </div>
                          }

                          <div class="mt-3.5 space-y-5 border border-[#B99B83]/45 bg-[#E9DCCE]/35 p-4 sm:p-5">
                            @if (filteredPersonalityGroups().length === 0) {
                              <p class="text-xs text-[#795747]">
                                No traits match "{{ personalityQuery() }}".
                              </p>
                            } @else {
                              @for (group of filteredPersonalityGroups(); track group.group) {
                                <div>
                                  <p class="text-xs font-medium tracking-[0.18em] text-[#795747] uppercase">
                                    {{ group.group }}
                                  </p>
                                  <div class="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                                    @for (trait of group.items; track trait.label) {
                                      <button
                                        type="button"
                                        (click)="toggleSelection('personality', trait.label)"
                                        class="rounded-[2px] border px-3.5 py-2.5 text-left transition"
                                        [class]="
                                          selectedPersonality().includes(trait.label)
                                            ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                                            : 'border-[#B99B83]/50 bg-[#FFFFFF] text-[#35251F] hover:border-[#35251F]'
                                        "
                                      >
                                        <span class="block text-xs font-medium">{{ trait.label }}</span>
                                        <span
                                          class="mt-0.5 block text-xs"
                                          [class]="
                                            selectedPersonality().includes(trait.label)
                                              ? 'text-[#E9DCCE]'
                                              : 'text-[#795747]'
                                          "
                                        >
                                          {{ trait.hint }}
                                        </span>
                                      </button>
                                    }
                                  </div>
                                </div>
                              }
                            }
                          </div>
                        </div>

                        <div>
                          <span class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                            Occasion *
                          </span>
                          <div class="mt-2.5 flex flex-wrap gap-2">
                            @for (occ of occasionOptions; track occ) {
                              <button
                                type="button"
                                (click)="form.controls.occasion.setValue(occ)"
                                class="min-h-[42px] rounded-[2px] border px-4 py-2 text-xs font-medium transition"
                                [class]="
                                  form.controls.occasion.value === occ
                                    ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                                    : 'border-[#B99B83]/50 bg-[#F8F3EC]/65 text-[#35251F] hover:border-[#35251F]'
                                "
                              >
                                {{ occ }}
                              </button>
                            }
                          </div>
                        </div>
                        <label class="flex cursor-pointer items-start gap-3 rounded-[2px] border border-[#B99B83]/60 bg-[#F8F3EC]/70 p-4">
                          <input
                            type="checkbox"
                            formControlName="romanticIntent"
                            class="mt-0.5 h-4 w-4 accent-[#35251F]"
                          />
                          <span>
                            <span class="block text-sm font-medium text-[#35251F]">
                              I want this gift to feel romantic
                            </span>
                            <span class="mt-1 block text-xs leading-relaxed text-[#795747]">
                              Choose this for a romantic gift on any occasion. This is separate from the recipient's personality.
                            </span>
                          </span>
                        </label>
                      </div>

                      @if (stepError()) {
                        <p class="mt-5 border border-[#795747] bg-[#F8F3EC] px-3.5 py-2.5 text-xs font-medium text-[#35251F]">
                          {{ stepError() }}
                        </p>
                      }
                    </div>
                  }

                  <!-- Step 4: Budget & Notes -->
                  @if (currentStep() === 4) {
                    <div>
                      <h2 class="quiz-heading font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
                        Set your preferred budget ({{ currencyService.selectedCurrency() }})
                      </h2>
                      <p class="mt-1.5 text-sm leading-relaxed text-[#795747]">
                        Your maximum budget is strictly enforced. We may also suggest more affordable alternatives.
                      </p>

                      <div class="mt-5 flex flex-wrap gap-2">
                        @for (preset of budgetPresets(); track preset.label) {
                          <button
                            type="button"
                            (click)="applyBudgetPreset(preset.min, preset.max)"
                            class="min-h-[40px] rounded-[2px] border px-3.5 py-1.5 text-xs font-medium transition"
                            [class]="
                              formValues().minBudget === preset.min && formValues().maxBudget === preset.max
                                ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                                : 'border-[#B99B83]/60 bg-[#F8F3EC]/70 text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]/50'
                            "
                          >
                            {{ preset.label }}
                          </button>
                        }
                        <button
                          type="button"
                          (click)="form.controls.minBudget.setValue(0)"
                          class="min-h-[40px] rounded-[2px] border px-3.5 py-1.5 text-xs font-medium transition"
                          [class]="
                            formValues().minBudget === 0
                              ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                              : 'border-[#B99B83]/60 bg-[#F8F3EC]/70 text-[#35251F] hover:border-[#35251F] hover:bg-[#E9DCCE]/50'
                          "
                        >
                          No Strict Min
                        </button>
                      </div>

                      <div class="mt-5 grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            for="minBudget"
                            class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                          >
                            Minimum Budget ({{ currencyService.selectedCurrency() }}) *
                          </label>
                          <input
                            id="minBudget"
                            type="number"
                            min="0"
                            formControlName="minBudget"
                            class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                          />
                        </div>
                        <div>
                          <label
                            for="maxBudget"
                            class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                          >
                            Maximum Budget ({{ currencyService.selectedCurrency() }}) *
                          </label>
                          <input
                            id="maxBudget"
                            type="number"
                            min="1"
                            formControlName="maxBudget"
                            class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                          />
                        </div>
                      </div>

                      <div class="mt-5">
                        <label
                          for="notes"
                          class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                        >
                          Extra Context for AI (Optional)
                        </label>
                        <textarea
                          id="notes"
                          rows="3"
                          formControlName="notes"
                          placeholder="e.g. Just moved into a new apartment, loves warm earth tones, avoids loud gadgets..."
                          class="mt-2 w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#B99B83] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                        ></textarea>
                      </div>

                      <label class="mt-4 flex cursor-pointer items-start gap-3 border border-[#B99B83]/45 bg-[#E9DCCE]/45 p-3.5 text-xs text-[#795747]">
                        <input
                          type="checkbox"
                          formControlName="allowBroaderSuggestions"
                          class="mt-0.5 h-4 w-4 accent-[#35251F]"
                        />
                        <span>
                          <strong class="font-medium text-[#35251F]">Allow broader complementary suggestions</strong>
                          (Leave unchecked to strictly show gifts matching your selected interests only.)
                        </span>
                      </label>

                      @if (stepError()) {
                        <p class="mt-5 border border-[#795747] bg-[#F8F3EC] px-3.5 py-2.5 text-xs font-medium text-[#35251F]">
                          {{ stepError() }}
                        </p>
                      }
                    </div>
                  }

                  <!-- Navigation Buttons -->
                  <div class="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E9DCCE] pt-6">
                    @if (currentStep() > 1) {
                      <button
                        type="button"
                        (click)="prevStep()"
                        [disabled]="submitting()"
                        class="min-h-[44px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-6 py-2.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/50"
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
                        class="min-h-[44px] rounded-[2px] bg-[#35251F] px-7 py-2.5 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
                      >
                        Continue →
                      </button>
                    } @else {
                      <button
                        type="submit"
                        [disabled]="submitting()"
                        class="min-h-[44px] w-full rounded-[2px] bg-[#35251F] px-7 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98] disabled:opacity-60 sm:w-auto"
                      >
                        {{ submitting() ? 'Finding Best Matches...' : 'Find Personalized Gifts' }}
                      </button>
                    }
                  </div>
                </form>
              }
            </div>
          </div>

          <!-- Editorial Live Curation Brief Sidebar -->
          <aside class="min-w-0 lg:sticky lg:top-24 lg:col-span-4">
            <div class="border border-[#B99B83]/45 bg-[#E9DCCE] p-6">
              <p class="text-xs font-medium tracking-[0.2em] text-[#795747] uppercase">
                Live Curation Brief
              </p>
              <h3 class="quiz-heading mt-2 font-['Fraunces'] text-xl font-normal text-[#35251F]">
                {{ briefHeading() }}
              </h3>

              <dl
                class="mt-4 divide-y divide-[#B99B83]/45 border-y border-[#B99B83]/45 text-xs"
                aria-label="Live Curation Brief summary"
              >
                <div class="flex items-baseline justify-between gap-3 py-2.5">
                  <dt class="text-[#795747]">Recipient</dt>
                  <dd class="text-right font-medium text-[#35251F]">
                    {{ briefRelationship() }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-3 py-2.5">
                  <dt class="text-[#795747]">Age group</dt>
                  <dd class="text-right font-medium text-[#35251F]">
                    {{ briefAgeGroup() }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-3 py-2.5">
                  <dt class="text-[#795747]">Gender</dt>
                  <dd class="text-right font-medium text-[#35251F]">
                    {{ briefGender() }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-3 py-2.5">
                  <dt class="text-[#795747]">Interests</dt>
                  <dd class="text-right font-medium text-[#35251F]">
                    {{ briefInterests() }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-3 py-2.5">
                  <dt class="text-[#795747]">Personality</dt>
                  <dd class="text-right font-medium text-[#35251F]">
                    {{ briefPersonality() }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-3 py-2.5">
                  <dt class="text-[#795747]">Occasion</dt>
                  <dd class="text-right font-medium text-[#35251F]">
                    {{ briefOccasion() }}
                  </dd>
                </div>
                <div class="flex items-baseline justify-between gap-3 py-2.5">
                  <dt class="text-[#795747]">Budget</dt>
                  <dd class="text-right font-medium text-[#35251F]">
                    {{ briefBudget() }}
                  </dd>
                </div>
              </dl>

              <div class="mt-5 overflow-hidden border border-[#B99B83]/40 bg-[#F8F3EC]">
                <img
                  src="/assets/landing/curated-objects.jpg"
                  alt="Curated artisanal gifting objects arranged in warm cream and espresso tones"
                  class="aspect-[16/10] w-full object-cover object-center"
                />
              </div>
              <p class="mt-3 text-xs leading-relaxed text-[#795747]">
                Every recommendation links directly to a verified merchant listing — zero invented products or prices.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  `,
})
export class GiftQuizComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  readonly api = inject(ApiService);
  readonly currencyService = inject(CurrencyService);
  private readonly giftState = inject(GiftStateService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly stepLabels = [
    { step: 1, label: 'Recipient' },
    { step: 2, label: 'Interests' },
    { step: 3, label: 'Personality' },
    { step: 4, label: 'Budget' },
  ];

  readonly currentStep = signal(1);
  readonly submitting = signal(false);
  readonly stepError = signal('');
  readonly interestQuery = signal('');
  readonly relationshipQuery = signal('');
  readonly personalityQuery = signal('');
  readonly customRelationship = signal('');
  readonly progressPercent = computed(() => Math.round((this.currentStep() / 4) * 100));

  readonly ageGroups: Array<{
    value: AgeGroup;
    label: string;
    range: string;
    min: number;
    max: number;
  }> = [
      { value: 'kids', label: 'Kids', range: '3–12 yrs', min: 1, max: 12 },
      { value: 'teens', label: 'Teens', range: '13–19 yrs', min: 13, max: 19 },
      { value: 'young_adults', label: 'Young Adult', range: '20–30 yrs', min: 20, max: 30 },
      { value: 'adults', label: 'Adult', range: '31–59 yrs', min: 31, max: 59 },
      { value: 'seniors', label: 'Senior', range: '60+ yrs', min: 60, max: 120 },
    ];

  readonly genderOptions: RecipientGender[] = ['Male', 'Female', 'Other'];

  private readonly maleOnlyRelationships = new Set([
    'Father',
    'Brother',
    'Son',
    'Husband',
    'Boyfriend',
    'Grandfather',
    'Uncle',
    'Male Cousin',
    'Nephew',
    'Male Friend',
  ]);

  private readonly femaleOnlyRelationships = new Set([
    'Mother',
    'Sister',
    'Daughter',
    'Wife',
    'Girlfriend',
    'Grandmother',
    'Aunt',
    'Female Cousin',
    'Niece',
    'Female Friend',
  ]);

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

  private readonly baseBudgetPresetsInr = [
    { type: 'under' as const, minInr: 200, maxInr: 1000 },
    { type: 'range' as const, minInr: 1000, maxInr: 3000 },
    { type: 'range' as const, minInr: 3000, maxInr: 8000 },
    { type: 'range' as const, minInr: 8000, maxInr: 15000 },
  ];

  readonly budgetPresets = computed(() => {
    const currency = this.currencyService.selectedCurrency();
    this.currencyService.rates();
    return this.baseBudgetPresetsInr.map((preset) => {
      const convertedMin = this.currencyService.convert(preset.minInr, 'INR', currency).amount;
      const convertedMax = this.currencyService.convert(preset.maxInr, 'INR', currency).amount;
      const min = Math.max(0, Math.round(convertedMin ?? preset.minInr));
      const max = Math.max(min + 1, Math.round(convertedMax ?? preset.maxInr));
      const label =
        preset.type === 'under'
          ? `Under ${this.currencyService.format(max, currency)}`
          : `${this.currencyService.format(min, currency)} – ${this.currencyService.format(max, currency)}`;
      return { label, min, max };
    });
  });

  readonly form = this.fb.group({
    recipientName: [''],
    age: [null as number | null, [Validators.min(1), Validators.max(120)]],
    ageGroup: [null as AgeGroup | null, Validators.required],
    gender: [null as RecipientGender | null, Validators.required],
    relationship: [null as string | null, Validators.required],
    interests: [[] as string[], Validators.required],
    subInterests: [[] as string[]],
    personality: [[] as string[], Validators.required],
    occasion: ['Birthday', Validators.required],
    romanticIntent: [false],
    minBudget: [500, [Validators.required, Validators.min(0)]],
    maxBudget: [8000, [Validators.required, Validators.min(1)]],
    notes: [''],
    allowBroaderSuggestions: [false],
  });

  applyQuickPreset(preset: 'birthday' | 'anniversary' | 'secret_santa'): void {
    const configs = {
      birthday: {
        label: 'Last-Minute Birthday',
        relationship: 'Best Friend',
        occasion: 'Birthday',
        personality: ['Fun', 'Thoughtful'],
        interests: ['Technology and Gadgets', 'Coffee and Tea'],
        minBudget: 500,
        maxBudget: 2500,
      },
      anniversary: {
        label: 'Romantic Anniversary',
        relationship: 'Partner',
        occasion: 'Anniversary',
        personality: ['Romantic', 'Thoughtful'],
        interests: ['Jewellery', 'Luxury and Lifestyle'],
        minBudget: 1500,
        maxBudget: 6000,
      },
      secret_santa: {
        label: 'Secret Santa Under ₹1,000',
        relationship: 'Colleague',
        occasion: 'Christmas',
        personality: ['Practical', 'Fun'],
        interests: ['Coffee and Tea', 'Books and Literature'],
        minBudget: 300,
        maxBudget: 1000,
      },
    } as const;

    const cfg = configs[preset];
    this.form.patchValue({
      relationship: cfg.relationship,
      occasion: cfg.occasion,
      personality: [...cfg.personality],
      interests: [...cfg.interests],
      minBudget: cfg.minBudget,
      maxBudget: cfg.maxBudget,
    });
    this.toast.success(`Applied "${cfg.label}" preset!`);
  }

  readonly recentQuizzes = signal<Array<{
    label: string;
    relationship: string;
    occasion: string;
    ageGroup: string;
    gender: string;
    personality: string[];
    interests: string[];
    minBudget: number;
    maxBudget: number;
  }>>(this.loadRecentQuizzes());

  private loadRecentQuizzes() {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem('giftlab_recent_quizzes');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
    } catch {
      return [];
    }
  }

  private saveRecentQuiz(entry: {
    label: string;
    relationship: string;
    occasion: string;
    ageGroup: string;
    gender: string;
    personality: string[];
    interests: string[];
    minBudget: number;
    maxBudget: number;
  }): void {
    const next = [entry, ...this.recentQuizzes().filter((q) => q.label !== entry.label)].slice(0, 3);
    this.recentQuizzes.set(next);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('giftlab_recent_quizzes', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
    }
  }

  private parseAgeGroup(value: string | null | undefined): AgeGroup | null {
    const valid: readonly AgeGroup[] = ['kids', 'teens', 'young_adults', 'adults', 'seniors'];
    return valid.find((g) => g === value) ?? null;
  }

  private parseRecipientGender(value: string | null | undefined): RecipientGender | null {
    const valid: readonly RecipientGender[] = ['Male', 'Female', 'Other'];
    return valid.find((g) => g === value) ?? null;
  }

  applyRecentQuiz(entry: {
    label: string;
    relationship: string;
    occasion: string;
    ageGroup: string;
    gender: string;
    personality: string[];
    interests: string[];
    minBudget: number;
    maxBudget: number;
  }): void {
    this.form.patchValue({
      relationship: entry.relationship,
      occasion: entry.occasion,
      ageGroup: this.parseAgeGroup(entry.ageGroup),
      gender: this.parseRecipientGender(entry.gender),
      personality: [...entry.personality],
      interests: [...entry.interests],
      minBudget: entry.minBudget,
      maxBudget: entry.maxBudget,
    });
    this.toast.success(`Loaded "${entry.label}"`);
  }

  readonly formValues = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  readonly selectedInterests = computed(() => this.formValues().interests || []);
  readonly selectedSubInterests = computed(() => this.formValues().subInterests || []);
  readonly selectedPersonality = computed(() => this.formValues().personality || []);
  private persistenceReady = false;
  private activeBudgetCurrency = 'INR';

  constructor() {
    effect(() => {
      const targetCurrency = this.currencyService.selectedCurrency();
      const rates = this.currencyService.rates();
      if (!rates || targetCurrency === this.activeBudgetCurrency) {
        return;
      }
      const currentMin = Number(this.form.controls.minBudget.value ?? 500);
      const currentMax = Number(this.form.controls.maxBudget.value ?? 8000);
      const minInr = this.currencyService.convertToInr(currentMin, this.activeBudgetCurrency);
      const maxInr = this.currencyService.convertToInr(currentMax, this.activeBudgetCurrency);
      if (minInr !== null && maxInr !== null) {
        const nextMin = Math.max(0, Math.round(this.currencyService.convert(minInr, 'INR', targetCurrency).amount ?? currentMin));
        const nextMax = Math.max(nextMin + 1, Math.round(this.currencyService.convert(maxInr, 'INR', targetCurrency).amount ?? currentMax));
        this.activeBudgetCurrency = targetCurrency;
        this.form.patchValue({ minBudget: nextMin, maxBudget: nextMax }, { emitEvent: false });
      }
    });
    this.form.controls.age.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((rawAge) => {
        if (rawAge === null || rawAge === undefined || String(rawAge).trim() === '') {
          return;
        }
        const parsed = Number(rawAge);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 120) {
          return;
        }
        const matchedGroup = this.ageGroups.find((g) => parsed >= g.min && parsed <= g.max);
        if (matchedGroup && this.form.controls.ageGroup.value !== matchedGroup.value) {
          this.form.controls.ageGroup.setValue(matchedGroup.value);
        }
      });

    effect(() => {
      const step = this.currentStep();
      const values = this.formValues();
      const customRel = this.customRelationship();
      if (!this.persistenceReady) {
        return;
      }
      this.saveProgressToStorage(step, values, customRel);
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(
        switchMap((params) => {
          const searchId = params.get('searchId');
          const reuse = params.get('reuse');

          if (searchId) {
            const prefill = this.giftState.prefillPreferences();
            if (prefill) {
              this.applySavedPreferences(prefill);
              this.giftState.clearPrefillPreferences();
              this.persistenceReady = true;
              return EMPTY;
            }
            const latest = this.giftState.latestResult();
            if (latest?.searchId === searchId) {
              this.applySavedPreferences(latest.preferences);
              this.persistenceReady = true;
              return EMPTY;
            }
            return this.api.getSearchHistoryById(searchId).pipe(
              tap((saved) => {
                this.applySavedPreferences(saved.preferences);
                this.persistenceReady = true;
              }),
              catchError((err) => {
                this.persistenceReady = true;
                this.toast.error(
                  err instanceof Error ? err.message : 'Unable to load saved quiz answers.'
                );
                return of(null);
              })
            );
          }

          if (reuse === '1') {
            const prefs =
              this.giftState.prefillPreferences() || this.giftState.lastPreferences();
            if (prefs) {
              this.applySavedPreferences(prefs);
              this.giftState.clearPrefillPreferences();
            }
            this.persistenceReady = true;
            return EMPTY;
          }

          this.restoreProgressFromStorage();
          this.persistenceReady = true;
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  applySavedPreferences(prefs: GiftPreferences): void {
    const knownRelationships = new Set(this.relationshipGroups.flatMap((g) => g.options));
    const rawRel = (prefs.relationship || '').trim();
    const isKnown = rawRel !== '' && knownRelationships.has(rawRel);
    const resolvedRel = isKnown ? rawRel : rawRel ? 'Other' : null;
    this.customRelationship.set(!isKnown && rawRel ? rawRel : '');

    this.form.patchValue({
      recipientName: prefs.recipientName ?? '',
      age: prefs.age ?? null,
      ageGroup: prefs.ageGroup ?? null,
      gender: prefs.gender ?? null,
      relationship: resolvedRel,
      interests: [...(prefs.interests || [])],
      subInterests: [...(prefs.subInterests || [])],
      personality: [...(prefs.personality || [])],
      occasion: prefs.occasion || 'Birthday',
      romanticIntent: Boolean(prefs.romanticIntent),
      minBudget: Number(prefs.minBudget ?? 500),
      maxBudget: Number(prefs.maxBudget ?? 8000),
      notes: prefs.notes ?? '',
      allowBroaderSuggestions: Boolean(prefs.allowBroaderSuggestions),
    });

    if (prefs.ageGroup) {
      this.form.controls.ageGroup.setValue(prefs.ageGroup);
    }

    this.currentStep.set(1);
    this.stepError.set('');
  }

  readonly briefHeading = computed(() => {
    const name = this.formValues().recipientName?.trim();
    return name || 'Your recipient';
  });

  readonly briefRelationship = computed(() => {
    const rel = this.formValues().relationship;
    if (rel === 'Other') {
      const custom = this.customRelationship().trim();
      return custom || 'Other';
    }
    return rel || 'Not specified';
  });

  readonly briefAgeGroup = computed(() => {
    const groupVal = this.formValues().ageGroup;
    const match = this.ageGroups.find((g) => g.value === groupVal);
    if (!match) return 'Not specified';
    const exactAge = this.formValues().age;
    return exactAge ? `${match.label} (${exactAge} yrs)` : match.label;
  });

  readonly briefGender = computed(() => this.formValues().gender || 'Not specified');

  // Adult couples' gifts need an exact age of 21+ and one of these four relationships.
  // The backend enforces this; the hint only explains why the optional age matters.
  readonly showAdultPicksHint = computed(() => {
    const relationship = this.formValues().relationship;
    return (
      relationship === 'Boyfriend' ||
      relationship === 'Girlfriend' ||
      relationship === 'Husband' ||
      relationship === 'Wife'
    );
  });

  readonly briefInterests = computed(() => this.formatBriefList(this.selectedInterests()));

  readonly briefPersonality = computed(() => this.formatBriefList(this.selectedPersonality()));

  readonly briefOccasion = computed(() => this.formValues().occasion || 'Not specified');

  readonly briefBudget = computed(() => {
    const minVal = Number(this.formValues().minBudget ?? 0);
    const maxVal = Number(this.formValues().maxBudget ?? 0);
    const cur = this.currencyService.selectedCurrency();
    return `${this.currencyService.format(minVal, cur)}–${this.currencyService.format(maxVal, cur)}`;
  });

  private formatBriefList(items: string[]): string {
    if (items.length === 0) return 'Not selected';
    if (items.length <= 2) return items.join(', ');
    return `${items.slice(0, 2).join(', ')} +${items.length - 2} more`;
  }

  readonly filteredRelationshipGroups = computed(() => {
    const q = this.relationshipQuery().trim().toLowerCase();
    const gender = this.formValues().gender;

    return this.relationshipGroups
      .map((g) => ({
        group: g.group,
        options: g.options.filter((opt) => {
          if (!this.isRelationshipVisibleForGender(opt, gender)) return false;
          return !q || opt.toLowerCase().includes(q);
        }),
      }))
      .filter((g) => g.options.length > 0);
  });

  private isRelationshipVisibleForGender(
    rel: string,
    gender: RecipientGender | null | undefined
  ): boolean {
    if (gender === 'Female') return !this.maleOnlyRelationships.has(rel);
    if (gender === 'Male') return !this.femaleOnlyRelationships.has(rel);
    return true;
  }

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

  goToCompletedStep(step: number): void {
    if (step <= this.currentStep()) {
      const stepChanged = step !== this.currentStep();
      this.stepError.set('');
      this.currentStep.set(step);
      if (stepChanged) {
        this.scrollToTopAfterRender();
      }
    }
  }

  selectAgeGroup(groupValue: AgeGroup): void {
    this.stepError.set('');
    this.form.controls.ageGroup.setValue(groupValue);
    const exactAge = this.form.controls.age.value;
    if (exactAge !== null && exactAge !== undefined && String(exactAge).trim() !== '') {
      const parsed = Number(exactAge);
      const selectedGroup = this.ageGroups.find((g) => g.value === groupValue);
      if (selectedGroup && Number.isFinite(parsed) && (parsed < selectedGroup.min || parsed > selectedGroup.max)) {
        this.form.controls.age.setValue(null);
      }
    }
  }

  selectGender(option: RecipientGender): void {
    this.stepError.set('');
    this.form.controls.gender.setValue(option);
    const currentRel = this.form.controls.relationship.value;
    if (currentRel && !this.isRelationshipVisibleForGender(currentRel, option)) {
      this.form.controls.relationship.setValue(null);
      this.customRelationship.set('');
    }
  }

  selectRelationship(rel: string): void {
    this.stepError.set('');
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

  resetQuiz(): void {
    this.form.reset();
    this.customRelationship.set('');
    this.stepError.set('');
    this.currentStep.set(1);
    this.toast.info('Quiz reset.');
  }

  onFormEnter(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (target?.tagName === 'TEXTAREA' || target?.tagName === 'BUTTON') return;
    if (this.currentStep() < 4) {
      event.preventDefault();
      this.nextStep();
    }
  }

  nextStep(): void {
    this.stepError.set('');
    const step = this.currentStep();

    if (step === 1 && this.form.controls.age.invalid) {
      this.stepError.set('Please enter a valid age between 1 and 120, or leave Exact Age blank.');
      return;
    }
    if (step === 1 && !this.form.controls.ageGroup.value) {
      this.stepError.set("Please select the recipient's age group to continue.");
      return;
    }
    if (step === 1 && !this.form.controls.gender.value) {
      this.stepError.set("Please select the recipient's gender to continue.");
      return;
    }
    if (step === 1 && !this.form.controls.relationship.value) {
      this.stepError.set('Please select your relationship with the recipient to continue.');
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

    const next = Math.min(4, step + 1);
    if (next !== step) {
      this.currentStep.set(next);
      this.scrollToTopAfterRender();
    }
  }

  prevStep(): void {
    this.stepError.set('');
    const step = this.currentStep();
    const prev = Math.max(1, step - 1);
    if (prev !== step) {
      this.currentStep.set(prev);
      this.scrollToTopAfterRender();
    }
  }

  private scrollToTopAfterRender(): void {
    afterNextRender(
      () => {
        if (typeof window !== 'undefined') {
          try {
            window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
          } catch {
            window.scrollTo(0, 0);
          }
        }
        if (typeof document !== 'undefined') {
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        }
        let parent = this.elementRef.nativeElement.parentElement;
        while (parent) {
          if (parent.scrollTop > 0) {
            parent.scrollTop = 0;
          }
          parent = parent.parentElement;
        }
      },
      { injector: this.injector }
    );
  }

  async onSubmit(): Promise<void> {
    this.stepError.set('');
    const raw = this.form.getRawValue();
    if (!raw.ageGroup) {
      this.stepError.set("Please select the recipient's age group.");
      return;
    }
    if (!raw.gender) {
      this.stepError.set("Please select the recipient's gender.");
      return;
    }
    if (!raw.relationship) {
      this.stepError.set('Please select your relationship with the recipient.');
      return;
    }
    const minB = this.currencyService.convertToInr(Number(raw.minBudget ?? 0));
    const maxB = this.currencyService.convertToInr(Number(raw.maxBudget ?? 0));

    if (maxB < minB || maxB <= 0) {
      this.stepError.set('Maximum budget must be positive and at least equal to minimum budget.');
      return;
    }

    const resolvedRelationship =
      raw.relationship === 'Other' && this.customRelationship().trim().length >= 2
        ? this.customRelationship().trim()
        : raw.relationship || 'Friend';

    this.saveRecentQuiz({
      label: `${resolvedRelationship} · ${raw.occasion || 'Gift'}`,
      relationship: resolvedRelationship,
      occasion: raw.occasion || 'Birthday',
      ageGroup: raw.ageGroup || 'young_adults',
      gender: raw.gender || 'other',
      personality: [...(raw.personality || [])],
      interests: [...(raw.interests || [])],
      minBudget: Number(raw.minBudget ?? 500),
      maxBudget: Number(raw.maxBudget ?? 3000),
    });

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
      romanticIntent: Boolean(raw.romanticIntent),
      minBudget: minB,
      maxBudget: maxB,
      notes: raw.notes?.trim() || '',
      allowBroaderSuggestions: Boolean(raw.allowBroaderSuggestions),
    };

    this.submitting.set(true);
    this.scrollToTopAfterRender();
    try {
      const result = await firstValueFrom(this.api.recommendGifts(payload));
      this.clearSavedProgress();
      this.giftState.setResult(result);
      const usedFallback = (result.groupedRecommendations || []).some((g) => g.kind === 'fallback');
      this.toast.success(
        usedFallback
          ? `No exact interest matches, so we found ${result.recommendations.length} closest verified alternatives.`
          : `Found ${result.recommendations.length} personalized gift matches!`
      );
      await this.router.navigate(
        ['/recommendations'],
        result.searchId ? { queryParams: { searchId: result.searchId } } : undefined
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch gift recommendations.';
      this.stepError.set(msg);
      this.toast.error(msg);
    } finally {
      this.submitting.set(false);
    }
  }

  private saveProgressToStorage(
    step: number,
    values: ReturnType<typeof this.formValues>,
    customRel: string
  ): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const payload: SavedQuizProgress = {
        version: 1,
        currentStep: Math.min(4, Math.max(1, Math.trunc(step))),
        recipientName: values.recipientName ?? '',
        age: values.age ?? null,
        ageGroup: values.ageGroup ?? null,
        gender: values.gender ?? null,
        relationship: values.relationship ?? null,
        customRelationship: customRel,
        interests: [...(values.interests || [])],
        subInterests: [...(values.subInterests || [])],
        personality: [...(values.personality || [])],
        occasion: values.occasion || 'Birthday',
        minBudget: Number(values.minBudget ?? 500),
        maxBudget: Number(values.maxBudget ?? 8000),
        notes: values.notes ?? '',
        allowBroaderSuggestions: Boolean(values.allowBroaderSuggestions),
      };
      window.localStorage?.setItem(QUIZ_PROGRESS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or security errors
    }
  }

  private restoreProgressFromStorage(): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const raw = window.localStorage?.getItem(QUIZ_PROGRESS_STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Partial<SavedQuizProgress> | null;
      if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
        return;
      }
      if (
        typeof parsed.currentStep !== 'number' ||
        !Number.isInteger(parsed.currentStep) ||
        parsed.currentStep < 1 ||
        parsed.currentStep > 4
      ) {
        return;
      }

      const validAgeGroups = new Set<AgeGroup>(this.ageGroups.map((g) => g.value));
      const ageGroup =
        parsed.ageGroup && validAgeGroups.has(parsed.ageGroup) ? parsed.ageGroup : null;
      const gender =
        parsed.gender && this.genderOptions.includes(parsed.gender) ? parsed.gender : null;
      const age =
        typeof parsed.age === 'number' && Number.isFinite(parsed.age) && parsed.age >= 1 && parsed.age <= 120
          ? parsed.age
          : null;
      const interests = Array.isArray(parsed.interests)
        ? parsed.interests.filter((item): item is string => typeof item === 'string')
        : [];
      const subInterests = Array.isArray(parsed.subInterests)
        ? parsed.subInterests.filter((item): item is string => typeof item === 'string')
        : [];
      const personality = Array.isArray(parsed.personality)
        ? parsed.personality.filter((item): item is string => typeof item === 'string')
        : [];

      this.customRelationship.set(
        typeof parsed.customRelationship === 'string' ? parsed.customRelationship : ''
      );

      this.form.patchValue({
        recipientName: typeof parsed.recipientName === 'string' ? parsed.recipientName : '',
        age,
        ageGroup,
        gender,
        relationship: typeof parsed.relationship === 'string' ? parsed.relationship : null,
        interests,
        subInterests,
        personality,
        occasion:
          typeof parsed.occasion === 'string' && parsed.occasion.trim()
            ? parsed.occasion
            : 'Birthday',
        minBudget:
          typeof parsed.minBudget === 'number' && Number.isFinite(parsed.minBudget)
            ? parsed.minBudget
            : 500,
        maxBudget:
          typeof parsed.maxBudget === 'number' && Number.isFinite(parsed.maxBudget)
            ? parsed.maxBudget
            : 8000,
        notes: typeof parsed.notes === 'string' ? parsed.notes : '',
        allowBroaderSuggestions: Boolean(parsed.allowBroaderSuggestions),
      });

      if (ageGroup) {
        this.form.controls.ageGroup.setValue(ageGroup);
      }

      this.currentStep.set(parsed.currentStep);
      this.stepError.set('');
    } catch {
      // Ignore malformed JSON or inaccessible localStorage
    }
  }

  private clearSavedProgress(): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage?.removeItem(QUIZ_PROGRESS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}