import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiService } from '../../core/services/api.service';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      .auth-heading {
        font-variation-settings: 'WONK' 0, 'SOFT' 0;
      }
    `,
  ],
  template: `
    <div class="overflow-x-hidden bg-[#F8F3EC] text-[#35251F]">
      <section class="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
        <div class="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
          <!-- Left Editorial Showcase (Desktop secondary, Mobile below form) -->
          <div class="order-2 flex min-w-0 flex-col justify-between border border-[#B99B83]/45 bg-[#E9DCCE] p-5 sm:p-8 lg:order-1 lg:col-span-6 lg:p-10">
            <div>
              <p class="text-[11px] font-medium tracking-[0.22em] text-[#795747] uppercase">
                Begin Your Studio · Get Started
              </p>
              <h2 class="auth-heading mt-3 font-['Fraunces'] text-2xl leading-[1.12] font-normal text-[#35251F] sm:text-4xl">
                Meaningful gifting, curated with
                <em class="font-normal italic text-[#795747]">quiet certainty.</em>
              </h2>
              <p class="mt-3 max-w-lg text-sm leading-relaxed text-[#795747]">
                Create your personal space to run tailored Gift Finder quizzes, save verified
                present ideas, plan group gifts with friends, and get timely email reminders.
              </p>
            </div>

            <div class="my-7 overflow-hidden border border-[#B99B83]/40 bg-[#F8F3EC]">
              <img
                src="/assets/landing/personal-gifting-moment.jpg"
                alt="Hands tying a chocolate-brown grosgrain ribbon around an ivory linen gift box over oak wood"
                class="aspect-[16/10] w-full object-cover object-center"
              />
            </div>

            <dl class="divide-y divide-[#B99B83]/45 border-t border-[#B99B83]/45 text-xs">
              <div class="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <dt class="font-['Fraunces'] text-sm text-[#35251F]">Tailored Scoring</dt>
                <dd class="text-[#795747]">Interest, personality &amp; budget fit</dd>
              </div>
              <div class="flex flex-col gap-0.5 pt-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <dt class="font-['Fraunces'] text-sm text-[#35251F]">Occasion Alerts</dt>
                <dd class="text-[#795747]">Automated 7d, 3d, 1d &amp; day-of emails</dd>
              </div>
            </dl>
          </div>

          <!-- Right Registration Card (Mobile first) -->
          <div class="order-1 flex min-w-0 flex-col justify-center lg:order-2 lg:col-span-6">
            <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-5 sm:p-10">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-[11px] font-medium tracking-[0.22em] text-[#795747] uppercase">
                  Join The Gift Lab
                </p>
                <a
                  routerLink="/"
                  class="border-b border-[#795747]/50 pb-0.5 text-xs font-medium text-[#795747] transition hover:border-[#35251F] hover:text-[#35251F]"
                >
                  ← Home
                </a>
              </div>

              <h1 class="auth-heading mt-3 font-['Fraunces'] text-3xl leading-[1.12] font-normal text-[#35251F] sm:text-4xl">
                Create your account
              </h1>
              <p class="mt-2 text-sm leading-relaxed text-[#795747]">
                Save gift ideas, collaborate on shared plans, and never miss an upcoming occasion.
              </p>

              @if (!auth.isFirebaseConfigured()) {
                <div class="mt-5 rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] p-3.5 text-xs leading-relaxed text-[#35251F]">
                  <strong>Setup required:</strong> Add your Firebase Web SDK keys in
                  <code>frontend/src/environments/environment.ts</code> to enable registration.
                </div>
              }

              @if (errorMsg()) {
                <div
                  role="alert"
                  class="mt-5 rounded-[2px] border border-[#795747] bg-[#F8F3EC] p-3.5 text-xs font-medium text-[#35251F]"
                >
                  {{ errorMsg() }}
                </div>
              }

              <form [formGroup]="form" (ngSubmit)="onSubmit()" class="mt-6 space-y-5">
                <div>
                  <label
                    for="signup-name"
                    class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                  >
                    Full Name
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    formControlName="name"
                    autocomplete="name"
                    placeholder="Aarav Mehta"
                    class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#B99B83] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                  />
                  @if (form.controls.name.touched && form.controls.name.invalid) {
                    <p class="mt-1.5 text-xs text-[#795747]">
                      Please enter your name (min 2 characters).
                    </p>
                  }
                </div>

                <div>
                  <label
                    for="signup-email"
                    class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                  >
                    Email Address
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    formControlName="email"
                    autocomplete="email"
                    placeholder="you@example.com"
                    class="mt-2 min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-sm text-[#35251F] placeholder:text-[#B99B83] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                  />
                  @if (form.controls.email.touched && form.controls.email.invalid) {
                    <p class="mt-1.5 text-xs text-[#795747]">Enter a valid email address.</p>
                  }
                </div>

                <div>
                  <label
                    for="signup-password"
                    class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                  >
                    Password
                  </label>
                  <div class="relative mt-2">
                    <input
                      id="signup-password"
                      [type]="showPassword() ? 'text' : 'password'"
                      formControlName="password"
                      autocomplete="new-password"
                      placeholder="At least 6 characters"
                      class="min-h-[44px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 py-2.5 pr-16 pl-3.5 text-sm text-[#35251F] placeholder:text-[#B99B83] outline-none transition focus:border-[#35251F] focus:bg-[#FFFFFF]"
                    />
                    <button
                      type="button"
                      (click)="showPassword.set(!showPassword())"
                      [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                      [attr.aria-pressed]="showPassword()"
                      class="absolute inset-y-0 right-0 flex min-w-[56px] items-center justify-center px-3 text-xs font-medium text-[#795747] transition hover:text-[#35251F]"
                    >
                      {{ showPassword() ? 'Hide' : 'Show' }}
                    </button>
                  </div>
                  @if (form.controls.password.touched && form.controls.password.invalid) {
                    <p class="mt-1.5 text-xs text-[#795747]">
                      Password must be at least 6 characters.
                    </p>
                  }
                </div>

                <button
                  type="submit"
                  [disabled]="loading()"
                  class="inline-flex min-h-[46px] w-full items-center justify-center rounded-[2px] bg-[#35251F] px-6 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition duration-200 hover:bg-[#795747] active:scale-[0.98] disabled:opacity-60"
                >
                  {{ loading() ? 'Creating account...' : 'Create Account' }}
                </button>
              </form>

              <p class="mt-7 border-t border-[#E9DCCE] pt-5 text-center text-xs text-[#795747]">
                Already have an account?
                <a
                  routerLink="/login"
                  [queryParams]="redirectParam() ? { redirect: redirectParam() } : null"
                  class="ml-1 border-b border-[#35251F]/60 pb-0.5 font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
                >
                  Log in →
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class SignupComponent {
  private readonly fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly loading = signal(false);
  readonly errorMsg = signal('');
  readonly showPassword = signal(false);
  readonly redirectParam = signal(this.route.snapshot.queryParamMap.get('redirect'));

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  async onSubmit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMsg.set('');

    try {
      const { name, email, password } = this.form.getRawValue();
      await this.auth.signup(name, email, password);

      // Provision Firestore user profile on the backend (non-blocking if backend is offline)
      try {
        await firstValueFrom(this.api.updateMyProfile({ name }));
      } catch {
        // Profile will auto-provision on first /users/me fetch
      }

      this.toast.success('Welcome to The Gift Lab!');
      const redirect = this.route.snapshot.queryParamMap.get('redirect') || '/quiz';
      await this.router.navigateByUrl(redirect);
    } catch (err) {
      this.errorMsg.set(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      this.loading.set(false);
    }
  }
}
