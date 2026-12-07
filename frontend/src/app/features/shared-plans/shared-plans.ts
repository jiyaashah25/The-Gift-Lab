import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SharedPlan } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-shared-plans',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ConfirmDialogComponent],
  template: `
    <div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p class="text-xs font-semibold tracking-wider text-[#3d6b52] uppercase">Group Gifting</p>
          <h1 class="mt-1 font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">Shared Gift Planner</h1>
          <p class="mt-1 text-sm text-[#453f3a]">
            Create collaborative gift plans and invite friends via shareable link or email.
          </p>
        </div>
        <button
          type="button"
          (click)="showCreateForm.set(!showCreateForm())"
          class="min-h-[44px] w-full shrink-0 rounded-xl bg-[#df5b33] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#c84520] sm:w-auto"
        >
          {{ showCreateForm() ? 'Close Form' : '+ Create Gift Plan' }}
        </button>
      </div>

      @if (inviteError()) {
        <div class="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#f1b8ad] bg-[#fdf2f0] p-5 text-sm text-[#8c2718]">
          <div>
            <p class="font-semibold">Shared plan link could not be opened</p>
            <p class="mt-1 text-xs">{{ inviteError() }}</p>
          </div>
          <a
            routerLink="/plans"
            class="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#8c2718] shadow-2xs"
          >
            View My Plans
          </a>
        </div>
      }

      @if (showCreateForm()) {
        <form
          [formGroup]="createForm"
          (ngSubmit)="onCreatePlan()"
          class="mt-6 rounded-2xl border border-[#e8e2da] bg-white p-6 shadow-xs"
        >
          <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">New Shared Gift Plan</h2>
          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Plan Title *</label>
              <input
                type="text"
                formControlName="title"
                placeholder="e.g. Ananya's 22nd Birthday Surprise"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Recipient Name *</label>
              <input
                type="text"
                formControlName="recipientName"
                placeholder="Ananya"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Occasion *</label>
              <input
                type="text"
                formControlName="occasion"
                placeholder="Birthday"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Target Date</label>
              <input
                type="date"
                formControlName="targetDate"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Budget Limit (₹)</label>
              <input
                type="number"
                formControlName="budgetLimit"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#453f3a]">Description</label>
              <input
                type="text"
                formControlName="description"
                placeholder="Group pooling ideas and splitting cost"
                class="mt-1 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <div class="mt-5 flex justify-end">
            <button
              type="submit"
              [disabled]="saving()"
              class="min-h-[44px] w-full rounded-xl bg-[#3d6b52] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2f5440] sm:w-auto"
            >
              {{ saving() ? 'Creating...' : 'Create Plan' }}
            </button>
          </div>
        </form>
      }

      @if (loading()) {
        <div class="mt-8 grid gap-6 lg:grid-cols-3">
          <div class="h-64 animate-pulse rounded-2xl border border-[#e8e2da] bg-white"></div>
          <div class="h-64 animate-pulse rounded-2xl border border-[#e8e2da] bg-white lg:col-span-2"></div>
        </div>
      } @else if (plans().length === 0) {
        <div class="mt-8 rounded-3xl border border-[#e8e2da] bg-white p-12 text-center">
          <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">No shared gift plans yet</h2>
          <p class="mt-2 text-sm text-[#453f3a]">
            Create a plan to brainstorm gifts with friends or open an invitation link shared with you.
          </p>
        </div>
      } @else {
        <div class="mt-8 grid gap-6 lg:grid-cols-12">
          <!-- Plan List -->
          <aside class="space-y-3 lg:col-span-4">
            @for (plan of plans(); track plan.id) {
              <button
                type="button"
                (click)="selectedPlan.set(plan)"
                class="w-full rounded-2xl border p-4 text-left transition"
                [class]="
                  selectedPlan()?.id === plan.id
                    ? 'border-[#df5b33] bg-[#fdf5f2]'
                    : 'border-[#e8e2da] bg-white hover:bg-[#faf8f5]'
                "
              >
                <div class="flex items-center justify-between gap-2">
                  <h3 class="font-['Fraunces'] text-base font-semibold text-[#1a1816]">{{ plan.title }}</h3>
                  <span class="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#3d6b52]">
                    {{ plan.ideas.length }} ideas
                  </span>
                </div>
                <p class="mt-1 text-xs text-[#453f3a]">
                  For {{ plan.recipientName }} • {{ plan.occasion }}
                </p>
                <p class="mt-1 text-[11px] text-[#786f67]">
                  {{ plan.ownerId === auth.user()?.uid ? 'Owner' : 'Collaborator' }}
                </p>
              </button>
            }
          </aside>

          <!-- Selected Plan Workspace -->
          @if (selectedPlan(); as plan) {
            <section class="rounded-3xl border border-[#e8e2da] bg-white p-5 sm:p-8 lg:col-span-8">
              <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[#f0eae1] pb-5">
                <div class="min-w-0">
                  <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816] sm:text-2xl">{{ plan.title }}</h2>
                  <p class="mt-1 text-sm text-[#453f3a]">
                    Recipient: <strong>{{ plan.recipientName }}</strong> • Occasion: {{ plan.occasion }}
                    @if (plan.budgetLimit > 0) {
                      • Budget: ₹{{ plan.budgetLimit }}
                    }
                  </p>
                  @if (plan.description) {
                    <p class="mt-1 text-xs text-[#786f67]">{{ plan.description }}</p>
                  }
                </div>

                <div class="flex w-full flex-wrap gap-2 sm:w-auto">
                  <button
                    type="button"
                    (click)="copyInviteLink(plan)"
                    class="min-h-[40px] flex-1 rounded-xl border border-[#b9d6c4] bg-[#f3f7f4] px-3.5 py-2 text-xs font-semibold text-[#224733] hover:bg-[#e5f0e8] sm:flex-none"
                  >
                    Copy Share Invite Link
                  </button>
                  @if (plan.ownerId === auth.user()?.uid) {
                    <button
                      type="button"
                      (click)="confirmDeletePlanId.set(plan.id)"
                      class="min-h-[40px] rounded-xl border border-[#f1b8ad] bg-[#fdf2f0] px-3.5 py-2 text-xs font-semibold text-[#8c2718]"
                    >
                      Delete Plan
                    </button>
                  }
                </div>
              </div>

              <!-- Collaborators & Email Invite -->
              <div class="mt-5 rounded-2xl bg-[#faf8f5] p-4">
                <p class="text-xs font-semibold text-[#453f3a]">
                  Members ({{ plan.collaborators.length + 1 }})
                </p>
                <div class="mt-2 flex flex-wrap gap-2">
                  <span class="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#1a1816]">
                    {{ plan.ownerName }} (Owner)
                  </span>
                  @for (c of plan.collaborators; track c.uid) {
                    <span class="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#3d6b52]">
                      {{ c.name || c.email }}
                    </span>
                  }
                </div>

                @if (plan.ownerId === auth.user()?.uid) {
                  <form [formGroup]="inviteForm" (ngSubmit)="onInviteCollaborator(plan.id)" class="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="email"
                      formControlName="email"
                      placeholder="Invite registered user by email..."
                      class="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[#dfd7cd] bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      class="min-h-[42px] shrink-0 rounded-xl bg-[#1a1816] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Invite
                    </button>
                  </form>
                }
              </div>

              <!-- Add Gift Idea Form -->
              <form [formGroup]="ideaForm" (ngSubmit)="onAddIdea(plan.id)" class="mt-6 rounded-2xl border border-[#eee7de] p-4">
                <p class="text-xs font-semibold text-[#1a1816]">Add a Gift Idea</p>
                <div class="mt-3 grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    formControlName="title"
                    placeholder="Gift idea title *"
                    class="rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3 py-2 text-sm"
                  />
                  <input
                    type="url"
                    formControlName="productUrl"
                    placeholder="Product URL (optional https://...)"
                    class="rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    formControlName="estimatedPrice"
                    placeholder="Est. Price in ₹ (optional)"
                    class="rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    formControlName="note"
                    placeholder="Short note for collaborators"
                    class="rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  class="mt-3 min-h-[42px] w-full rounded-xl bg-[#df5b33] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c84520] sm:w-auto"
                >
                  + Add Idea
                </button>
              </form>

              <!-- Gift Ideas List -->
              <div class="mt-6 space-y-3">
                @if (plan.ideas.length === 0) {
                  <p class="text-sm text-[#786f67]">No ideas added yet. Start brainstorming above!</p>
                } @else {
                  @for (idea of plan.ideas; track idea.id) {
                    <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f0eae1] bg-[#faf8f5] p-4">
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2">
                          <input
                            type="checkbox"
                            [checked]="idea.picked"
                            (change)="onToggleIdea(plan.id, idea.id)"
                            class="h-4 w-4 accent-[#3d6b52]"
                          />
                          <span
                            class="text-sm font-semibold"
                            [class]="idea.picked ? 'text-[#3d6b52] line-through' : 'text-[#1a1816]'"
                          >
                            {{ idea.title }}
                          </span>
                          @if (idea.estimatedPrice) {
                            <span class="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#453f3a]">
                              ₹{{ idea.estimatedPrice }}
                            </span>
                          }
                        </div>
                        @if (idea.note) {
                          <p class="mt-1 pl-6 text-xs text-[#453f3a]">{{ idea.note }}</p>
                        }
                        <p class="mt-1 pl-6 text-[11px] text-[#786f67]">Added by {{ idea.addedByName }}</p>
                      </div>

                      <div class="flex items-center gap-2">
                        @if (idea.productUrl) {
                          <a
                            [href]="idea.productUrl"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#df5b33]"
                          >
                            Link ↗
                          </a>
                        }
                        <button
                          type="button"
                          (click)="onRemoveIdea(plan.id, idea.id)"
                          class="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#8c2718] hover:bg-[#fdf2f0]"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  }
                }
              </div>
            </section>
          }
        </div>
      }

      <app-confirm-dialog
        [open]="confirmDeletePlanId() !== null"
        title="Delete Shared Plan?"
        message="This will permanently delete the plan and all gift ideas inside it."
        confirmLabel="Delete Plan"
        (confirmed)="onDeletePlan()"
        (cancelled)="confirmDeletePlanId.set(null)"
      />
    </div>
  `,
})
export class SharedPlansComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly showCreateForm = signal(false);
  readonly inviteError = signal('');
  readonly plans = signal<SharedPlan[]>([]);
  readonly selectedPlan = signal<SharedPlan | null>(null);
  readonly confirmDeletePlanId = signal<string | null>(null);

  readonly createForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    recipientName: ['', Validators.required],
    occasion: ['Birthday', Validators.required],
    targetDate: [''],
    budgetLimit: [0],
    description: [''],
  });

  readonly ideaForm = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    productUrl: [''],
    estimatedPrice: [null as number | null],
    note: [''],
  });

  readonly inviteForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe(async (params) => {
      this.inviteError.set('');
      const inviteCode = params.get('inviteCode');
      const planIdParam = params.get('id');

      if (inviteCode) {
        try {
          const joined = await firstValueFrom(this.api.joinPlanByInviteCode(inviteCode));
          this.toast.success(`Opened shared plan: ${joined.title}`);
          this.selectedPlan.set(joined);
          await this.router.navigate(['/plans'], {
            queryParams: { plan: joined.id },
            replaceUrl: true,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to join shared plan.';
          this.inviteError.set(msg);
          this.toast.error(msg);
        }
      } else if (planIdParam) {
        try {
          const plan = await firstValueFrom(this.api.getPlanById(planIdParam));
          this.selectedPlan.set(plan);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to access this shared plan.';
          this.inviteError.set(msg);
          this.toast.error(msg);
        }
      }

      this.loadPlans();
    });
  }

  loadPlans(): void {
    this.loading.set(true);
    this.api.getPlans().subscribe({
      next: (list) => {
        this.plans.set(list);
        const requestedId =
          this.route.snapshot.queryParamMap.get('plan') || this.route.snapshot.paramMap.get('id');
        if (list.length > 0 && !this.selectedPlan()) {
          this.selectedPlan.set(list.find((p) => p.id === requestedId) || list[0]);
        } else if (this.selectedPlan()) {
          const match = list.find((p) => p.id === this.selectedPlan()!.id) || list[0] || null;
          this.selectedPlan.set(match);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.toast.error(err instanceof Error ? err.message : 'Failed to load plans.');
        this.loading.set(false);
      },
    });
  }

  async onCreatePlan(): Promise<void> {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    try {
      const val = this.createForm.getRawValue();
      const created = await firstValueFrom(
        this.api.createPlan({
          ...val,
          budgetLimit: Number(val.budgetLimit || 0),
        })
      );
      this.plans.update((list) => [created, ...list]);
      this.selectedPlan.set(created);
      this.createForm.reset({ occasion: 'Birthday', budgetLimit: 0 });
      this.showCreateForm.set(false);
      this.toast.success('Gift plan created!');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not create plan.');
    } finally {
      this.saving.set(false);
    }
  }

  async onAddIdea(planId: string): Promise<void> {
    if (this.ideaForm.invalid) {
      this.ideaForm.markAllAsTouched();
      return;
    }
    const raw = this.ideaForm.getRawValue();
    try {
      const updated = await firstValueFrom(
        this.api.updatePlan(planId, {
          newIdea: {
            title: raw.title,
            productUrl: raw.productUrl || '',
            estimatedPrice: raw.estimatedPrice ? Number(raw.estimatedPrice) : null,
            note: raw.note || '',
          },
        })
      );
      this.replacePlan(updated);
      this.ideaForm.reset();
      this.toast.success('Idea added to plan!');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not add idea.');
    }
  }

  async onToggleIdea(planId: string, ideaId: string): Promise<void> {
    try {
      const updated = await firstValueFrom(this.api.updatePlan(planId, { toggleIdeaId: ideaId }));
      this.replacePlan(updated);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Failed to update idea.');
    }
  }

  async onRemoveIdea(planId: string, ideaId: string): Promise<void> {
    try {
      const updated = await firstValueFrom(this.api.updatePlan(planId, { removeIdeaId: ideaId }));
      this.replacePlan(updated);
      this.toast.info('Idea removed.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Failed to remove idea.');
    }
  }

  async onInviteCollaborator(planId: string): Promise<void> {
    if (this.inviteForm.invalid) return;
    try {
      const { email } = this.inviteForm.getRawValue();
      const updated = await firstValueFrom(this.api.updatePlan(planId, { collaboratorEmail: email }));
      this.replacePlan(updated);
      this.inviteForm.reset();
      this.toast.success(`Invited ${email} to the plan!`);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Invitation failed.');
    }
  }

  async copyInviteLink(plan: SharedPlan): Promise<void> {
    const link = `${window.location.origin}/plans/join/${plan.inviteCode}`;
    try {
      await navigator.clipboard.writeText(link);
      this.toast.success('Invite link copied to clipboard!');
    } catch {
      this.toast.info(`Share this link: ${link}`);
    }
  }

  async onDeletePlan(): Promise<void> {
    const id = this.confirmDeletePlanId();
    if (!id) return;
    this.confirmDeletePlanId.set(null);
    try {
      await firstValueFrom(this.api.deletePlan(id));
      this.plans.update((list) => list.filter((p) => p.id !== id));
      this.selectedPlan.set(this.plans()[0] || null);
      this.toast.success('Plan deleted.');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not delete plan.');
    }
  }

  private replacePlan(updated: SharedPlan): void {
    this.plans.update((list) => list.map((p) => (p.id === updated.id ? updated : p)));
    this.selectedPlan.set(updated);
  }
}