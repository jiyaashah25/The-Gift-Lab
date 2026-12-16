import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ProfileComponent } from './profile';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { CurrencyService } from '../../core/services/currency.service';
import { ToastService } from '../../core/services/toast.service';

describe('ProfileComponent', () => {
  let mockApi: { getMyProfile: ReturnType<typeof vi.fn>; updateMyProfile: ReturnType<typeof vi.fn> };
  let mockAuth: { user: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockApi = {
      getMyProfile: vi.fn().mockReturnValue(
        of({
          name: 'Vrushti Shah',
          bio: 'Loves thoughtful gifts',
          preferredCurrency: 'INR',
        })
      ),
      updateMyProfile: vi.fn().mockReturnValue(of({})),
    };
    mockAuth = {
      user: vi.fn().mockReturnValue({ displayName: 'Auth User', email: 'vrushti@example.com' }),
    };

    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        { provide: ApiService, useValue: mockApi },
        { provide: AuthService, useValue: mockAuth },
        {
          provide: CurrencyService,
          useValue: {
            setCurrency: vi.fn().mockResolvedValue(undefined),
            currencies: vi.fn().mockReturnValue([{ code: 'INR', symbol: '₹', label: 'INR (₹)' }]),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('displays initials when the profile loads', async () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.initials()).toBe('VS');
  });

  it('updates initials immediately when the name changes', async () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.form.controls.name.setValue('Aarav Patel');
    expect(component.initials()).toBe('AP');
  });

  it('falls back to the authenticated user display name when name is empty', async () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.form.controls.name.setValue('   ');
    expect(component.displayName()).toBe('Auth User');
    expect(component.initials()).toBe('AU');
  });

  it('generates sensible initials for multiple-word names', async () => {
    const fixture = TestBed.createComponent(ProfileComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    component.form.controls.name.setValue('Riya   Kumari   Sharma');
    expect(component.initials()).toBe('RS');
  });
});
