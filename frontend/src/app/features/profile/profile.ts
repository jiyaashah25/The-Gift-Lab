import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
    selector: 'app-profile',
    standalone: true,
    imports: [ReactiveFormsModule],
    template: `
    <section class="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:px-8">
      <p class="text-xs font-medium tracking-[0.22em] text-[#795747] uppercase">Your account</p>
      <h1 class="mt-2 font-['Fraunces'] text-3xl font-normal text-[#35251F] sm:text-4xl">Profile</h1>
      <p class="mt-2 text-sm text-[#795747]">
        How your name and details appear across The Gift Lab. Email and sign-in settings are on the
        Settings page.
      </p>

      @if (errorMsg()) {
        <div role="alert" class="mt-6 border border-[#795747] bg-[#F8F3EC] p-3.5 text-xs font-medium text-[#35251F]">
          {{ errorMsg() }}
        </div>
      }

      @if (loading()) {
        <p class="mt-8 text-sm text-[#795747]" role="status">Loading your profile...</p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="onSave()" class="mt-8 space-y-6 border border-[#B99B83]/50 bg-[#FFFFFF] p-6 sm:p-8">
          <div>
            <label for="profile-name" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">Full name</label>
            <input id="profile-name" type="text" formControlName="name" autocomplete="name"
              class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] outline-none focus:border-[#35251F]" />
            @if (form.controls.name.touched && form.controls.name.invalid) {
              <p class="mt-1.5 text-xs text-[#795747]">Please enter a name between 2 and 80 characters.</p>
            }
          </div>

          <div>
            <label for="profile-bio" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">About you</label>
            <textarea id="profile-bio" rows="3" formControlName="bio" maxlength="300"
              class="mt-2 w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] outline-none focus:border-[#35251F]"></textarea>
          </div>

          <div>
            <label for="profile-currency" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">Preferred currency</label>
            <select id="profile-currency" formControlName="preferredCurrency"
              class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] outline-none focus:border-[#35251F]">
              <option value="INR">Indian Rupee (INR)</option>
              <option value="USD">US Dollar (USD)</option>
            </select>
          </div>

          <div>
            <label for="profile-notify" class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase">Reminder email</label>
            <input id="profile-notify" type="email" formControlName="notificationEmail" autocomplete="email"
              class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] outline-none focus:border-[#35251F]" />
            <p class="mt-1.5 text-xs text-[#795747]">Leave blank to use your sign-in email.</p>
            @if (form.controls.notificationEmail.touched && form.controls.notificationEmail.invalid) {
              <p class="mt-1.5 text-xs text-[#795747]">Enter a valid email address or leave it blank.</p>
            }
          </div>

          <div class="flex justify-end">
            <button type="submit" [disabled]="saving()"
              class="min-h-[44px] rounded-[2px] bg-[#35251F] px-6 py-2.5 text-sm font-medium text-[#FFFFFF] transition hover:bg-[#795747] disabled:opacity-60">
              {{ saving() ? 'Saving...' : 'Save profile' }}
            </button>
          </div>
        </form>
      }
    </section>
  `,
})
export class ProfileComponent implements OnInit {
    private readonly fb = inject(FormBuilder);
    private readonly api = inject(ApiService);
    private readonly toast = inject(ToastService);
    readonly auth = inject(AuthService);

    readonly loading = signal(true);
    readonly saving = signal(false);
    readonly errorMsg = signal('');

    readonly form = this.fb.nonNullable.group({
        name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
        bio: ['', Validators.maxLength(300)],
        preferredCurrency: ['INR' as 'INR' | 'USD'],
        notificationEmail: ['', Validators.email],
    });

    async ngOnInit(): Promise<void> {
        try {
            const profile = await firstValueFrom(this.api.getMyProfile());
            this.form.patchValue({
                name: profile.name ?? '',
                bio: profile.bio ?? '',
                preferredCurrency: profile.preferredCurrency ?? 'INR',
                notificationEmail: profile.notificationEmail ?? '',
            });
        } catch (err) {
            this.errorMsg.set(err instanceof Error ? err.message : 'Could not load your profile.');
        } finally {
            this.loading.set(false);
        }
    }

    async onSave(): Promise<void> {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            return;
        }
        this.saving.set(true);
        try {
            const value = this.form.getRawValue();
            await firstValueFrom(
                this.api.updateMyProfile({
                    name: value.name.trim(),
                    bio: value.bio.trim(),
                    preferredCurrency: value.preferredCurrency,
                    notificationEmail: value.notificationEmail.trim(),
                })
            );
            this.toast.success('Profile saved.');
        } catch (err) {
            this.toast.error(err instanceof Error ? err.message : 'Could not save your profile.');
        } finally {
            this.saving.set(false);
        }
    }
}