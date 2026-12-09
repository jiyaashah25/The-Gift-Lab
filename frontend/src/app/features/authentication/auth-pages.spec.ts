import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { LoginComponent } from './login';
import { SignupComponent } from './signup';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

describe('LoginComponent & SignupComponent', () => {
  let authSpy: {
    isFirebaseConfigured: ReturnType<typeof signal<boolean>>;
    login: ReturnType<typeof vi.fn>;
    requestPasswordReset: ReturnType<typeof vi.fn>;
    signup: ReturnType<typeof vi.fn>;
    loginWithGoogle: ReturnType<typeof vi.fn>;
  };
  let apiSpy: {
    updateMyProfile: ReturnType<typeof vi.fn>;
  };
  let toastSpy: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    authSpy = {
      isFirebaseConfigured: signal(true),
      login: vi.fn().mockResolvedValue({ uid: 'u1' }),
      requestPasswordReset: vi.fn().mockResolvedValue(undefined),
      signup: vi.fn().mockResolvedValue({ uid: 'u1' }),
      loginWithGoogle: vi.fn().mockResolvedValue({ uid: 'u1' }),
    };
    apiSpy = {
      updateMyProfile: vi.fn(() => of({ uid: 'u1', name: 'Jiya Shah' })),
    };
    toastSpy = {
      success: vi.fn(),
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [LoginComponent, SignupComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authSpy },
        { provide: ApiService, useValue: apiSpy },
        { provide: ToastService, useValue: toastSpy },
      ],
    }).compileComponents();
  });

  it('LoginComponent toggles password visibility and signs in via email and Google', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Sign in to The Gift Lab');
    const pwInput = el.querySelector('#login-password') as HTMLInputElement;
    expect(pwInput.type).toBe('password');

    const toggleBtn = el.querySelector('button[aria-label="Show password"]') as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();
    expect(pwInput.type).toBe('text');

    fixture.componentInstance.form.setValue({
      email: 'jiya@example.com',
      password: 'password123',
    });
    await fixture.componentInstance.onSubmit();
    expect(authSpy.login).toHaveBeenCalledWith('jiya@example.com', 'password123');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');

    await fixture.componentInstance.onGoogleLogin();
    expect(authSpy.loginWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('requests a password reset and shows an account-neutral confirmation', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    fixture.componentInstance.form.controls.email.setValue('jiya@example.com');
    await fixture.componentInstance.onForgotPassword();
    fixture.detectChanges();

    expect(authSpy.requestPasswordReset).toHaveBeenCalledWith('jiya@example.com');
    expect(fixture.nativeElement.textContent).toContain(
      'If an account exists for that email, a password reset link is on its way.'
    );
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
  });

  it('preserves an invitation URL through successful login redirection', async () => {
    const redirect = '/plans?invitationToken=opaque-token';
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { queryParamMap: convertToParamMap({ redirect }) } },
    });
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.componentInstance.form.setValue({
      email: 'riya@example.com',
      password: 'password123',
    });

    await fixture.componentInstance.onSubmit();

    expect(navigateSpy).toHaveBeenCalledWith(redirect);
  });

  it('requires a valid email before requesting a password reset', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    await fixture.componentInstance.onForgotPassword();

    expect(authSpy.requestPasswordReset).not.toHaveBeenCalled();
    expect(fixture.componentInstance.form.controls.email.touched).toBe(true);
  });

  it('shows password-reset request errors', async () => {
    authSpy.requestPasswordReset.mockRejectedValue(new Error('Too many requests.'));
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    fixture.componentInstance.form.controls.email.setValue('jiya@example.com');
    await fixture.componentInstance.onForgotPassword();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Too many requests.'
    );
  });

  it('SignupComponent toggles password visibility and registers account cleanly', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(SignupComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Create your account');
    const pwInput = el.querySelector('#signup-password') as HTMLInputElement;
    expect(pwInput.type).toBe('password');

    const toggleBtn = el.querySelector('button[aria-label="Show password"]') as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();
    expect(pwInput.type).toBe('text');

    fixture.componentInstance.form.setValue({
      name: 'Jiya Shah',
      email: 'jiya@example.com',
      password: 'password123',
    });
    await fixture.componentInstance.onSubmit();

    expect(authSpy.signup).toHaveBeenCalledWith('Jiya Shah', 'jiya@example.com', 'password123');
    expect(apiSpy.updateMyProfile).toHaveBeenCalledWith({ name: 'Jiya Shah' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/quiz');
  });
});
