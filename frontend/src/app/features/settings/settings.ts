import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
    selector: 'app-settings',
    standalone: true,
    imports: [RouterLink],
    template: `
    <section class="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:px-8">
      <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">Your account</p>
      <h1 class="mt-2 font-['Fraunces'] text-3xl font-normal text-[#35251F] sm:text-4xl">Settings</h1>

      @if (errorMsg()) {
        <div role="alert" class="mt-6 border border-[#795747] bg-[#F8F3EC] p-3.5 text-xs font-medium text-[#35251F]">
          {{ errorMsg() }}
        </div>
      }

      <div class="mt-8 space-y-6">
        <!-- Account & Security -->
        <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 class="font-['Fraunces'] text-xl text-[#35251F]">Account &amp; Security</h2>
              <p class="mt-1 text-sm text-[#795747]">Manage your sign-in email, password reset, and session.</p>
            </div>
            <span
              class="rounded-[2px] border px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider"
              [class]="emailVerified() ? 'border-[#35251F]/30 bg-[#F8F3EC] text-[#35251F]' : 'border-[#B99B83] bg-[#F8F3EC] text-[#795747]'"
            >
              {{ emailVerified() ? 'Email Verified' : 'Unverified' }}
            </span>
          </div>

          <p class="mt-4 text-sm text-[#35251F]">
            Signed in as <strong class="font-medium break-all">{{ auth.user()?.email }}</strong>
          </p>
          @if (!emailVerified()) {
            <p class="mt-2 text-xs leading-relaxed text-[#795747]" role="status">
              Your email is not verified yet. Check your inbox for the verification link to send shared-plan invitations.
            </p>
          }

          <div class="mt-5 flex flex-wrap items-center gap-3 border-t border-[#E9DCCE] pt-5">
            <a
              routerLink="/profile"
              class="inline-flex min-h-[40px] items-center rounded-[2px] border border-[#B99B83] px-4 py-2 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC]"
            >
              Edit Profile →
            </a>
            <button
              type="button"
              (click)="onSendPasswordReset()"
              [disabled]="resetSending()"
              class="min-h-[40px] rounded-[2px] border border-[#B99B83] px-4 py-2 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC] disabled:opacity-60"
            >
              {{ resetSending() ? 'Sending...' : 'Send Password Reset Email' }}
            </button>
            <button
              type="button"
              (click)="onSignOut()"
              class="min-h-[40px] rounded-[2px] border border-[#795747]/50 px-4 py-2 text-xs font-medium text-[#795747] transition hover:border-[#35251F] hover:text-[#35251F]"
            >
              Sign Out
            </button>
            <button
              type="button"
              (click)="confirmingDelete.set(!confirmingDelete())"
              class="min-h-[40px] rounded-[2px] border border-red-800/40 px-4 py-2 text-xs font-medium text-red-900 transition hover:border-red-900 hover:bg-red-50"
            >
              Delete Account
            </button>
          </div>
          @if (confirmingDelete()) {
            <div class="mt-4 border border-red-800/40 bg-red-50/60 p-4 text-xs leading-relaxed text-[#35251F]">
              <p class="font-medium text-red-900">
                Permanently delete your account data?
              </p>
              <p class="mt-1 text-[#795747]">
                This will permanently remove your profile, saved wishlist, occasions, shared plans, and saved quiz history. This cannot be undone.
              </p>
              <div class="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  (click)="onDeleteAccount()"
                  [disabled]="deletingAccount()"
                  class="min-h-[36px] rounded-[2px] bg-red-900 px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-red-800 disabled:opacity-60"
                >
                  {{ deletingAccount() ? 'Deleting...' : 'Yes, Delete My Data' }}
                </button>
                <button
                  type="button"
                  (click)="confirmingDelete.set(false)"
                  [disabled]="deletingAccount()"
                  class="min-h-[36px] rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#35251F]"
                >
                  Cancel
                </button>
              </div>
            </div>
          }
        </div>

        <!-- Regional Preferences -->
        <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8">
          <h2 class="font-['Fraunces'] text-xl text-[#35251F]">Regional Preferences</h2>
          <p class="mt-2 text-sm leading-relaxed text-[#795747]">
            Display prices convert automatically using live exchange rates, while original merchant checkout prices
            remain in the store&apos;s currency.
          </p>
          <p class="mt-4 text-sm">
            <a routerLink="/profile" class="border-b border-[#35251F]/60 pb-0.5 text-[#35251F] hover:border-[#35251F]">
              Change preferred currency in Profile →
            </a>
          </p>
        </div>

        <!-- Privacy & Data -->
        <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8">
          <h2 class="font-['Fraunces'] text-xl text-[#35251F]">Privacy &amp; Data</h2>
          <ul class="mt-3 space-y-2 text-sm leading-relaxed text-[#795747]">
            <li>• <strong class="font-medium text-[#35251F]">Profile &amp; Quiz Data:</strong> Stored securely in your account so you can revisit saved gifts and search history.</li>
            <li>• <strong class="font-medium text-[#35251F]">Gemini AI Transparency:</strong> Gemini receives your quiz preferences (relationship, occasion, interests, personality, budget, and optional notes) to interpret gifting intent; it never invents or verifies products.</li>
            <li>• <strong class="font-medium text-[#35251F]">Product Verification:</strong> Verified listings reflect live merchant feeds; indicative listings show last-checked reference prices.</li>
          </ul>
          <div class="mt-5 border-t border-[#E9DCCE] pt-4">
            <button
              type="button"
              (click)="onClearSearchHistory()"
              [disabled]="clearingHistory()"
              class="min-h-[40px] rounded-[2px] border border-[#B99B83] px-4 py-2 text-xs font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#F8F3EC] disabled:opacity-60"
            >
              {{ clearingHistory() ? 'Clearing...' : 'Clear Saved Quiz History' }}
            </button>
          </div>
        </div>

        <!-- Adult content -->
        <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8" aria-labelledby="adult-settings-title">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <h2 id="adult-settings-title" class="font-['Fraunces'] text-xl text-[#35251F]">Adult gift suggestions</h2>
            <span
              class="rounded-[2px] border px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider"
              [class]="adultConfirmed() ? 'border-[#35251F] bg-[#35251F] text-[#FFFFFF]' : 'border-[#B99B83] bg-[#F8F3EC] text-[#795747]'"
            >
              {{ adultConfirmed() ? 'Enabled' : 'Disabled' }}
            </span>
          </div>
          <p class="mt-2 text-sm leading-relaxed text-[#795747]">
            Adult items are hidden by default. Confirming you are 18+ does not automatically make all adult or
            intimate products eligible: restricted intimate gifts still require an exact, verified recipient age of
            21 or older (broad age groups and unknown ages never qualify) and an eligible relationship (Boyfriend,
            Girlfriend, Husband, or Wife). You can withdraw consent at any time.
          </p>

          @if (adultConfirmed()) {
            <p class="mt-4 text-sm text-[#35251F]">Status: confirmed. Adult items may appear in eligible searches.</p>
            <button type="button" (click)="withdrawAdultConsent()" [disabled]="saving()"
              class="mt-4 min-h-[44px] rounded-[2px] border border-[#795747] bg-[#F8F3EC] px-5 py-2.5 text-sm font-medium text-[#35251F] transition hover:bg-[#E9DCCE] disabled:opacity-60">
              Withdraw consent
            </button>
          } @else {
            <p class="mt-4 text-sm text-[#35251F]">Status: not confirmed. Adult items are hidden.</p>
            <label class="mt-4 flex items-start gap-3 text-sm text-[#35251F]">
              <input type="checkbox" class="mt-1" [checked]="ageConfirmed()" (change)="ageConfirmed.set($any($event.target).checked)" />
              <span>I confirm I am 18 years of age or older.</span>
            </label>
            <button type="button" (click)="confirmAdultConsent()" [disabled]="saving() || !ageConfirmed()"
              class="mt-4 min-h-[44px] rounded-[2px] bg-[#35251F] px-5 py-2.5 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-60">
              Turn on adult suggestions
            </button>
          }
        </div>
      </div>
    </section>
  `,
})
export class SettingsComponent implements OnInit {
    private readonly api = inject(ApiService);
    private readonly toast = inject(ToastService);
    private readonly router = inject(Router);
    readonly auth = inject(AuthService);

    readonly saving = signal(false);
    readonly resetSending = signal(false);
    readonly clearingHistory = signal(false);
    readonly confirmingDelete = signal(false);
    readonly deletingAccount = signal(false);
    readonly errorMsg = signal('');
    readonly ageConfirmed = signal(false);
    readonly adultConfirmed = signal(false);
    readonly emailVerified = computed(() => this.auth.user()?.emailVerified === true);

    async onSendPasswordReset(): Promise<void> {
        const email = this.auth.user()?.email;
        if (!email || this.resetSending()) return;
        this.resetSending.set(true);
        try {
            await this.auth.requestPasswordReset(email);
            this.toast.success(`Password reset email sent to ${email}.`);
        } catch (err) {
            this.toast.error(err instanceof Error ? err.message : 'Could not send password reset email.');
        } finally {
            this.resetSending.set(false);
        }
    }

    async onSignOut(): Promise<void> {
        await this.auth.logout();
        await this.router.navigateByUrl('/login');
    }

    async onClearSearchHistory(): Promise<void> {
        if (this.clearingHistory()) return;
        this.clearingHistory.set(true);
        try {
            const res = await firstValueFrom(this.api.clearSearchHistory());
            this.toast.success(
                res.deletedCount > 0
                    ? `Cleared ${res.deletedCount} saved ${res.deletedCount === 1 ? 'search' : 'searches'}.`
                    : 'Your saved quiz history is already empty.'
            );
        } catch (err) {
            this.toast.error(err instanceof Error ? err.message : 'Could not clear quiz history.');
        } finally {
            this.clearingHistory.set(false);
        }
    }

    async onDeleteAccount(): Promise<void> {
        if (this.deletingAccount()) return;
        this.deletingAccount.set(true);
        try {
            await firstValueFrom(this.api.deleteMyAccount());
            await this.auth.logout();
            this.toast.success('Your account data has been deleted.');
            await this.router.navigateByUrl('/login');
        } catch (err) {
            this.toast.error(err instanceof Error ? err.message : 'Could not delete your account data.');
        } finally {
            this.deletingAccount.set(false);
        }
    }

    async ngOnInit(): Promise<void> {
        try {
            const profile = await firstValueFrom(this.api.getMyProfile());
            this.adultConfirmed.set(profile.adultConsent?.confirmed === true);
        } catch (err) {
            this.errorMsg.set(err instanceof Error ? err.message : 'Could not load your settings.');
        }
    }

    async confirmAdultConsent(): Promise<void> {
        // The checkbox is required: without an explicit 18+ confirmation, nothing is sent.
        if (!this.ageConfirmed()) {
            this.errorMsg.set('Please confirm you are 18 or older to turn on adult suggestions.');
            return;
        }
        await this.saveConsent(true);
    }

    async withdrawAdultConsent(): Promise<void> {
        await this.saveConsent(false);
    }

    private async saveConsent(confirmed: boolean): Promise<void> {
        this.saving.set(true);
        this.errorMsg.set('');
        try {
            await firstValueFrom(this.api.updateMyProfile({ adultConsent: confirmed }));
            this.adultConfirmed.set(confirmed);
            this.ageConfirmed.set(false);
            this.toast.success(confirmed ? 'Adult suggestions turned on.' : 'Adult suggestions turned off.');
        } catch (err) {
            this.errorMsg.set(err instanceof Error ? err.message : 'Could not save your settings.');
        } finally {
            this.saving.set(false);
        }
    }
}