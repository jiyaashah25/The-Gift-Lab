import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Occasion } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';

type OccasionFilter = 'all' | 'upcoming' | 'past';

interface ReminderOption {
  offsetDays: number;
  label: string;
  shortLabel: string;
}

const REMINDER_OPTIONS: ReminderOption[] = [
  { offsetDays: 7, label: '7 days before', shortLabel: '7d before' },
  { offsetDays: 3, label: '3 days before', shortLabel: '3d before' },
  { offsetDays: 1, label: '1 day before', shortLabel: '1d before' },
  { offsetDays: 0, label: 'On the occasion day', shortLabel: 'Day of' },
];

const RECURRING_TYPES = new Set(['birthday', 'anniversary']);

function getTodayInKolkata(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function buildYearOccurrence(year: number, month: number, day: number): string {
  const clampedDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

@Component({
  selector: 'app-occasions',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ConfirmDialogComponent],
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      .occ-heading {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }
    `,
  ],
  template: `
    <div class="overflow-x-hidden bg-[#F8F3EC] text-[#35251F]">
      <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <!-- Editorial Header -->
        <header class="border-b border-[#B99B83]/45 pb-8">
          <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div class="min-w-0">
              <p class="text-[11px] font-medium tracking-[0.22em] text-[#795747] uppercase">
                The Gift Lab · Occasion Calendar
              </p>
              <h1 class="occ-heading mt-2.5 font-['Fraunces'] text-3xl leading-[1.1] font-normal text-[#35251F] sm:text-4xl lg:text-5xl">
                Every Occasion Deserves a Little Magic
              </h1>
              <p class="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                Keep track of special dates and never miss an opportunity to make someone smile.
              </p>
            </div>

            <div class="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
              <button
                type="button"
                (click)="toggleForm()"
                class="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] bg-[#35251F] px-6 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98] sm:w-auto"
              >
                @if (showForm()) {
                  <span>Close Form</span>
                } @else {
                  <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
                    <path d="M8 3.75v8.5M3.75 8h8.5" />
                  </svg>
                  <span class="sr-only">+{{ ' ' }}</span><span>Add Occasion</span>
                }
              </button>
              <a
                routerLink="/dashboard"
                class="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
              >
                Dashboard →
              </a>
            </div>
          </div>

          @if (!loading() && occasions().length > 0) {
            <dl class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div class="border border-[#B99B83]/45 bg-[#FFFFFF] px-4 py-3.5">
                <dt class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Saved Occasions
                </dt>
                <dd class="occ-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  {{ occasions().length }}
                </dd>
              </div>
              <div class="border border-[#B99B83]/45 bg-[#FFFFFF] px-4 py-3.5">
                <dt class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Upcoming
                </dt>
                <dd class="occ-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  {{ upcomingCount() }}
                </dd>
              </div>
              <div class="border border-[#B99B83]/45 bg-[#FFFFFF] px-4 py-3.5">
                <dt class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Reminders Active
                </dt>
                <dd class="occ-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  {{ activeRemindersCount() }}
                </dd>
              </div>
              <div class="border border-[#B99B83]/45 bg-[#E9DCCE]/70 px-4 py-3.5">
                <dt class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Next Celebration
                </dt>
                <dd class="occ-heading mt-1 truncate font-['Fraunces'] text-xl font-normal text-[#35251F]">
                  {{ nextCelebrationLabel() }}
                </dd>
              </div>
            </dl>
          }
        </header>

        @if (errorMsg()) {
          <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border border-[#795747] bg-[#FFFFFF] p-4 text-sm text-[#35251F]">
            <span>{{ errorMsg() }}</span>
            <button
              type="button"
              (click)="loadOccasions()"
              class="min-h-[44px] rounded-[2px] bg-[#35251F] px-4 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747]"
            >
              Retry
            </button>
          </div>
        }

        <!-- Add / Edit Occasion Form -->
        @if (showForm()) {
          <form
            [formGroup]="form"
            (ngSubmit)="onSaveOccasion()"
            class="mt-6 border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E9DCCE] pb-4">
              <div>
                <p class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  {{ editingId() ? 'Update Saved Date' : 'New Reminder Entry' }}
                </p>
                <h2 class="occ-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  {{ editingId() ? 'Edit Occasion' : 'Add Important Occasion' }}
                </h2>
              </div>
              <button
                type="button"
                (click)="resetForm()"
                class="text-xs font-medium text-[#795747] hover:text-[#35251F]"
              >
                Cancel
              </button>
            </div>

            <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  for="occ-recipient"
                  class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                >
                  Person Name *
                </label>
                <input
                  id="occ-recipient"
                  type="text"
                  formControlName="recipientName"
                  placeholder="e.g. Mom"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
                @if (form.controls.recipientName.touched && form.controls.recipientName.invalid) {
                  <p class="mt-1 text-xs text-[#795747]">Please enter a person name.</p>
                }
              </div>

              <div>
                <label
                  for="occ-type"
                  class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                >
                  Occasion Name *
                </label>
                <select
                  id="occ-type"
                  formControlName="occasionType"
                  (change)="onOccasionTypeChange()"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                >
                  <option value="Birthday">Birthday</option>
                  <option value="Anniversary">Anniversary</option>
                  <option value="Graduation">Graduation</option>
                  <option value="Wedding">Wedding</option>
                  <option value="Valentine's Day">Valentine's Day</option>
                  <option value="Friendship Day">Friendship Day</option>
                  <option value="Festivals">Festivals</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label
                  for="occ-date"
                  class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                >
                  Occasion Date *
                </label>
                <input
                  id="occ-date"
                  type="date"
                  formControlName="occasionDate"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
                @if (form.controls.occasionDate.touched && form.controls.occasionDate.invalid) {
                  <p class="mt-1 text-xs text-[#795747]">Please select a date.</p>
                }
              </div>

              <div class="sm:col-span-2">
                <label
                  for="occ-notes"
                  class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                >
                  Notes
                </label>
                <input
                  id="occ-notes"
                  type="text"
                  formControlName="notes"
                  placeholder="Gift ideas or preferences"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
              </div>

              <div class="flex flex-col justify-end pt-1">
                <label class="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 border border-[#E9DCCE] bg-[#F8F3EC]/70 px-3.5 py-2 text-xs font-medium text-[#35251F]">
                  <input
                    type="checkbox"
                    formControlName="isRecurring"
                    (change)="recurringManuallyTouched = true"
                    class="h-4 w-4 accent-[#35251F]"
                  />
                  <span>Repeat annually (birthdays &amp; anniversaries)</span>
                </label>
              </div>
            </div>

            <div class="mt-6 border-t border-[#E9DCCE] pt-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#35251F]">
                  <input
                    id="remEnabled"
                    type="checkbox"
                    formControlName="reminderEnabled"
                    class="h-4 w-4 accent-[#35251F]"
                  />
                  <span>Send email reminders to my registered address (Asia/Kolkata schedule)</span>
                </label>
                <span class="text-[11px] text-[#795747]">Select one or more timings</span>
              </div>

              @if (form.controls.reminderEnabled.value) {
                <div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  @for (opt of reminderOptions; track opt.offsetDays) {
                    <button
                      type="button"
                      (click)="toggleOffset(opt.offsetDays)"
                      [attr.aria-pressed]="isOffsetSelected(opt.offsetDays)"
                      class="flex min-h-[44px] items-center justify-center rounded-[2px] border px-3 py-2 text-xs font-medium transition"
                      [class]="
                        isOffsetSelected(opt.offsetDays)
                          ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]'
                          : 'border-[#B99B83]/60 bg-[#F8F3EC]/70 text-[#35251F] hover:border-[#35251F]'
                      "
                    >
                      {{ opt.label }}
                    </button>
                  }
                </div>
                @if (selectedOffsets().length === 0) {
                  <p class="mt-2.5 text-xs font-medium text-[#795747]">
                    Choose at least one reminder timing or uncheck email reminders above.
                  </p>
                }
              }
            </div>

            <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                (click)="resetForm()"
                class="min-h-[44px] w-full rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                [disabled]="saving()"
                class="min-h-[44px] w-full rounded-[2px] bg-[#35251F] px-6 py-2.5 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-60 sm:w-auto"
              >
                {{ saving() ? 'Saving...' : editingId() ? 'Update Occasion' : 'Save Occasion' }}
              </button>
            </div>
          </form>
        }

        <!-- Filter Bar -->
        @if (!loading() && occasions().length > 0) {
          <div class="mt-7 flex flex-wrap items-center justify-between gap-3">
            <div class="flex w-full border border-[#B99B83]/50 bg-[#FFFFFF] p-1 sm:inline-flex sm:w-auto">
              <button
                type="button"
                (click)="statusFilter.set('all')"
                class="min-h-[44px] flex-1 rounded-[2px] px-2.5 py-1.5 text-xs font-medium transition sm:flex-none sm:px-4"
                [class]="
                  statusFilter() === 'all'
                    ? 'bg-[#35251F] text-[#FFFFFF]'
                    : 'text-[#795747] hover:text-[#35251F]'
                "
              >
                All ({{ occasions().length }})
              </button>
              <button
                type="button"
                (click)="statusFilter.set('upcoming')"
                class="min-h-[44px] flex-1 rounded-[2px] px-2.5 py-1.5 text-xs font-medium transition sm:flex-none sm:px-4"
                [class]="
                  statusFilter() === 'upcoming'
                    ? 'bg-[#35251F] text-[#FFFFFF]'
                    : 'text-[#795747] hover:text-[#35251F]'
                "
              >
                Upcoming ({{ upcomingCount() }})
              </button>
              <button
                type="button"
                (click)="statusFilter.set('past')"
                class="min-h-[44px] flex-1 rounded-[2px] px-2.5 py-1.5 text-xs font-medium transition sm:flex-none sm:px-4"
                [class]="
                  statusFilter() === 'past'
                    ? 'bg-[#35251F] text-[#FFFFFF]'
                    : 'text-[#795747] hover:text-[#35251F]'
                "
              >
                Past ({{ pastCount() }})
              </button>
            </div>

            <span class="text-xs text-[#795747]">Sorted by upcoming date (Asia/Kolkata)</span>
          </div>
        }

        @if (loading()) {
          <div
            class="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading saved occasions"
          >
            @for (n of [1, 2, 3]; track n) {
              <div class="h-52 animate-pulse border border-[#B99B83]/35 bg-[#FFFFFF] p-6">
                <div class="h-4 w-28 bg-[#E9DCCE]"></div>
                <div class="mt-4 h-6 w-2/3 bg-[#E9DCCE]/80"></div>
                <div class="mt-3 h-3.5 w-full bg-[#E9DCCE]/60"></div>
                <div class="mt-6 h-9 w-1/2 bg-[#E9DCCE]"></div>
              </div>
            }
          </div>
        } @else if (occasions().length === 0 && !errorMsg()) {
          <!-- Empty Occasions Editorial State -->
          <section class="mt-10 border border-[#B99B83]/45 bg-[#FFFFFF] p-6 sm:p-10 lg:p-14">
            <div class="mx-auto grid max-w-4xl items-center gap-8 md:grid-cols-12 md:gap-10">
              <div class="md:col-span-5">
                <div class="border border-[#B99B83]/40 bg-[#E9DCCE] p-4">
                  <div class="overflow-hidden bg-[#F8F3EC]">
                    <img
                      src="/assets/landing/curated-objects.jpg"
                      alt="Artisanal keepsake objects and wrapped parcels in warm cream and espresso tones"
                      class="aspect-[4/3] w-full object-cover object-center"
                    />
                  </div>
                </div>
              </div>

              <div class="text-center md:col-span-7 md:text-left">
                <p class="text-[11px] font-medium tracking-[0.22em] text-[#795747] uppercase">
                  Never Miss a Moment
                </p>
                <h2 class="occ-heading mt-3 font-['Fraunces'] text-2xl leading-[1.15] font-normal text-[#35251F] sm:text-3xl">
                  Your special dates deserve a place here!
                </h2>
                <p class="mt-3 text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                  Add birthdays, anniversaries and other special moments so you never forget them.
                </p>
                <div class="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center md:justify-start">
                  <button
                    type="button"
                    (click)="showForm.set(true)"
                    class="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[2px] bg-[#35251F] px-7 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
                  >
                    <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
                      <path d="M8 3.75v8.5M3.75 8h8.5" />
                    </svg>
                    <span class="sr-only">+{{ ' ' }}</span><span>Add Occasion</span>
                  </button>
                  <a
                    routerLink="/quiz"
                    class="inline-flex min-h-[44px] items-center justify-center border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
                  >
                    Explore Gift Ideas →
                  </a>
                </div>
              </div>
            </div>
          </section>
        } @else if (filteredOccasions().length === 0) {
          <div class="mt-8 border border-[#B99B83]/45 bg-[#FFFFFF] p-10 text-center">
            <p class="text-sm text-[#795747]">No occasions match the selected filter.</p>
            <button
              type="button"
              (click)="statusFilter.set('all')"
              class="mt-4 min-h-[44px] rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-4 py-2 text-xs font-medium text-[#35251F] hover:border-[#35251F]"
            >
              Show All Occasions
            </button>
          </div>
        } @else {
          <!-- Occasions Grid -->
          <div class="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3 auto-rows-fr">
            @for (occ of filteredOccasions(); track occ.id) {
              <article class="flex h-full flex-col justify-between border border-[#B99B83]/45 bg-[#FFFFFF] p-5 transition duration-200 hover:border-[#35251F] sm:p-6">
                <div>
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span
                        class="px-2.5 py-0.5 text-[10px] font-medium tracking-[0.14em] uppercase"
                        [class]="
                          occStatus(occ).isToday
                            ? 'bg-[#35251F] text-[#FFFFFF]'
                            : occStatus(occ).isPast
                              ? 'border border-[#B99B83]/45 bg-[#F8F3EC] text-[#795747]'
                              : 'border border-[#B99B83]/50 bg-[#E9DCCE] text-[#35251F]'
                        "
                      >
                        {{ occStatus(occ).label }}
                      </span>
                      <span class="border border-[#E9DCCE] bg-[#F8F3EC] px-2.5 py-0.5 text-[10px] font-medium tracking-[0.12em] text-[#795747] uppercase">
                        {{ occ.occasionType }}
                      </span>
                      @if (isOccasionRecurring(occ)) {
                        <span class="border border-[#B99B83]/40 bg-[#FFFFFF] px-2 py-0.5 text-[10px] font-medium text-[#795747]">
                          Annual
                        </span>
                      }
                    </div>
                  </div>

                  <h2 class="occ-heading mt-3 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                    {{ occ.recipientName }}
                  </h2>

                  <div class="mt-2 flex flex-wrap items-baseline justify-between gap-2 text-xs text-[#795747]">
                    <span>
                      Date:
                      <strong class="font-medium text-[#35251F]">{{ occStatus(occ).targetDate }}</strong>
                    </span>
                    @if (isOccasionRecurring(occ) && occStatus(occ).targetDate !== occ.occasionDate) {
                      <span class="text-[11px] text-[#795747]">Original: {{ occ.occasionDate }}</span>
                    }
                  </div>

                  @if (occ.notes) {
                    <p class="mt-3 border-l-2 border-[#B99B83]/60 pl-3 text-xs leading-relaxed text-[#795747]">
                      {{ occ.notes }}
                    </p>
                  }

                  <div class="mt-4 flex flex-wrap items-center gap-1.5">
                    @if (!occ.reminderEnabled) {
                      <span class="border border-[#E9DCCE] bg-[#F8F3EC] px-2.5 py-1 text-[11px] text-[#795747]">
                        Reminders paused
                      </span>
                    } @else {
                      @for (offset of getOccasionOffsets(occ); track offset) {
                        <span class="border border-[#B99B83]/45 bg-[#F8F3EC] px-2.5 py-0.5 text-[11px] font-medium text-[#35251F]">
                          {{ formatOffsetBadge(offset) }}
                        </span>
                      }
                    }
                  </div>
                </div>

                <div class="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E9DCCE] pt-4">
                  <a
                    routerLink="/quiz"
                    class="inline-flex min-h-[44px] items-center rounded-[2px] bg-[#E9DCCE]/70 px-3.5 py-1.5 text-xs font-medium text-[#35251F] transition hover:bg-[#E9DCCE]"
                  >
                    Find Gift →
                  </a>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      (click)="onEdit(occ)"
                      class="min-h-[44px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#35251F] transition hover:border-[#35251F]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      (click)="confirmDeleteId.set(occ.id)"
                      class="min-h-[44px] rounded-[2px] px-3 py-1.5 text-xs font-medium text-[#795747] transition hover:bg-[#E9DCCE]/60 hover:text-[#35251F]"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            }
          </div>
        }

        <app-confirm-dialog
          [open]="confirmDeleteId() !== null"
          title="Delete Occasion?"
          message="This occasion and its reminder preferences will be removed."
          confirmLabel="Delete"
          (confirmed)="onConfirmDelete()"
          (cancelled)="confirmDeleteId.set(null)"
        />
      </div>
    </div>
  `,
})
export class OccasionsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly reminderOptions = REMINDER_OPTIONS;

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly showForm = signal(false);
  readonly errorMsg = signal('');
  readonly editingId = signal<string | null>(null);
  readonly confirmDeleteId = signal<string | null>(null);
  readonly occasions = signal<Occasion[]>([]);
  readonly statusFilter = signal<OccasionFilter>('all');
  readonly selectedOffsets = signal<number[]>([7, 1, 0]);
  recurringManuallyTouched = false;

  readonly upcomingCount = computed(
    () => this.occasions().filter((o) => !this.occStatus(o).isPast).length
  );
  readonly pastCount = computed(
    () => this.occasions().filter((o) => this.occStatus(o).isPast).length
  );
  readonly activeRemindersCount = computed(
    () => this.occasions().filter((o) => o.reminderEnabled).length
  );
  readonly nextCelebrationLabel = computed(() => {
    const upcoming = this.occasions()
      .map((o) => this.occStatus(o))
      .filter((s) => !s.isPast)
      .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
    if (upcoming.length === 0) return 'None scheduled';
    return upcoming[0].label;
  });

  readonly filteredOccasions = computed(() => {
    const filter = this.statusFilter();
    const list = this.occasions();
    if (filter === 'all') return list;
    return list.filter((occ) => {
      const isPast = this.occStatus(occ).isPast;
      return filter === 'past' ? isPast : !isPast;
    });
  });

  readonly form = this.fb.nonNullable.group({
    recipientName: ['', Validators.required],
    occasionType: ['Birthday', Validators.required],
    occasionDate: ['', Validators.required],
    reminderEnabled: [true],
    isRecurring: [true],
    notes: [''],
  });

  ngOnInit(): void {
    this.loadOccasions();
  }

  loadOccasions(): void {
    this.loading.set(true);
    this.errorMsg.set('');
    this.api.getOccasions().subscribe({
      next: (list) => {
        this.occasions.set(list);
        this.loading.set(false);
      },
      error: (err) => {
        const msg = err instanceof Error ? err.message : 'Failed to load occasions.';
        this.errorMsg.set(msg);
        this.toast.error(msg);
        this.loading.set(false);
      },
    });
  }

  isOccasionRecurring(occ: Occasion): boolean {
    if (typeof occ.isRecurring === 'boolean') return occ.isRecurring;
    return RECURRING_TYPES.has((occ.occasionType || '').trim().toLowerCase());
  }

  getOccasionOffsets(occ: Occasion): number[] {
    if (Array.isArray(occ.reminderOffsets) && occ.reminderOffsets.length > 0) {
      return [...new Set(occ.reminderOffsets)].sort((a, b) => b - a);
    }
    if (typeof occ.remindDaysBefore === 'number') {
      return [occ.remindDaysBefore];
    }
    return [7];
  }

  formatOffsetBadge(offsetDays: number): string {
    const match = REMINDER_OPTIONS.find((opt) => opt.offsetDays === offsetDays);
    if (match) return match.shortLabel;
    return offsetDays === 0 ? 'Day of' : `${offsetDays}d before`;
  }

  occStatus(occ: Occasion): { isPast: boolean; isToday: boolean; label: string; targetDate: string } {
    const dateStr = occ.occasionDate;
    if (!dateStr) return { isPast: false, isToday: false, label: 'Scheduled', targetDate: '' };

    const todayIst = getTodayInKolkata();
    let targetDate = occ.nextOccurrenceDate || dateStr;

    if (!occ.nextOccurrenceDate && this.isOccasionRecurring(occ) && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [, mStr, dStr] = dateStr.split('-');
      const m = Number(mStr);
      const d = Number(dStr);
      const y = Number(todayIst.slice(0, 4));
      const candidate = buildYearOccurrence(y, m, d);
      targetDate = candidate >= todayIst ? candidate : buildYearOccurrence(y + 1, m, d);
    }

    if (targetDate < todayIst) return { isPast: true, isToday: false, label: 'Past', targetDate };
    if (targetDate === todayIst) return { isPast: false, isToday: true, label: 'Today!', targetDate };

    const [ty, tm, td] = targetDate.split('-').map(Number);
    const [by, bm, bd] = todayIst.split('-').map(Number);
    const diffMs = Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd);
    const days = Math.round(diffMs / (1000 * 60 * 60 * 24));
    return {
      isPast: false,
      isToday: false,
      label: days === 1 ? 'Tomorrow' : `In ${days} days`,
      targetDate,
    };
  }

  onOccasionTypeChange(): void {
    if (this.editingId() || this.recurringManuallyTouched) return;
    const typeVal = (this.form.controls.occasionType.value || '').trim().toLowerCase();
    this.form.controls.isRecurring.setValue(RECURRING_TYPES.has(typeVal));
  }

  isOffsetSelected(offsetDays: number): boolean {
    return this.selectedOffsets().includes(offsetDays);
  }

  toggleOffset(offsetDays: number): void {
    this.selectedOffsets.update((curr) =>
      curr.includes(offsetDays)
        ? curr.filter((d) => d !== offsetDays)
        : [...curr, offsetDays].sort((a, b) => b - a)
    );
  }

  toggleForm(): void {
    if (this.showForm()) {
      this.resetForm();
    } else {
      this.showForm.set(true);
    }
  }

  onEdit(occ: Occasion): void {
    this.editingId.set(occ.id);
    this.recurringManuallyTouched = true;
    this.selectedOffsets.set(this.getOccasionOffsets(occ));
    this.form.patchValue({
      recipientName: occ.recipientName,
      occasionType: occ.occasionType,
      occasionDate: occ.occasionDate,
      reminderEnabled: occ.reminderEnabled,
      isRecurring: this.isOccasionRecurring(occ),
      notes: occ.notes || '',
    });
    this.showForm.set(true);
  }

  resetForm(): void {
    this.editingId.set(null);
    this.showForm.set(false);
    this.recurringManuallyTouched = false;
    this.selectedOffsets.set([7, 1, 0]);
    this.form.reset({
      occasionType: 'Birthday',
      reminderEnabled: true,
      isRecurring: true,
      notes: '',
    });
  }

  async onSaveOccasion(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const offsets = raw.reminderEnabled ? [...this.selectedOffsets()].sort((a, b) => b - a) : [];
    if (raw.reminderEnabled && offsets.length === 0) {
      this.toast.error('Please select at least one reminder timing.');
      return;
    }

    this.saving.set(true);
    const payload = {
      recipientName: raw.recipientName,
      occasionType: raw.occasionType,
      occasionDate: raw.occasionDate,
      reminderEnabled: raw.reminderEnabled,
      reminderOffsets: raw.reminderEnabled ? offsets : this.selectedOffsets(),
      remindDaysBefore: offsets.length > 0 ? Math.max(...offsets) : 7,
      isRecurring: raw.isRecurring,
      notes: raw.notes,
    };

    try {
      if (this.editingId()) {
        const updated = await firstValueFrom(this.api.updateOccasion(this.editingId()!, payload));
        this.occasions.update((list) =>
          list
            .map((o) => (o.id === updated.id ? updated : o))
            .sort((a, b) =>
              (a.nextOccurrenceDate || a.occasionDate).localeCompare(b.nextOccurrenceDate || b.occasionDate)
            )
        );
        this.toast.success('Occasion updated!');
      } else {
        const created = await firstValueFrom(this.api.createOccasion(payload));
        this.occasions.update((list) =>
          [...list, created].sort((a, b) =>
            (a.nextOccurrenceDate || a.occasionDate).localeCompare(b.nextOccurrenceDate || b.occasionDate)
          )
        );
        this.toast.success('Occasion saved!');
      }
      this.resetForm();
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not save occasion.');
    } finally {
      this.saving.set(false);
    }
  }

  async onConfirmDelete(): Promise<void> {
    const id = this.confirmDeleteId();
    if (!id) return;
    this.confirmDeleteId.set(null);
    try {
      await firstValueFrom(this.api.deleteOccasion(id));
      this.occasions.update((list) => list.filter((o) => o.id !== id));
      this.toast.success('Occasion removed.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Failed to delete occasion.');
    }
  }
}
