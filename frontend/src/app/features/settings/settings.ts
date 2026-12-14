import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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
        <!-- Account and email -->
        <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8">
          <h2 class="font-['Fraunces'] text-xl text-[#35251F]">Account</h2>
          <p class="mt-2 text-sm text-[#35251F]">Signed in as {{ auth.user()?.email }}</p>
          @if (emailVerified()) {
            <p class="mt-2 text-sm text-[#795747]">Email verified. You can send shared-plan invitations.</p>
          } @else {
            <p class="mt-2 text-sm text-[#795747]" role="status">
              Your email is not verified yet. Check your inbox for the verification link to send
              shared-plan invitations.
            </p>
          }
          <p class="mt-4 text-sm">
            <a routerLink="/profile" class="border-b border-[#35251F]/60 pb-0.5 text-[#35251F] hover:border-[#35251F]">
              Edit your profile →
            </a>
          </p>
        </div>

        <!-- Adult content -->
        <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8" aria-labelledby="adult-settings-title">
          <h2 id="adult-settings-title" class="font-['Fraunces'] text-xl text-[#35251F]">Adult gift suggestions</h2>
          <p class="mt-2 text-sm leading-relaxed text-[#795747]">
            Adult items are hidden by default. They can appear only if you confirm you are 18 or older,
            and only for partner gift searches where the recipient is 21 or older. You can withdraw
            consent at any time.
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
    readonly auth = inject(AuthService);

    readonly saving = signal(false);
    readonly errorMsg = signal('');
    readonly ageConfirmed = signal(false);
    readonly adultConfirmed = signal(false);
    readonly emailVerified = computed(() => this.auth.user()?.emailVerified === true);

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