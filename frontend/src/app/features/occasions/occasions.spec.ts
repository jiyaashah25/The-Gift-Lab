import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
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

  beforeEach(async () => {
    apiSpy = {
      getOccasions: vi.fn(() => of([structuredClone(sampleOccasion)])),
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
      deleteOccasion: vi.fn((id) => of({ deletedId: id })),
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

  it('renders editorial header, stats, multiple reminder offset badges, and recurring status', () => {
    const fixture = TestBed.createComponent(OccasionsComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';

    expect(text).toContain('Every Occasion Deserves a Little Magic');
    expect(text).toContain(
      'Keep track of special dates and never miss an opportunity to make someone smile.'
    );
    expect(text).toContain('Mom');
    expect(text).toContain('Annual');
    expect(text).toContain('7d before');
    expect(text).toContain('3d before');
    expect(text).toContain('Day of');
  });

  it('adds a new occasion with multiple reminder timings', async () => {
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

    cmp.toggleOffset(3);
    expect(cmp.selectedOffsets()).toEqual([7, 3, 1, 0]);

    await cmp.onSaveOccasion();
    expect(apiSpy.createOccasion).toHaveBeenCalledTimes(1);
    expect(apiSpy.createOccasion.mock.calls[0][0].reminderOffsets).toEqual([7, 3, 1, 0]);
    expect(apiSpy.createOccasion.mock.calls[0][0].isRecurring).toBe(true);
    expect(cmp.occasions().length).toBe(2);
  });

  it('edits and deletes an occasion cleanly via confirmation flow', async () => {
    const fixture = TestBed.createComponent(OccasionsComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    cmp.onEdit(sampleOccasion);
    expect(cmp.editingId()).toBe('occ-1');
    cmp.form.patchValue({ notes: 'Updated tea gift set' });
    await cmp.onSaveOccasion();

    expect(apiSpy.updateOccasion).toHaveBeenCalledWith(
      'occ-1',
      expect.objectContaining({ notes: 'Updated tea gift set' })
    );

    cmp.confirmDeleteId.set('occ-1');
    await cmp.onConfirmDelete();
    expect(apiSpy.deleteOccasion).toHaveBeenCalledWith('occ-1');
    expect(cmp.occasions().length).toBe(0);
  });

  it('renders editorial empty state when no occasions exist and error retry when load fails', () => {
    apiSpy.getOccasions.mockReturnValueOnce(of([]));
    const emptyFixture = TestBed.createComponent(OccasionsComponent);
    emptyFixture.detectChanges();
    const emptyText = (emptyFixture.nativeElement as HTMLElement).textContent || '';

    expect(emptyText).toContain('Your special dates deserve a place here!');
    expect(emptyText).toContain(
      'Add birthdays, anniversaries and other special moments so you never forget them.'
    );

    apiSpy.getOccasions.mockReturnValueOnce(throwError(() => new Error('Backend error')));
    const errFixture = TestBed.createComponent(OccasionsComponent);
    errFixture.detectChanges();
    const errText = (errFixture.nativeElement as HTMLElement).textContent || '';
    expect(errText).toContain('Backend error');
    expect(errText).toContain('Retry');
  });
});
