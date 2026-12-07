import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription, catchError, forkJoin, of } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import {
  GiftSearchHistory,
  Occasion,
  SharedPlan,
  UserProfile,
  WishlistItem,
} from '../../core/models/gift.models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `
    <div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      @if (!auth.authReady()) {
        <div class="space-y-6" aria-label="Checking authentication session">
          <div class="h-32 animate-pulse rounded-3xl border border-[#e8e2da] bg-white p-5 sm:p-8">
            <div class="h-4 w-28 rounded bg-[#efe9e0]"></div>
            <div class="mt-3 h-7 w-48 max-w-full rounded bg-[#f5efe8] sm:w-64"></div>
            <div class="mt-2 h-4 w-full max-w-80 rounded bg-[#f5efe8]"></div>
          </div>
          <div class="grid gap-6 md:grid-cols-2">
            @for (item of [1, 2, 3, 4]; track item) {
              <div class="h-52 animate-pulse rounded-2xl border border-[#e8e2da] bg-white p-6">
                <div class="h-5 w-40 rounded bg-[#efe9e0]"></div>
                <div class="mt-4 h-4 w-full rounded bg-[#f5efe8]"></div>
                <div class="mt-3 h-4 w-3/4 rounded bg-[#f5efe8]"></div>
              </div>
            }
          </div>
        </div>
      } @else if (!auth.isAuthenticated()) {
        <div class="mx-auto max-w-xl rounded-3xl border border-[#e8e2da] bg-white p-8 text-center shadow-xs sm:p-10">
          <p class="text-xs font-semibold tracking-wider text-[#3d6b52] uppercase">Your Gift Lab</p>
          <h1 class="mt-2 font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
            Sign in to view your personalized Dashboard
          </h1>
          <p class="mt-2 text-sm text-[#453f3a]">
            Access your saved gift searches, wishlist items, occasion reminders, and shared plans.
          </p>
          <div class="mt-6 flex flex-wrap justify-center gap-3">
            <a
              routerLink="/login"
              class="rounded-xl bg-[#df5b33] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#c84520]"
            >
              Log in
            </a>
            <a
              routerLink="/signup"
              class="rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-5 py-2.5 text-sm font-semibold text-[#1a1816] transition hover:bg-[#f2ece4]"
            >
              Create Account
            </a>
          </div>
        </div>
      } @else {
        <!-- Header -->
        <div class="flex flex-col justify-between gap-4 rounded-3xl border border-[#e8e2da] bg-white p-5 sm:flex-row sm:items-center sm:p-8">
          <div class="min-w-0">
            <p class="text-xs font-semibold tracking-wider text-[#3d6b52] uppercase">Your Gift Lab</p>
            <h1 class="mt-1 font-['Fraunces'] text-2xl font-semibold text-[#1a1816] sm:text-3xl">
              Welcome back, {{ profile()?.name || auth.user()?.displayName || 'Gift Explorer' }}
            </h1>
            <p class="mt-1.5 text-sm text-[#453f3a]">
              Track upcoming occasions, revisit past searches, and collaborate on gift ideas.
            </p>
          </div>
          <a
            routerLink="/quiz"
            class="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-xl bg-[#df5b33] px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#c84520] sm:w-auto"
          >
            + Start New Gift Search
          </a>
        </div>

        @if (api.slowBackendNotice()) {
          <div class="mt-5 rounded-xl border border-[#f2d0c4] bg-[#fdf5f2] px-4 py-3 text-xs font-medium text-[#a53517]">
            Waking up the backend server (cold start on free hosting can take a few seconds)...
          </div>
        }

        @if (errorMsg()) {
          <div class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f1b8ad] bg-[#fdf2f0] p-4 text-sm text-[#8c2718]">
            <span>{{ errorMsg() }}</span>
            <button
              type="button"
              (click)="loadDashboard(true)"
              class="min-h-[40px] rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#8c2718] shadow-xs"
            >
              Retry
            </button>
          </div>
        }

      @if (upcomingReminders().length > 0) {
        <div class="mt-6 rounded-2xl border border-[#b9d6c4] bg-[#f3f7f4] p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm font-semibold text-[#224733]">
              Upcoming Occasion Reminders ({{ upcomingReminders().length }})
            </p>
            <a routerLink="/occasions" class="text-xs font-semibold text-[#3d6b52] hover:underline">
              Manage occasions →
            </a>
          </div>
          <div class="mt-2.5 flex flex-wrap gap-2">
            @for (rem of upcomingReminders(); track rem.id) {
              <span class="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#224733]">
                {{ rem.recipientName }} • {{ rem.occasionType }}
                ({{ rem.daysLeft === 0 ? 'Today!' : 'in ' + rem.daysLeft + ' days' }})
              </span>
            }
          </div>
        </div>
      }

      @if (loading()) {
        <div class="mt-8 grid gap-6 md:grid-cols-2">
          @for (item of [1, 2, 3, 4]; track item) {
            <div class="h-52 animate-pulse rounded-2xl border border-[#e8e2da] bg-white p-6">
              <div class="h-5 w-40 rounded bg-[#efe9e0]"></div>
              <div class="mt-4 h-4 w-full rounded bg-[#f5efe8]"></div>
              <div class="mt-3 h-4 w-3/4 rounded bg-[#f5efe8]"></div>
            </div>
          }
        </div>
      } @else {
        <div class="mt-8 grid gap-6 lg:grid-cols-2">
          <!-- Recent Gift Searches -->
          <section class="rounded-2xl border border-[#e8e2da] bg-white p-5 sm:p-6">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">Recent Gift Searches</h2>
              <a routerLink="/quiz" class="shrink-0 text-xs font-semibold text-[#df5b33] hover:underline">New search</a>
            </div>
            @if (searches().length === 0) {
              <p class="mt-4 rounded-xl bg-[#faf8f5] p-4 text-sm text-[#786f67]">
                No gift searches yet. Take the 4-step quiz to get AI-powered matches.
              </p>
            } @else {
              <div class="mt-4 space-y-3">
                @for (search of searches().slice(0, 4); track search.id) {
                  <div class="rounded-xl border border-[#f0eae1] bg-[#faf8f5] p-3.5">
                    <div class="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                      <span class="min-w-0 text-sm font-semibold text-[#1a1816]">
                        {{ search.preferences.occasion }} for {{ search.preferences.recipientName || search.preferences.relationship }}
                      </span>
                      <span class="shrink-0 text-[11px] text-[#786f67]">
                        {{ search.createdAt | date: 'mediumDate' }}
                      </span>
                    </div>
                    <p class="mt-1 text-xs break-words text-[#453f3a]">
                      Interests: {{ search.preferences.interests.join(', ') }} • Max ₹{{ search.preferences.maxBudget }}
                    </p>
                  </div>
                }
              </div>
            }
          </section>

          <!-- Saved Wishlist -->
          <section class="rounded-2xl border border-[#e8e2da] bg-white p-5 sm:p-6">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">
                Saved Wishlist ({{ wishlist().length }})
              </h2>
              <a routerLink="/wishlist" class="shrink-0 text-xs font-semibold text-[#df5b33] hover:underline">View all</a>
            </div>
            @if (wishlist().length === 0) {
              <p class="mt-4 rounded-xl bg-[#faf8f5] p-4 text-sm text-[#786f67]">
                Save recommended products to compare prices and keep direct merchant links handy.
              </p>
            } @else {
              <div class="mt-4 space-y-3">
                @for (item of wishlist().slice(0, 4); track item.id) {
                  <div class="flex items-center justify-between gap-3 rounded-xl border border-[#f0eae1] bg-[#faf8f5] p-3">
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-sm font-semibold text-[#1a1816]">{{ item.title }}</p>
                      <p class="text-xs text-[#786f67]">
                        {{ item.merchant }} • {{ item.price !== null ? '₹' + item.price : 'Check price' }}
                      </p>
                    </div>
                    <a
                      [href]="item.productUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex min-h-[38px] shrink-0 items-center rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#df5b33] shadow-2xs hover:bg-[#fdf5f2]"
                    >
                      Open ↗
                    </a>
                  </div>
                }
              </div>
            }
          </section>

          <!-- Upcoming Occasions -->
          <section class="rounded-2xl border border-[#e8e2da] bg-white p-5 sm:p-6">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">
                Upcoming Occasions ({{ occasions().length }})
              </h2>
              <a routerLink="/occasions" class="shrink-0 text-xs font-semibold text-[#df5b33] hover:underline">Manage</a>
            </div>
            @if (occasions().length === 0) {
              <p class="mt-4 rounded-xl bg-[#faf8f5] p-4 text-sm text-[#786f67]">
                Add birthdays, anniversaries, and festivals to get timely reminders.
              </p>
            } @else {
              <div class="mt-4 space-y-3">
                @for (occ of occasions().slice(0, 4); track occ.id) {
                  <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f0eae1] bg-[#faf8f5] p-3.5">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-[#1a1816]">
                        {{ occ.recipientName }} — {{ occ.occasionType }}
                      </p>
                      <p class="text-xs text-[#786f67]">Date: {{ occ.occasionDate }}</p>
                    </div>
                    <span class="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#3d6b52]">
                      {{ occ.reminderEnabled ? occ.remindDaysBefore + 'd alert' : 'No alert' }}
                    </span>
                  </div>
                }
              </div>
            }
          </section>

          <!-- Shared Gift Plans -->
          <section class="rounded-2xl border border-[#e8e2da] bg-white p-5 sm:p-6">
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-['Fraunces'] text-xl font-semibold text-[#1a1816]">
                Shared Gift Plans ({{ plans().length }})
              </h2>
              <a routerLink="/plans" class="shrink-0 text-xs font-semibold text-[#df5b33] hover:underline">Open planner</a>
            </div>
            @if (plans().length === 0) {
              <p class="mt-4 rounded-xl bg-[#faf8f5] p-4 text-sm text-[#786f67]">
                Create a shared plan to collect gift ideas with friends or family.
              </p>
            } @else {
              <div class="mt-4 space-y-3">
                @for (plan of plans().slice(0, 4); track plan.id) {
                  <a
                    [routerLink]="['/plans']"
                    [queryParams]="{ plan: plan.id }"
                    class="block rounded-xl border border-[#f0eae1] bg-[#faf8f5] p-3.5 transition hover:border-[#df5b33]/40"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="min-w-0 text-sm font-semibold text-[#1a1816]">{{ plan.title }}</p>
                      <span class="shrink-0 text-xs font-medium text-[#3d6b52]">
                        {{ plan.ideas.length }} ideas
                      </span>
                    </div>
                    <p class="mt-1 text-xs text-[#786f67]">
                      For {{ plan.recipientName }} ({{ plan.occasion }}) • {{ plan.collaborators.length + 1 }} member(s)
                    </p>
                  </a>
                }
              </div>
            }
          </section>
        </div>
      }
      }
    </div>
  `,
})
export class DashboardComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly errorMsg = signal('');
  readonly profile = signal<UserProfile | null>(null);
  readonly searches = signal<GiftSearchHistory[]>([]);
  readonly wishlist = signal<WishlistItem[]>([]);
  readonly occasions = signal<Occasion[]>([]);
  readonly plans = signal<SharedPlan[]>([]);
  readonly upcomingReminders = signal<Occasion[]>([]);

  private loadedForUid: string | null = null;
  private activeRequest: Subscription | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.activeRequest?.unsubscribe();
    });

    effect(() => {
      const ready = this.auth.authReady();
      const uid = this.auth.user()?.uid ?? null;

      if (!ready) {
        this.loading.set(true);
        return;
      }

      if (!uid) {
        this.resetDashboardState();
        return;
      }

      if (this.loadedForUid !== uid) {
        this.loadDashboard();
      }
    });
  }

  loadDashboard(forceRefresh = false): void {
    const uid = this.auth.user()?.uid ?? null;
    if (!this.auth.authReady() || !uid) {
      return;
    }
    if (!forceRefresh && this.loadedForUid === uid && this.activeRequest) {
      return;
    }

    this.loadedForUid = uid;
    this.activeRequest?.unsubscribe();
    this.loading.set(true);
    this.errorMsg.set('');

    this.activeRequest = forkJoin({
      profile: this.api.getMyProfile().pipe(catchError(() => of(null))),
      searches: this.api.getSearchHistory().pipe(catchError(() => of([]))),
      wishlist: this.api.getWishlist().pipe(catchError(() => of([]))),
      occasions: this.api.getOccasions().pipe(catchError(() => of([]))),
      plans: this.api.getPlans().pipe(catchError(() => of([]))),
      reminders: this.api.getUpcomingReminders().pipe(catchError(() => of([]))),
    }).subscribe({
      next: (data) => {
        if (this.auth.user()?.uid !== uid) {
          return;
        }
        this.profile.set(data.profile);
        this.searches.set(data.searches);
        this.wishlist.set(data.wishlist);
        this.occasions.set(data.occasions);
        this.plans.set(data.plans);
        this.upcomingReminders.set(data.reminders);
        this.loading.set(false);
        this.activeRequest = null;
      },
      error: (err) => {
        this.errorMsg.set(err instanceof Error ? err.message : 'Failed to load dashboard.');
        this.loading.set(false);
        this.activeRequest = null;
      },
    });
  }

  private resetDashboardState(): void {
    this.activeRequest?.unsubscribe();
    this.activeRequest = null;
    this.loadedForUid = null;
    this.profile.set(null);
    this.searches.set([]);
    this.wishlist.set([]);
    this.occasions.set([]);
    this.plans.set([]);
    this.upcomingReminders.set([]);
    this.errorMsg.set('');
    this.loading.set(false);
  }
}