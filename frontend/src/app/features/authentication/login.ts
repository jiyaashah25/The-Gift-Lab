import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-login',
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
                The Gift Lab · Editorial Curation
              </p>
              <h2 class="auth-heading mt-3 font-['Fraunces'] text-2xl leading-[1.12] font-normal text-[#35251F] sm:text-4xl">
                Return to your thoughtful
                <em class="font-normal italic text-[#795747]">gifting studio.</em>
              </h2>
              <p class="mt-3 max-w-lg text-sm leading-relaxed text-[#795747]">
                Pick up right where you left off — review personalized match scores, compare
                shortlisted presents, manage shared plans, and keep upcoming celebrations on track.
              </p>
            </div>

            <div class="my-7 overflow-hidden border border-[#B99B83]/40 bg-[#F8F3EC]">
              <img
                src="/assets/landing/hero-gifting.jpg"
                alt="Kraft and linen gift box wrapped in dark brown ribbon with a warm cream wax seal"
                class="aspect-[16/10] w-full object-cover object-center"
              />
            </div>

            <dl class="grid grid-cols-1 gap-4 border-t border-[#B99B83]/50 pt-5 text-xs sm:grid-cols-2">
              <div>
                <dt class="font-medium tracking-[0.14em] text-[#795747] uppercase">Verified Picks</dt>
                <dd class="mt-1 font-['Fraunces'] text-base text-[#35251F]">
                  Authentic merchant links
                </dd>
              </div>
              <div>
                <dt class="font-medium tracking-[0.14em] text-[#795747] uppercase">Always Ready</dt>
                <dd class="mt-1 font-['Fraunces'] text-base text-[#35251F]">
                  Saved wishlists &amp; reminders
                </dd>
              </div>
            </dl>
          </div>

          <!-- Right Sign-In Card (Mobile first) -->
          <div class="order-1 flex min-w-0 flex-col justify-center lg:order-2 lg:col-span-6">
            <div class="border border-[#B99B83]/50 bg-[#FFFFFF] p-5 sm:p-10">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-[11px] font-medium tracking-[0.22em] text-[#795747] uppercase">
                  Welcome Back
                </p>
                <a
                  routerLink="/"
                  class="border-b border-[#795747]/50 pb-0.5 text-xs font-medium text-[#795747] transition hover:border-[#35251F] hover:text-[#35251F]"
                >
                  ← Home
                </a>
              </div>

              <h1 class="auth-heading mt-3 font-['Fraunces'] text-3xl leading-[1.12] font-normal text-[#35251F] sm:text-4xl">
                Sign in to The Gift Lab
              </h1>
              <p class="mt-2 text-sm leading-relaxed text-[#795747]">
                Access your saved gift searches, wishlist curation, shared plans, and occasion alerts.
              </p>

              @if (!auth.isFirebaseConfigured()) {
                <div class="mt-5 rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] p-3.5 text-xs leading-relaxed text-[#35251F]">
                  <strong>Setup required:</strong> Add your Firebase Web SDK keys in
                  <code>frontend/src/environments/environment.ts</code> to enable authentication.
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

              @if (resetMessage()) {
                <div
                  role="status"
                  aria-live="polite"
                  class="mt-5 rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] p-3.5 text-xs leading-relaxed text-[#35251F]"
                >
                  {{ resetMessage() }}
                </div>
              }

              <form [formGroup]="form" (ngSubmit)="onSubmit()" class="mt-6 space-y-5">
                <div>
                  <label
                    for="login-email"
                    class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    formControlName="email"
                    (input)="clearFeedback()"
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
                    for="login-password"
                    class="block text-xs font-medium tracking-[0.12em] text-[#35251F] uppercase"
                  >
                    Password
                  </label>
                  <div class="relative mt-2">
                    <input
                      id="login-password"
                      [type]="showPassword() ? 'text' : 'password'"
                      formControlName="password"
                      autocomplete="current-password"
                      placeholder="Enter your password"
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
                  <div class="mt-2 text-right">
                    <button
                      type="button"
                      (click)="onForgotPassword()"
                      [disabled]="loading()"
                      class="min-h-[32px] text-xs font-medium text-[#795747] underline decoration-[#B99B83] underline-offset-4 transition hover:text-[#35251F] disabled:opacity-60"
                    >
                      Forgot password?
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  [disabled]="loading()"
                  class="inline-flex min-h-[46px] w-full items-center justify-center rounded-[2px] bg-[#35251F] px-6 py-3 text-sm font-medium tracking-wide text-[#FFFFFF] transition duration-200 hover:bg-[#795747] active:scale-[0.98] disabled:opacity-60"
                >
                  {{ loading() ? 'Signing in...' : 'Sign In' }}
                </button>
              </form>

              <div class="my-6 flex items-center gap-3 text-[11px] font-medium tracking-[0.16em] text-[#B99B83] uppercase">
                <span class="h-px flex-1 bg-[#B99B83]/45"></span>
                <span>or</span>
                <span class="h-px flex-1 bg-[#B99B83]/45"></span>
              </div>

              <button
                type="button"
                (click)="onGoogleLogin()"
                [disabled]="loading()"
                class="inline-flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] px-5 py-2.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE]/45 active:scale-[0.98] disabled:opacity-60"
              >
                <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#35251F"
                    d="M21.35 11.1H12v2.98h5.35c-.23 1.48-1.74 4.35-5.35 4.35-3.22 0-5.85-2.67-5.85-5.95s2.63-5.95 5.85-5.95c1.83 0 3.06.78 3.76 1.45l2.56-2.48C16.69 3.98 14.56 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.19 0 8.63-3.65 8.63-8.79 0-.59-.06-1.04-.28-1.11z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <p class="mt-7 border-t border-[#E9DCCE] pt-5 text-center text-xs text-[#795747]">
                New to The Gift Lab?
                <a
                  routerLink="/signup"
                  [queryParams]="redirectParam() ? { redirect: redirectParam() } : null"
                  class="ml-1 border-b border-[#35251F]/60 pb-0.5 font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747]"
                >
                  Create an account →
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  readonly loading = signal(false);
  readonly errorMsg = signal('');
  readonly resetMessage = signal('');
  readonly showPassword = signal(false);
  readonly redirectParam = signal(this.route.snapshot.queryParamMap.get('redirect'));

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  clearFeedback(): void {
    this.errorMsg.set('');
    this.resetMessage.set('');
  }

  async onForgotPassword(): Promise<void> {
    const emailControl = this.form.controls.email;
    this.clearFeedback();

    if (emailControl.invalid) {
      emailControl.markAsTouched();
      return;
    }

    this.loading.set(true);
    try {
      await this.auth.requestPasswordReset(emailControl.value.trim());
      this.resetMessage.set(
        'If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder.'
      );
    } catch (err) {
      this.errorMsg.set(err instanceof Error ? err.message : 'Unable to send a password reset email.');
    } finally {
      this.loading.set(false);
    }
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMsg.set('');

    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.login(email, password);
      this.toast.success('Signed in successfully!');
      const redirect = this.route.snapshot.queryParamMap.get('redirect') || '/dashboard';
      await this.router.navigateByUrl(redirect);
    } catch (err) {
      this.errorMsg.set(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      this.loading.set(false);
    }
  }

  async onGoogleLogin(): Promise<void> {
    this.loading.set(true);
    this.errorMsg.set('');
    try {
      await this.auth.loginWithGoogle();
      this.toast.success('Signed in with Google!');
      const redirect = this.route.snapshot.queryParamMap.get('redirect') || '/dashboard';
      await this.router.navigateByUrl(redirect);
    } catch (err) {
      this.errorMsg.set(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      this.loading.set(false);
    }
  }
}
