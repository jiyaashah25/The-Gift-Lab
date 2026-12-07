import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Occasion } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';

type OccasionFilter = 'all' | 'upcoming' | 'past';

@Component({
  selector: 'app-occasions',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ConfirmDialogComponent],
  template: `
    <div class="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p class="text-xs font-semibold tracking-wider text-[#3d6b52] uppercase">Occasion Calendar</p>
          <h1 class="mt-1 font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
            Occasions &amp; Reminders
          </h1>
          <p class="mt-1 text-sm text-[#453f3a]">
            Save important dates so our scheduled reminder system alerts you before it’s too late.
          </p>
        </div>
        <button
          type="button"
          (click)="toggleForm()"
          class="min-h-[44px] w-full shrink-0 rounded-xl bg-[#df5b33] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#c84520] sm:w-auto"
        >
          {{ showForm() ? 'Close Form' : '+ Add Occasion' }}
        </button>
      </div>

      @if (errorMsg()) {
        <div class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f1b8ad] bg-[#fdf2f0] p-4 text-sm text-[#8c2718]">
          <span>{{ errorMsg() }}</span>
          <button
            type="button"
            (click)="loadOccasions()"
            class="min-h-[40px] rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#8c2718] shadow-xs"
          >
            Retry
          </button>
        </div>
      }

      @if (showForm()) {
        <form
          [formGroup]="form"
          (ngSubmit)="onSaveOccasion()"
          class="mt-6 rounded-2xl border border-[#e8e2da] bg-white p-6 shadow-xs"
        >
          <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">
            {{ editingId() ? 'Edit Occasion' : 'Add Important Occasion' }}
          </h2>
          <div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Recipient Name *</label>
              <input
                type="text"
                formControlName="recipientName"
                placeholder="e.g. Mom"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Occasion Type *</label>
              <select
                formControlName="occasionType"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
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
              <label class="block text-xs font-semibold text-[#453f3a]">Date *</label>
              <input
                type="date"
                formControlName="occasionDate"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Remind Days Before</label>
              <input
                type="number"
                min="0"
                max="30"
                formControlName="remindDaysBefore"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
            <div class="flex items-center gap-2 pt-1 sm:pt-5">
              <input
                id="remEnabled"
                type="checkbox"
                formControlName="reminderEnabled"
                class="h-4 w-4 accent-[#3d6b52]"
              />
              <label for="remEnabled" class="text-xs font-semibold text-[#453f3a]">
                Enable scheduled reminder
              </label>
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Notes</label>
              <input
                type="text"
                formControlName="notes"
                placeholder="Gift ideas or preferences"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div class="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              (click)="resetForm()"
              class="min-h-[44px] w-full rounded-xl border border-[#dfd7cd] px-4 py-2 text-sm font-medium text-[#453f3a] sm:w-auto"
            >
              Cancel
            </button>
            <button
              type="submit"
              [disabled]="saving()"
              class="min-h-[44px] w-full rounded-xl bg-[#3d6b52] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2f5440] sm:w-auto"
            >
              {{ saving() ? 'Saving...' : editingId() ? 'Update Occasion' : 'Save Occasion' }}
            </button>
          </div>
        </form>
      }

      @if (!loading() && occasions().length > 0) {
        <div class="mt-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="statusFilter.set('all')"
            class="rounded-full px-4 py-1.5 text-xs font-semibold transition"
            [class]="
              statusFilter() === 'all'
                ? 'bg-[#1a1816] text-white'
                : 'border border-[#e8e2da] bg-white text-[#453f3a]'
            "
          >
            All ({{ occasions().length }})
          </button>
          <button
            type="button"
            (click)="statusFilter.set('upcoming')"
            class="rounded-full px-4 py-1.5 text-xs font-semibold transition"
            [class]="
              statusFilter() === 'upcoming'
                ? 'bg-[#3d6b52] text-white'
                : 'border border-[#e8e2da] bg-white text-[#453f3a]'
            "
          >
            Upcoming
          </button>
          <button
            type="button"
            (click)="statusFilter.set('past')"
            class="rounded-full px-4 py-1.5 text-xs font-semibold transition"
            [class]="
              statusFilter() === 'past'
                ? 'bg-[#786f67] text-white'
                : 'border border-[#e8e2da] bg-white text-[#453f3a]'
            "
          >
            Past
          </button>
        </div>
      }

      @if (loading()) {
        <div class="mt-8 space-y-3">
          @for (n of [1, 2, 3]; track n) {
            <div class="h-24 animate-pulse rounded-2xl border border-[#e8e2da] bg-white"></div>
          }
        </div>
      } @else if (occasions().length === 0 && !errorMsg()) {
        <div class="mt-8 rounded-3xl border border-[#e8e2da] bg-white p-12 text-center">
          <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">No occasions tracked yet</h2>
          <p class="mt-2 text-sm text-[#453f3a]">
            Add your first birthday, anniversary, or festival to keep reminders organized.
          </p>
        </div>
      } @else if (filteredOccasions().length === 0) {
        <div class="mt-8 rounded-3xl border border-[#e8e2da] bg-white p-10 text-center">
          <p class="text-sm text-[#453f3a]">No occasions match the selected filter.</p>
        </div>
      } @else {
        <div class="mt-6 grid gap-4 md:grid-cols-2">
          @for (occ of filteredOccasions(); track occ.id) {
            <article class="flex flex-col justify-between rounded-2xl border border-[#e8e2da] bg-white p-5">
              <div>
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="rounded-full bg-[#fdf5f2] px-2.5 py-0.5 text-[11px] font-semibold text-[#a53517]">
                        {{ occ.occasionType }}
                      </span>
                      <span
                        class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        [class]="
                          occStatus(occ.occasionDate).isPast
                            ? 'bg-[#f2ece4] text-[#786f67]'
                            : 'bg-[#f3f7f4] text-[#3d6b52]'
                        "
                      >
                        {{ occStatus(occ.occasionDate).label }}
                      </span>
                    </div>
                    <h3 class="mt-2 font-['Fraunces'] text-xl font-semibold text-[#1a1816]">
                      {{ occ.recipientName }}
                    </h3>
                  </div>
                  <span class="text-xs font-semibold text-[#3d6b52]">{{ occ.occasionDate }}</span>
                </div>
                @if (occ.notes) {
                  <p class="mt-2 text-sm text-[#453f3a]">{{ occ.notes }}</p>
                }
                <p class="mt-2 text-xs text-[#786f67]">
                  {{ occ.reminderEnabled ? 'Reminder ' + occ.remindDaysBefore + ' day(s) before' : 'Reminders paused' }}
                </p>
              </div>

              <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-[#f0eae1] pt-3">
                <a
                  routerLink="/quiz"
                  class="inline-flex min-h-[38px] items-center rounded-lg bg-[#fdf5f2] px-3 py-1.5 text-xs font-semibold text-[#a53517]"
                >
                  Find Gift →
                </a>
                <button
                  type="button"
                  (click)="onEdit(occ)"
                  class="min-h-[38px] rounded-lg border border-[#dfd7cd] px-3 py-1.5 text-xs font-medium text-[#453f3a]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  (click)="confirmDeleteId.set(occ.id)"
                  class="min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium text-[#8c2718] hover:bg-[#fdf2f0]"
                >
                  Delete
                </button>
              </div>
            </article>
          }
        </div>
      }

      <app-confirm-dialog
        [open]="confirmDeleteId() !== null"
        title="Delete Occasion?"
        message="This occasion and its reminder preference will be removed."
        confirmLabel="Delete"
        (confirmed)="onConfirmDelete()"
        (cancelled)="confirmDeleteId.set(null)"
      />
    </div>
  `,
})
export class OccasionsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly showForm = signal(false);
  readonly errorMsg = signal('');
  readonly editingId = signal<string | null>(null);
  readonly confirmDeleteId = signal<string | null>(null);
  readonly occasions = signal<Occasion[]>([]);
  readonly statusFilter = signal<OccasionFilter>('all');

  readonly filteredOccasions = computed(() => {
    const filter = this.statusFilter();
    const list = this.occasions();
    if (filter === 'all') return list;
    return list.filter((occ) => {
      const isPast = this.occStatus(occ.occasionDate).isPast;
      return filter === 'past' ? isPast : !isPast;
    });
  });

  readonly form = this.fb.nonNullable.group({
    recipientName: ['', Validators.required],
    occasionType: ['Birthday', Validators.required],
    occasionDate: ['', Validators.required],
    reminderEnabled: [true],
    remindDaysBefore: [7, [Validators.min(0), Validators.max(30)]],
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

  occStatus(dateStr: string): { isPast: boolean; label: string } {
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    if (!dateStr) return { isPast: false, label: 'Scheduled' };
    if (dateStr < todayIso) return { isPast: true, label: 'Past' };
    if (dateStr === todayIso) return { isPast: false, label: 'Today!' };
    const diffMs = new Date(`${dateStr}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime();
    const days = Math.round(diffMs / (1000 * 60 * 60 * 24));
    return { isPast: false, label: `In ${days} day${days === 1 ? '' : 's'}` };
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
    this.form.patchValue({
      recipientName: occ.recipientName,
      occasionType: occ.occasionType,
      occasionDate: occ.occasionDate,
      reminderEnabled: occ.reminderEnabled,
      remindDaysBefore: occ.remindDaysBefore,
      notes: occ.notes || '',
    });
    this.showForm.set(true);
  }

  resetForm(): void {
    this.editingId.set(null);
    this.showForm.set(false);
    this.form.reset({
      occasionType: 'Birthday',
      reminderEnabled: true,
      remindDaysBefore: 7,
      notes: '',
    });
  }

  async onSaveOccasion(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const val = this.form.getRawValue();

    try {
      if (this.editingId()) {
        const updated = await firstValueFrom(this.api.updateOccasion(this.editingId()!, val));
        this.occasions.update((list) =>
          list.map((o) => (o.id === updated.id ? updated : o)).sort((a, b) => a.occasionDate.localeCompare(b.occasionDate))
        );
        this.toast.success('Occasion updated!');
      } else {
        const created = await firstValueFrom(this.api.createOccasion(val));
        this.occasions.update((list) =>
          [...list, created].sort((a, b) => a.occasionDate.localeCompare(b.occasionDate))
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
