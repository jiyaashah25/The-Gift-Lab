import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { OccasionsComponent } from './occasions';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Occasion } from '../../core/models/gift.models';

describe('OccasionsComponent', () => {
  let apiSpy: {
    getOccasions: ReturnType<typeof vi.fn>;
    createOccasion: ReturnType<typeof vi.fn>;
    updateOccasion: ReturnType<typeof vi.fn>;
    deleteOccasion: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    const sampleOccasion: Occasion = {
      id: 'occ-1',
      userId: 'u-1',
      recipientName: 'Mom',
      occasionType: 'Birthday',
      occasionDate: '1980-12-20',
      reminderEnabled: true,
      remindDaysBefore: 7,
      reminderOffsets: [7, 3, 0],
      isRecurring: true,
      nextOccurrenceDate: '2026-12-20',
      notes: 'Silk scarf',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    apiSpy = {
      getOccasions: vi.fn(() => of([sampleOccasion])),
      createOccasion: vi.fn((payload) =>
        of({
          ...payload,
          id: 'occ-2',
          userId: 'u-1',
          createdAt: '2026-12-07T00:00:00.000Z',
          updatedAt: '2026-12-07T00:00:00.000Z',
        })
      ),
      updateOccasion: vi.fn((id, payload) =>
        of({
          ...sampleOccasion,
          ...payload,
          id,
        })
      ),
      deleteOccasion: vi.fn(() => of({ deletedId: 'occ-1' })),
    };

    await TestBed.configureTestingModule({
      imports: [OccasionsComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: apiSpy },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('renders multiple reminder offset badges and recurring status', () => {
    const fixture = TestBed.createComponent(OccasionsComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Mom');
    expect(text).toContain('Annual');
    expect(text).toContain('7d before');
    expect(text).toContain('3d before');
    expect(text).toContain('Day of');
  });

  it('allows toggling multiple reminder timings when creating a new occasion', async () => {
    const fixture = TestBed.createComponent(OccasionsComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    cmp.toggleForm();
    cmp.form.patchValue({
      recipientName: 'Alex',
      occasionType: 'Anniversary',
      occasionDate: '2022-12-25',
      reminderEnabled: true,
      isRecurring: true,
      notes: 'Dinner reservation',
    });

    // Default offsets [7, 1, 0]; add 3 days before as well
    cmp.toggleOffset(3);
    expect(cmp.selectedOffsets()).toEqual([7, 3, 1, 0]);

    await cmp.onSaveOccasion();
    expect(apiSpy.createOccasion).toHaveBeenCalledTimes(1);
    expect(apiSpy.createOccasion.mock.calls[0][0].reminderOffsets).toEqual([7, 3, 1, 0]);
    expect(apiSpy.createOccasion.mock.calls[0][0].isRecurring).toBe(true);
  });
});
