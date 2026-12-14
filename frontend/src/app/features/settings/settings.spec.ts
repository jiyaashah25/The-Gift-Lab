import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { SettingsComponent } from './settings';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

describe('SettingsComponent adult consent', () => {
    let apiSpy: { getMyProfile: ReturnType<typeof vi.fn>; updateMyProfile: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
        apiSpy = {
            getMyProfile: vi.fn(() => of({ adultConsent: undefined })),
            updateMyProfile: vi.fn(() => of({})),
        };
        await TestBed.configureTestingModule({
            imports: [SettingsComponent],
            providers: [
                provideRouter([]),
                { provide: ApiService, useValue: apiSpy },
                { provide: AuthService, useValue: { user: signal({ email: 'a@example.com', emailVerified: false }) } },
                { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
            ],
        }).compileComponents();
    });

    it('never sends consent without the explicit 18+ checkbox', async () => {
        const fixture = TestBed.createComponent(SettingsComponent);
        fixture.detectChanges();
        const cmp = fixture.componentInstance;
        await cmp.confirmAdultConsent();
        expect(apiSpy.updateMyProfile).not.toHaveBeenCalled();
        expect(cmp.errorMsg()).toContain('18 or older');
    });

    it('sends a consent payload only after the checkbox is ticked', async () => {
        const fixture = TestBed.createComponent(SettingsComponent);
        fixture.detectChanges();
        const cmp = fixture.componentInstance;
        cmp.ageConfirmed.set(true);
        await cmp.confirmAdultConsent();
        expect(apiSpy.updateMyProfile).toHaveBeenCalledWith({ adultConsent: true });
        expect(cmp.adultConfirmed()).toBe(true);
    });

    it('withdrawing consent sends adultConsent false', async () => {
        const fixture = TestBed.createComponent(SettingsComponent);
        fixture.detectChanges();
        const cmp = fixture.componentInstance;
        cmp.adultConfirmed.set(true);
        await cmp.withdrawAdultConsent();
        expect(apiSpy.updateMyProfile).toHaveBeenCalledWith({ adultConsent: false });
        expect(cmp.adultConfirmed()).toBe(false);
    });
});