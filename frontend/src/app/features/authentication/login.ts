import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center px-4 py-8 sm:py-12">
      <div class="rounded-3xl border border-[#e8e2da] bg-white p-5 shadow-sm sm:p-8">
        <p class="text-xs font-semibold tracking-wider text-[#df5b33] uppercase">Welcome back</p>
        <h1 class="mt-1 font-['Fraunces'] text-2xl font-semibold text-[#1a1816]">
          Sign in to The Gift Lab
        </h1>
        <p class="mt-1.5 text-sm text-[#453f3a]">
          Access your gift searches, wishlist, shared plans, and occasion reminders.
        </p>

        @if (!auth.isFirebaseConfigured()) {
          <div class="mt-5 rounded-xl border border-[#f2d0c4] bg-[#fdf5f2] p-3.5 text-xs leading-relaxed text-[#8c2718]">
            <strong>Setup required:</strong> Add your Firebase Web SDK keys in
            <code>frontend/src/environments/environment.ts</code> to enable authentication.
          </div>
        }

        @if (errorMsg()) {
          <div class="mt-4 rounded-xl border border-[#f1b8ad] bg-[#fdf2f0] p-3 text-xs font-medium text-[#8c2718]">
            {{ errorMsg() }}
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="mt-6 space-y-4">
          <div>
            <label for="login-email" class="block text-xs font-semibold text-[#453f3a]">Email</label>
            <input
              id="login-email"
              type="email"
              formControlName="email"
              placeholder="you@example.com"
              class="mt-1.5 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm text-[#1a1816] outline-none focus:border-[#df5b33] focus:bg-white"
            />
            @if (form.controls.email.touched && form.controls.email.invalid) {
              <p class="mt-1 text-xs text-[#a53517]">Enter a valid email address.</p>
            }
          </div>

          <div>
            <label for="login-password" class="block text-xs font-semibold text-[#453f3a]">Password</label>
            <input
              id="login-password"
              type="password"
              formControlName="password"
              placeholder="••••••••"
              class="mt-1.5 w-full rounded-xl border border-[#dfd7cd] bg-[#faf8f5] px-3.5 py-2.5 text-sm text-[#1a1816] outline-none focus:border-[#df5b33] focus:bg-white"
            />
            @if (form.controls.password.touched && form.controls.password.invalid) {
              <p class="mt-1 text-xs text-[#a53517]">Password must be at least 6 characters.</p>
            }
          </div>

          <button
            type="submit"
            [disabled]="loading()"
            class="min-h-[44px] w-full rounded-xl bg-[#df5b33] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#c84520] disabled:opacity-60"
          >
            {{ loading() ? 'Signing in...' : 'Sign In' }}
          </button>
        </form>

        <div class="my-5 flex items-center gap-3 text-xs text-[#786f67]">
          <span class="h-px flex-1 bg-[#e8e2da]"></span>
          <span>or</span>
          <span class="h-px flex-1 bg-[#e8e2da]"></span>
        </div>

        <button
          type="button"
          (click)="onGoogleLogin()"
          [disabled]="loading()"
          class="min-h-[44px] w-full rounded-xl border border-[#dfd7cd] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a1816] transition hover:bg-[#f5efe8] disabled:opacity-60"
        >
          Continue with Google
        </button>

        <p class="mt-6 text-center text-xs text-[#453f3a]">
          New to The Gift Lab?
          <a
            routerLink="/signup"
            [queryParams]="redirectParam() ? { redirect: redirectParam() } : null"
            class="font-semibold text-[#df5b33] hover:underline"
          >
            Create an account
          </a>
        </p>
      </div>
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
  readonly redirectParam = signal(this.route.snapshot.queryParamMap.get('redirect'));

  readonly form = this.fb.nonNullable.group({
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

