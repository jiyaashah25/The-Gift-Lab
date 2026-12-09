import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import {
  SharedPlan,
  SharedPlanInvitation,
  SharedPlanInvitationPreview,
} from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog';

function trimmedEmailValidator(control: AbstractControl): ValidationErrors | null {
  return Validators.email(new FormControl(String(control.value ?? '').trim()));
}

@Component({
  selector: 'app-shared-plans',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, DatePipe, ConfirmDialogComponent],
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      .plans-heading {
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
                The Gift Lab · Collaborative Studio
              </p>
              <h1 class="plans-heading mt-2.5 font-['Fraunces'] text-3xl leading-[1.1] font-normal text-[#35251F] sm:text-4xl lg:text-5xl">
                Shared Plans
              </h1>
              <p class="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                Make gifting more special by planning together.
              </p>
            </div>

            <div class="flex shrink-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                (click)="toggleCreateForm()"
                class="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] bg-[#35251F] px-6 py-2.5 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98] sm:w-auto"
              >
                @if (showCreateForm()) {
                  <span>Close Form</span>
                } @else {
                  <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
                    <path d="M8 3.75v8.5M3.75 8h8.5" />
                  </svg>
                  <span class="sr-only">+{{ ' ' }}</span><span>Create Plan</span>
                }
              </button>
              <button
                type="button"
                (click)="toggleJoinForm()"
                class="inline-flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/50 active:scale-[0.98] sm:w-auto"
              >
                {{ showJoinForm() ? 'Close Join' : 'Join with Code' }}
              </button>
              <a
                routerLink="/dashboard"
                class="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
              >
                Dashboard →
              </a>
            </div>
          </div>

          @if (!loading() && plans().length > 0) {
            <dl class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div class="border border-[#B99B83]/45 bg-[#FFFFFF] px-4 py-3.5">
                <dt class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Active Plans
                </dt>
                <dd class="plans-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  {{ plans().length }}
                </dd>
              </div>
              <div class="border border-[#B99B83]/45 bg-[#FFFFFF] px-4 py-3.5">
                <dt class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Hosted by You
                </dt>
                <dd class="plans-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  {{ ownedCount() }}
                </dd>
              </div>
              <div class="border border-[#B99B83]/45 bg-[#FFFFFF] px-4 py-3.5">
                <dt class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Gift Ideas
                </dt>
                <dd class="plans-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  {{ totalIdeasCount() }}
                </dd>
              </div>
              <div class="border border-[#B99B83]/45 bg-[#E9DCCE]/70 px-4 py-3.5">
                <dt class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Finalized Picks
                </dt>
                <dd class="plans-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  {{ pickedIdeasCount() }}
                </dd>
              </div>
            </dl>
          }
        </header>

        @if (invitationToken()) {
          <section
            aria-labelledby="invitation-confirmation-title"
            class="mt-6 border border-[#B99B83]/50 bg-[#FFFFFF] p-5 sm:p-7"
          >
            <p class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
              Shared Plan Invitation
            </p>
            <h2
              id="invitation-confirmation-title"
              class="plans-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]"
            >
              Review your invitation
            </h2>
            @if (invitationPreviewLoading()) {
              <p class="mt-3 text-sm text-[#795747]" role="status">Loading invitation details...</p>
            }
            @if (invitationPreview(); as invitation) {
              <p class="mt-3 text-sm leading-relaxed text-[#795747]">
                <strong class="font-medium text-[#35251F]">{{ invitation.invitedByName }}</strong>
                invited you to join
                <strong class="font-medium text-[#35251F]">{{ invitation.planTitle }}</strong>
                @if (invitation.occasion) {
                  for {{ invitation.occasion }}
                }.
              </p>
              <p class="mt-2 text-xs text-[#795747]">
                Invitation expires {{ invitation.expiresAt | date: 'medium' }}. You will join only if you accept.
              </p>
              <div class="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  (click)="onAcceptInvitation()"
                  [disabled]="acceptingInvitation() || decliningInvitation()"
                  class="min-h-[44px] rounded-[2px] bg-[#35251F] px-5 py-2 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-60"
                >
                  {{ acceptingInvitation() ? 'Accepting...' : 'Accept Invitation' }}
                </button>
                <button
                  type="button"
                  (click)="onDeclineInvitation()"
                  [disabled]="acceptingInvitation() || decliningInvitation()"
                  class="min-h-[44px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-5 py-2 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] disabled:opacity-60"
                >
                  {{ decliningInvitation() ? 'Declining...' : 'Decline Invitation' }}
                </button>
              </div>
            }
            @if (invitationFlowError()) {
              <p class="mt-4 text-sm text-[#795747]" role="alert">{{ invitationFlowError() }}</p>
            }
          </section>
        }

        @if (inviteError()) {
          <div class="mt-6 flex flex-wrap items-center justify-between gap-4 border border-[#795747] bg-[#FFFFFF] p-5 text-sm text-[#35251F]">
            <div>
              <p class="font-medium">Shared plan link could not be opened</p>
              <p class="mt-1 text-xs text-[#795747]">{{ inviteError() }}</p>
            </div>
            <a
              routerLink="/plans"
              class="min-h-[44px] rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-4 py-2 text-xs font-medium text-[#35251F] hover:border-[#35251F]"
            >
              View My Plans
            </a>
          </div>
        }

        <!-- Create Plan Form -->
        @if (showCreateForm()) {
          <form
            [formGroup]="createForm"
            (ngSubmit)="onCreatePlan()"
            class="mt-6 border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E9DCCE] pb-4">
              <div>
                <p class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  New Collaboration
                </p>
                <h2 class="plans-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  New Shared Gift Plan
                </h2>
              </div>
              <button
                type="button"
                (click)="showCreateForm.set(false)"
                class="text-xs font-medium text-[#795747] hover:text-[#35251F]"
              >
                Cancel
              </button>
            </div>

            <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label for="plan-title" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Plan Title *
                </label>
                <input
                  id="plan-title"
                  type="text"
                  formControlName="title"
                  placeholder="e.g. Ananya's 22nd Birthday Surprise"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
              </div>
              <div>
                <label for="plan-recipient" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Recipient Name *
                </label>
                <input
                  id="plan-recipient"
                  type="text"
                  formControlName="recipientName"
                  placeholder="Ananya"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
              </div>
              <div>
                <label for="plan-occasion" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Occasion *
                </label>
                <input
                  id="plan-occasion"
                  type="text"
                  formControlName="occasion"
                  placeholder="Birthday"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
              </div>
              <div>
                <label for="plan-date" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Target Date
                </label>
                <input
                  id="plan-date"
                  type="date"
                  formControlName="targetDate"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
              </div>
              <div>
                <label for="plan-budget" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Budget Limit (₹)
                </label>
                <input
                  id="plan-budget"
                  type="number"
                  formControlName="budgetLimit"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
              </div>
              <div>
                <label for="plan-desc" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">
                  Description
                </label>
                <input
                  id="plan-desc"
                  type="text"
                  formControlName="description"
                  placeholder="Group pooling ideas and splitting cost"
                  class="mt-1.5 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
                />
              </div>
            </div>

            <div class="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                (click)="showCreateForm.set(false)"
                class="min-h-[44px] w-full rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#35251F] hover:border-[#35251F] sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                [disabled]="saving()"
                class="min-h-[44px] w-full rounded-[2px] bg-[#35251F] px-6 py-2.5 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-60 sm:w-auto"
              >
                {{ saving() ? 'Creating...' : 'Create Plan' }}
              </button>
            </div>
          </form>
        }

        <!-- Join Plan by Code / Link Form -->
        @if (showJoinForm()) {
          <form
            [formGroup]="joinCodeForm"
            (ngSubmit)="onJoinByCode()"
            class="mt-6 border border-[#B99B83]/50 bg-[#E9DCCE]/60 p-6 sm:p-8"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  Join Existing Collaboration
                </p>
                <h2 class="plans-heading mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  Enter an invite code or paste a share link
                </h2>
              </div>
              <button
                type="button"
                (click)="showJoinForm.set(false)"
                class="text-xs font-medium text-[#795747] hover:text-[#35251F]"
              >
                Cancel
              </button>
            </div>
            <div class="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                formControlName="code"
                placeholder="Paste invite code (e.g. GFT9X2) or /plans/join/... link"
                class="min-h-[44px] min-w-0 flex-1 rounded-[2px] border border-[#B99B83]/70 bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F]"
              />
              <button
                type="submit"
                [disabled]="joining()"
                class="min-h-[44px] shrink-0 rounded-[2px] bg-[#35251F] px-6 py-2.5 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-60"
              >
                {{ joining() ? 'Joining...' : 'Join Plan' }}
              </button>
            </div>
          </form>
        }

        @if (loading()) {
          <div
            class="mt-8 grid gap-6 lg:grid-cols-12"
            aria-label="Loading shared gift plans"
          >
            <div class="space-y-3 lg:col-span-4">
              @for (n of [1, 2]; track n) {
                <div class="h-36 animate-pulse border border-[#B99B83]/35 bg-[#FFFFFF] p-5"></div>
              }
            </div>
            <div class="h-80 animate-pulse border border-[#B99B83]/35 bg-[#FFFFFF] p-8 lg:col-span-8"></div>
          </div>
        } @else if (plans().length === 0) {
          <!-- Polished Editorial Empty State -->
          <section class="mt-10 border border-[#B99B83]/45 bg-[#FFFFFF] p-6 sm:p-10 lg:p-14">
            <div class="mx-auto grid max-w-4xl items-center gap-8 md:grid-cols-12 md:gap-10">
              <div class="md:col-span-5">
                <div class="border border-[#B99B83]/40 bg-[#E9DCCE] p-4">
                  <div class="overflow-hidden bg-[#F8F3EC]">
                    <img
                      src="/assets/landing/personal-gifting-moment.jpg"
                      alt="Hands tying a chocolate ribbon around a linen gift box"
                      class="aspect-[4/3] w-full object-cover object-center"
                    />
                  </div>
                </div>
              </div>

              <div class="text-center md:col-span-7 md:text-left">
                <p class="text-[11px] font-medium tracking-[0.22em] text-[#795747] uppercase">
                  Collaborative Gifting
                </p>
                <h2 class="plans-heading mt-3 font-['Fraunces'] text-2xl leading-[1.15] font-normal text-[#35251F] sm:text-3xl">
                  Better gifts are planned together!
                </h2>
                <p class="mt-3 text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                  Create a shared gift plan to brainstorm present ideas with friends and family,
                  track budgets together, or join an existing plan using an invitation code.
                </p>
                <div class="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center md:justify-start">
                  <button
                    type="button"
                    (click)="showCreateForm.set(true); showJoinForm.set(false)"
                    class="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[2px] bg-[#35251F] px-7 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98]"
                  >
                    <svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true">
                      <path d="M8 3.75v8.5M3.75 8h8.5" />
                    </svg>
                    <span class="sr-only">+{{ ' ' }}</span><span>Create Plan</span>
                  </button>
                  <button
                    type="button"
                    (click)="showJoinForm.set(true); showCreateForm.set(false)"
                    class="inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-6 py-3 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/60"
                  >
                    Join with Invite Code
                  </button>
                </div>
              </div>
            </div>
          </section>
        } @else {
          <!-- Shared Plan Overview Cards Grid -->
          <section class="mt-8">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
                Your Collaborative Plans ({{ plans().length }})
              </p>
              <span class="text-xs text-[#795747]">Select a plan card to manage ideas &amp; members</span>
            </div>

            <div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr">
              @for (plan of plans(); track plan.id) {
                <button
                  type="button"
                  (click)="selectPlan(plan)"
                  class="group flex h-full w-full min-w-0 flex-col justify-between border p-5 text-left transition duration-200 hover:-translate-y-0.5"
                  [class]="
                    selectedPlan()?.id === plan.id
                      ? 'border-[#35251F] bg-[#35251F] text-[#F8F3EC]'
                      : 'border-[#B99B83]/45 bg-[#FFFFFF] text-[#35251F] hover:border-[#35251F]'
                  "
                >
                  <div class="min-w-0 w-full">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span
                        class="border px-2 py-0.5 text-[10px] font-medium tracking-[0.14em] uppercase"
                        [class]="
                          selectedPlan()?.id === plan.id
                            ? 'border-[#795747] bg-[#795747]/40 text-[#F8F3EC]'
                            : 'border-[#B99B83]/50 bg-[#E9DCCE]/70 text-[#35251F]'
                        "
                      >
                        {{ planStatusLabel(plan) }}
                      </span>
                      <span
                        class="text-[11px]"
                        [class]="selectedPlan()?.id === plan.id ? 'text-[#E9DCCE]' : 'text-[#795747]'"
                      >
                        {{ plan.ownerId === auth.user()?.uid ? 'Owner' : 'Member' }}
                      </span>
                    </div>

                    <h2
                      class="plans-heading mt-2.5 line-clamp-1 font-['Fraunces'] text-xl font-normal"
                      [class]="selectedPlan()?.id === plan.id ? 'text-[#FFFFFF]' : 'text-[#35251F]'"
                    >
                      {{ plan.title }}
                    </h2>
                    <p
                      class="mt-1 text-xs"
                      [class]="selectedPlan()?.id === plan.id ? 'text-[#E9DCCE]' : 'text-[#795747]'"
                    >
                      For {{ plan.recipientName }} · {{ plan.occasion }}
                    </p>
                  </div>

                  <dl
                    class="mt-4 grid w-full grid-cols-3 gap-2 border-t pt-3 text-[11px]"
                    [class]="selectedPlan()?.id === plan.id ? 'border-[#795747]/60' : 'border-[#E9DCCE]'"
                  >
                    <div class="min-w-0">
                      <dt [class]="selectedPlan()?.id === plan.id ? 'text-[#B99B83]' : 'text-[#795747]'">
                        Members
                      </dt>
                      <dd class="mt-0.5 font-medium">{{ plan.collaborators.length + 1 }}</dd>
                    </div>
                    <div class="min-w-0">
                      <dt [class]="selectedPlan()?.id === plan.id ? 'text-[#B99B83]' : 'text-[#795747]'">
                        Ideas
                      </dt>
                      <dd class="mt-0.5 font-medium">{{ plan.ideas.length }}</dd>
                    </div>
                    <div class="min-w-0">
                      <dt [class]="selectedPlan()?.id === plan.id ? 'text-[#B99B83]' : 'text-[#795747]'">
                        Budget
                      </dt>
                      <dd class="mt-0.5 truncate font-medium">
                        @if (plan.budgetLimit > 0) {
                          {{ plan.budgetLimit | currency: 'INR' : 'symbol' : '1.0-0' }}
                        } @else {
                          Flexible
                        }
                      </dd>
                    </div>
                  </dl>

                  <div
                    class="mt-3 flex w-full items-center justify-between text-[11px]"
                    [class]="selectedPlan()?.id === plan.id ? 'text-[#E9DCCE]' : 'text-[#795747]'"
                  >
                    <span>{{ plan.targetDate ? 'Date: ' + plan.targetDate : 'No target date' }}</span>
                    <span class="font-medium">Manage →</span>
                  </div>
                </button>
              }
            </div>
          </section>

          <!-- Selected Plan Workspace -->
          @if (selectedPlan(); as plan) {
            <section
              id="selected-plan-workspace"
              class="mt-8 border border-[#B99B83]/50 bg-[#FFFFFF] p-5 sm:p-8 lg:p-10"
            >
              <div class="flex flex-col justify-between gap-5 border-b border-[#E9DCCE] pb-6 md:flex-row md:items-start">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="bg-[#35251F] px-2.5 py-1 text-[10px] font-medium tracking-[0.16em] text-[#F8F3EC] uppercase">
                      {{ planStatusLabel(plan) }}
                    </span>
                    <span class="border border-[#B99B83]/50 bg-[#F8F3EC] px-2.5 py-1 text-[10px] font-medium text-[#795747] uppercase">
                      Invite Code: {{ plan.inviteCode }}
                    </span>
                  </div>
                  <h2 class="plans-heading mt-3 font-['Fraunces'] text-2xl font-normal text-[#35251F] sm:text-3xl">
                    {{ plan.title }}
                  </h2>
                  <p class="mt-2 text-sm text-[#795747]">
                    Recipient: <strong class="font-medium text-[#35251F]">{{ plan.recipientName }}</strong>
                    · Occasion: <strong class="font-medium text-[#35251F]">{{ plan.occasion }}</strong>
                    @if (plan.targetDate) {
                      · Date: <strong class="font-medium text-[#35251F]">{{ plan.targetDate }}</strong>
                    }
                    @if (plan.budgetLimit > 0) {
                      · Budget:
                      <strong class="font-medium text-[#35251F]">
                        {{ plan.budgetLimit | currency: 'INR' : 'symbol' : '1.0-0' }}
                      </strong>
                    }
                  </p>
                  @if (plan.description) {
                    <p class="mt-2 max-w-2xl text-xs leading-relaxed text-[#795747]">
                      {{ plan.description }}
                    </p>
                  }
                </div>

                <div class="flex w-full shrink-0 flex-wrap gap-2.5 md:w-auto">
                  <button
                    type="button"
                    (click)="copyInviteLink(plan)"
                    class="min-h-[44px] flex-1 rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-4 py-2 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/60 md:flex-none"
                  >
                    Copy Share Invite Link
                  </button>
                  @if (plan.ownerId === auth.user()?.uid) {
                    <button
                      type="button"
                      (click)="confirmDeletePlanId.set(plan.id)"
                      class="min-h-[44px] rounded-[2px] border border-[#795747]/50 bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#795747] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/40 hover:text-[#35251F]"
                    >
                      Delete Plan
                    </button>
                  }
                </div>
              </div>

              <div class="mt-7 grid gap-8 lg:grid-cols-12">
                <!-- Collaborators & Email Invite -->
                <div class="lg:col-span-5">
                  <div class="border border-[#B99B83]/45 bg-[#E9DCCE]/45 p-5">
                    <p class="text-[11px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                      Participating Members ({{ plan.collaborators.length + 1 }})
                    </p>
                    <div class="mt-3 flex flex-wrap gap-2">
                      <span class="border border-[#35251F] bg-[#35251F] px-3 py-1 text-xs font-medium text-[#FFFFFF]">
                        {{ plan.ownerName }} (Owner)
                      </span>
                      @for (c of plan.collaborators; track c.uid) {
                        <span class="border border-[#B99B83]/60 bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#35251F]">
                          {{ c.name || c.email }}
                        </span>
                      }
                    </div>

                    @if (plan.ownerId === auth.user()?.uid) {
                      <div class="mt-4 border-t border-[#B99B83]/45 pt-4">
                        <p class="text-[11px] font-medium tracking-[0.14em] text-[#35251F] uppercase">
                          Pending Invitations ({{ pendingInvitations().length }})
                        </p>
                        @if (pendingInvitations().length > 0) {
                          <div class="mt-2 space-y-2">
                            @for (invitation of pendingInvitations(); track invitation.id) {
                              <div class="flex flex-wrap items-center justify-between gap-2 border border-[#B99B83]/40 bg-[#FFFFFF] px-3 py-2 text-xs">
                                <span class="text-[#35251F]">{{ invitation.inviteeEmail }}</span>
                                <span class="text-[#795747]">
                                  Expires {{ invitation.expiresAt | date: 'mediumDate' }}
                                </span>
                              </div>
                            }
                          </div>
                        } @else {
                          <p class="mt-2 text-xs text-[#795747]">No pending invitations.</p>
                        }
                      </div>
                    }

                    @if (plan.ownerId === auth.user()?.uid) {
                      <form
                        [formGroup]="inviteForm"
                        (ngSubmit)="onInviteCollaborator(plan.id)"
                        class="mt-4 border-t border-[#B99B83]/45 pt-4"
                      >
                        <label
                          for="invite-email"
                          class="block text-[11px] font-medium tracking-[0.14em] text-[#35251F] uppercase"
                        >
                          Invite by Email
                        </label>
                        <div class="mt-2 flex flex-col gap-2 sm:flex-row">
                          <input
                            id="invite-email"
                            type="email"
                            formControlName="email"
                            autocomplete="email"
                            placeholder="friend@example.com"
                            class="min-h-[42px] min-w-0 flex-1 rounded-[2px] border border-[#B99B83]/70 bg-[#FFFFFF] px-3 py-2 text-xs text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F]"
                          />
                          @if (inviteForm.controls.email.touched && inviteForm.controls.email.invalid) {
                            <p class="text-xs text-[#795747] sm:basis-full">Enter a valid email address.</p>
                          }
                          <button
                            type="submit"
                            [disabled]="inviteForm.invalid || inviting()"
                            class="min-h-[44px] shrink-0 rounded-[2px] bg-[#35251F] px-4 py-2 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-60"
                          >
                            {{ inviting() ? 'Sending...' : 'Invite' }}
                          </button>
                        </div>
                      </form>
                    }
                  </div>

                  <!-- Add Gift Idea Form -->
                  <form
                    [formGroup]="ideaForm"
                    (ngSubmit)="onAddIdea(plan.id)"
                    class="mt-6 border border-[#B99B83]/45 bg-[#F8F3EC]/70 p-5"
                  >
                    <p class="text-[11px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                      Add a Gift Idea
                    </p>
                    <div class="mt-3 space-y-3">
                      <input
                        type="text"
                        formControlName="title"
                        placeholder="Gift idea title *"
                        class="min-h-[42px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F]"
                      />
                      <input
                        type="url"
                        formControlName="productUrl"
                        placeholder="Product URL (optional https://...)"
                        class="min-h-[42px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F]"
                      />
                      <div class="grid gap-3 sm:grid-cols-2">
                        <input
                          type="number"
                          formControlName="estimatedPrice"
                          placeholder="Est. Price in ₹"
                          class="min-h-[42px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F]"
                        />
                        <input
                          type="text"
                          formControlName="note"
                          placeholder="Note for group"
                          class="min-h-[42px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#35251F] placeholder:text-[#795747] outline-none focus:border-[#35251F]"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      class="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[2px] bg-[#35251F] px-5 py-2.5 text-xs font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747]"
                    >
                      <svg class="h-3 w-3 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
                        <path d="M8 3.75v8.5M3.75 8h8.5" />
                      </svg>
                      <span class="sr-only">+{{ ' ' }}</span><span>Add Idea</span>
                    </button>
                  </form>
                </div>

                <!-- Gift Ideas List -->
                <div class="lg:col-span-7">
                  <div class="flex items-baseline justify-between border-b border-[#E9DCCE] pb-3">
                    <h3 class="plans-heading font-['Fraunces'] text-xl font-normal text-[#35251F]">
                      Gift Ideas ({{ plan.ideas.length }})
                    </h3>
                    <span class="text-xs text-[#795747]">
                      {{ pickedCountFor(plan) }} selected
                    </span>
                  </div>

                  <div class="mt-4 space-y-3">
                    @if (plan.ideas.length === 0) {
                      <div class="border border-[#E9DCCE] bg-[#F8F3EC] p-6 text-center text-sm text-[#795747]">
                        No ideas added yet. Use the form to share your first gift suggestion!
                      </div>
                    } @else {
                      @for (idea of plan.ideas; track idea.id) {
                        <div class="flex flex-col gap-3 border border-[#B99B83]/45 bg-[#F8F3EC]/65 p-4 transition hover:border-[#35251F] sm:flex-row sm:items-center sm:justify-between">
                          <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2.5">
                              <label class="inline-flex min-h-[44px] max-w-full min-w-0 items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  [checked]="idea.picked"
                                  (change)="onToggleIdea(plan.id, idea.id)"
                                  class="h-5 w-5 shrink-0 accent-[#35251F]"
                                />
                                <span
                                  class="min-w-0 break-words text-sm font-medium"
                                  [class]="idea.picked ? 'text-[#795747] line-through' : 'text-[#35251F]'"
                                >
                                  {{ idea.title }}
                                </span>
                              </label>
                              @if (idea.estimatedPrice) {
                                <span class="shrink-0 border border-[#B99B83]/45 bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium text-[#35251F]">
                                  ₹{{ idea.estimatedPrice }}
                                </span>
                              }
                            </div>
                            @if (idea.note) {
                              <p class="mt-1.5 pl-6 text-xs break-words text-[#795747]">{{ idea.note }}</p>
                            }
                            <p class="mt-1 pl-6 text-[11px] text-[#795747]">
                              Added by {{ idea.addedByName }}
                            </p>
                          </div>

                          <div class="flex shrink-0 flex-wrap items-center gap-2 pl-6 sm:pl-0">
                            @if (idea.productUrl) {
                              <a
                                [href]="idea.productUrl"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="inline-flex min-h-[44px] items-center rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#35251F] hover:border-[#35251F]"
                              >
                                Link ↗
                              </a>
                            }
                            <button
                              type="button"
                              (click)="onRemoveIdea(plan.id, idea.id)"
                              class="min-h-[44px] rounded-[2px] px-2.5 py-1.5 text-xs font-medium text-[#795747] transition hover:bg-[#E9DCCE] hover:text-[#35251F]"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      }
                    }
                  </div>
                </div>
              </div>
            </section>
          }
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
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly joining = signal(false);
  readonly inviting = signal(false);
  readonly invitationPreviewLoading = signal(false);
  readonly acceptingInvitation = signal(false);
  readonly decliningInvitation = signal(false);
  readonly showCreateForm = signal(false);
  readonly showJoinForm = signal(false);
  readonly inviteError = signal('');
  readonly invitationFlowError = signal('');
  readonly invitationToken = signal('');
  readonly invitationPreview = signal<SharedPlanInvitationPreview | null>(null);
  readonly plans = signal<SharedPlan[]>([]);
  readonly selectedPlan = signal<SharedPlan | null>(null);
  readonly pendingInvitations = signal<SharedPlanInvitation[]>([]);
  readonly confirmDeletePlanId = signal<string | null>(null);

  readonly ownedCount = computed(
    () => this.plans().filter((p) => p.ownerId === this.auth.user()?.uid).length
  );
  readonly totalIdeasCount = computed(() =>
    this.plans().reduce((sum, p) => sum + p.ideas.length, 0)
  );
  readonly pickedIdeasCount = computed(() =>
    this.plans().reduce((sum, p) => sum + p.ideas.filter((i) => i.picked).length, 0)
  );

  readonly createForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    recipientName: ['', Validators.required],
    occasion: ['Birthday', Validators.required],
    targetDate: [''],
    budgetLimit: [0],
    description: [''],
  });

  readonly joinCodeForm = this.fb.nonNullable.group({
    code: ['', Validators.required],
  });

  readonly ideaForm = this.fb.group({
    title: ['', [Validators.required, Validators.minLength(2)]],
    productUrl: [''],
    estimatedPrice: [null as number | null],
    note: [''],
  });

  readonly inviteForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, trimmedEmailValidator]],
  });

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const token = params.get('invitationToken')?.trim() || '';
      if (!token) {
        this.invitationToken.set('');
        this.invitationPreview.set(null);
        this.invitationFlowError.set('');
        return;
      }
      if (token === this.invitationToken()) return;
      this.invitationToken.set(token);
      void this.loadInvitationPreview(token);
    });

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

  toggleCreateForm(): void {
    this.showCreateForm.set(!this.showCreateForm());
    if (this.showCreateForm()) {
      this.showJoinForm.set(false);
    }
  }

  toggleJoinForm(): void {
    this.showJoinForm.set(!this.showJoinForm());
    if (this.showJoinForm()) {
      this.showCreateForm.set(false);
    }
  }

  selectPlan(plan: SharedPlan): void {
    this.selectedPlan.set(plan);
    this.loadPendingInvitations(plan);
  }

  pickedCountFor(plan: SharedPlan): number {
    return plan.ideas.filter((i) => i.picked).length;
  }

  planStatusLabel(plan: SharedPlan): string {
    const picked = this.pickedCountFor(plan);
    if (picked > 0) {
      return `Picked (${picked}/${plan.ideas.length})`;
    }
    if (plan.ideas.length > 0) {
      return 'Shortlisting';
    }
    return 'Brainstorming';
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
        const selected = this.selectedPlan();
        if (selected) {
          this.loadPendingInvitations(selected);
        } else {
          this.pendingInvitations.set([]);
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

  async onJoinByCode(): Promise<void> {
    if (this.joinCodeForm.invalid) {
      this.joinCodeForm.markAllAsTouched();
      return;
    }
    const rawInput = this.joinCodeForm.getRawValue().code.trim();
    const extracted = rawInput.includes('/plans/join/')
      ? rawInput.split('/plans/join/').pop()?.split(/[?#]/)[0]?.trim() || ''
      : rawInput;

    if (!extracted) {
      this.toast.error('Enter a valid invite code.');
      return;
    }

    this.joining.set(true);
    try {
      const joined = await firstValueFrom(this.api.joinPlanByInviteCode(extracted));
      this.plans.update((list) => {
        const exists = list.some((p) => p.id === joined.id);
        return exists ? list.map((p) => (p.id === joined.id ? joined : p)) : [joined, ...list];
      });
      this.selectedPlan.set(joined);
      this.joinCodeForm.reset();
      this.showJoinForm.set(false);
      this.toast.success(`Joined shared plan: ${joined.title}`);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not join shared plan.');
    } finally {
      this.joining.set(false);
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
    const emailControl = this.inviteForm.controls.email;
    const email = emailControl.value.trim().toLowerCase();
    emailControl.setValue(email);
    if (this.inviteForm.invalid) {
      this.inviteForm.markAllAsTouched();
      return;
    }
    this.inviting.set(true);
    try {
      const invitation = await firstValueFrom(this.api.createPlanInvitation(planId, email));
      if (this.selectedPlan()?.id === planId) {
        this.pendingInvitations.update((list) => [
          ...list.filter((pending) => pending.id !== invitation.id),
          invitation,
        ]);
      }
      this.inviteForm.reset();
      this.toast.success(`Invitation email sent to ${email}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invitation failed.';
      const userMessage = message.includes('No registered user found')
        ? 'No registered Gift Lab account found for this email.'
        : message.includes('already pending')
          ? 'An invitation is already pending for this user.'
          : message;
      this.toast.error(userMessage);
    } finally {
      this.inviting.set(false);
    }
  }

  private async loadInvitationPreview(token: string): Promise<void> {
    this.invitationPreviewLoading.set(true);
    this.invitationPreview.set(null);
    this.invitationFlowError.set('');
    try {
      const preview = await firstValueFrom(this.api.previewPlanInvitation(token));
      if (this.invitationToken() === token) this.invitationPreview.set(preview);
    } catch (err) {
      if (this.invitationToken() === token) {
        this.invitationFlowError.set(
          err instanceof Error ? err.message : 'Unable to load this invitation.'
        );
      }
    } finally {
      if (this.invitationToken() === token) this.invitationPreviewLoading.set(false);
    }
  }

  async onAcceptInvitation(): Promise<void> {
    const token = this.invitationToken();
    if (!token || !this.invitationPreview() || this.acceptingInvitation()) return;
    this.acceptingInvitation.set(true);
    this.invitationFlowError.set('');
    try {
      const joined = await firstValueFrom(this.api.acceptPlanInvitation(token));
      this.plans.update((list) => {
        const exists = list.some((plan) => plan.id === joined.id);
        return exists ? list.map((plan) => (plan.id === joined.id ? joined : plan)) : [joined, ...list];
      });
      this.selectedPlan.set(joined);
      this.pendingInvitations.set([]);
      this.invitationToken.set('');
      this.invitationPreview.set(null);
      await this.router.navigate(['/plans'], {
        queryParams: { plan: joined.id },
        replaceUrl: true,
      });
      this.toast.success(`Joined shared plan: ${joined.title}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to accept this invitation.';
      this.invitationFlowError.set(message);
      this.toast.error(message);
    } finally {
      this.acceptingInvitation.set(false);
    }
  }

  async onDeclineInvitation(): Promise<void> {
    const token = this.invitationToken();
    if (!token || !this.invitationPreview() || this.decliningInvitation()) return;
    this.decliningInvitation.set(true);
    this.invitationFlowError.set('');
    try {
      await firstValueFrom(this.api.declinePlanInvitation(token));
      this.invitationToken.set('');
      this.invitationPreview.set(null);
      await this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { invitationToken: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      this.toast.info('Invitation declined.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to decline this invitation.';
      this.invitationFlowError.set(message);
      this.toast.error(message);
    } finally {
      this.decliningInvitation.set(false);
    }
  }

  private loadPendingInvitations(plan: SharedPlan): void {
    if (plan.ownerId !== this.auth.user()?.uid) {
      this.pendingInvitations.set([]);
      return;
    }
    this.api.getPlanInvitations(plan.id).subscribe({
      next: (invitations) => {
        if (this.selectedPlan()?.id === plan.id) this.pendingInvitations.set(invitations);
      },
      error: (err) => {
        if (this.selectedPlan()?.id === plan.id) {
          this.pendingInvitations.set([]);
          this.toast.error(
            err instanceof Error ? err.message : 'Failed to load pending invitations.'
          );
        }
      },
    });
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
