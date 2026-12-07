import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { SharedPlansComponent } from './shared-plans';
import { SharedPlan } from '../../core/models/gift.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

const BASE_PLAN: SharedPlan = {
  id: 'plan-1',
  title: "Ananya's Birthday Surprise",
  recipientName: 'Ananya',
  occasion: 'Birthday',
  targetDate: '2026-12-20',
  budgetLimit: 5000,
  description: 'Group pool for ceramic coffee set',
  ownerId: 'u-1',
  ownerEmail: 'jiya@example.com',
  ownerName: 'Jiya',
  collaboratorIds: ['u-2'],
  collaborators: [{ uid: 'u-2', email: 'friend@example.com', name: 'Aarav', joinedAt: '2026-12-01' }],
  inviteCode: 'GFT9X2',
  ideas: [
    {
      id: 'idea-1',
      title: 'Matte Ceramic Dripper',
      note: 'Ivory finish',
      productUrl: 'https://www.amazon.in/dp/B001DRIP',
      estimatedPrice: 2400,
      addedByUid: 'u-1',
      addedByName: 'Jiya',
      picked: false,
      createdAt: '2026-12-02',
    },
  ],
  createdAt: '2026-12-01',
  updatedAt: '2026-12-02',
};

describe('SharedPlansComponent', () => {
  let apiSpy: {
    getPlans: ReturnType<typeof vi.fn>;
    getPlanById: ReturnType<typeof vi.fn>;
    createPlan: ReturnType<typeof vi.fn>;
    updatePlan: ReturnType<typeof vi.fn>;
    joinPlanByInviteCode: ReturnType<typeof vi.fn>;
    deletePlan: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    apiSpy = {
      getPlans: vi.fn(() => of([structuredClone(BASE_PLAN)])),
      getPlanById: vi.fn(() => of(structuredClone(BASE_PLAN))),
      createPlan: vi.fn((payload) =>
        of({
          ...structuredClone(BASE_PLAN),
          ...payload,
          id: 'plan-new',
          inviteCode: 'NEW123',
          ideas: [],
          collaborators: [],
        })
      ),
      updatePlan: vi.fn((_id, patch) => {
        const next = structuredClone(BASE_PLAN);
        if (patch.newIdea) {
          next.ideas.push({
            id: 'idea-2',
            title: patch.newIdea.title,
            note: patch.newIdea.note || '',
            productUrl: patch.newIdea.productUrl || '',
            estimatedPrice: patch.newIdea.estimatedPrice ?? null,
            addedByUid: 'u-1',
            addedByName: 'Jiya',
            picked: false,
            createdAt: '2026-12-07',
          });
        }
        if (patch.toggleIdeaId) {
          next.ideas = next.ideas.map((i) =>
            i.id === patch.toggleIdeaId ? { ...i, picked: !i.picked } : i
          );
        }
        if (patch.removeIdeaId) {
          next.ideas = next.ideas.filter((i) => i.id !== patch.removeIdeaId);
        }
        if (patch.collaboratorEmail) {
          next.collaborators.push({
            uid: 'u-3',
            email: patch.collaboratorEmail,
            name: 'Riya',
            joinedAt: '2026-12-07',
          });
        }
        return of(next);
      }),
      joinPlanByInviteCode: vi.fn((code) =>
        of({ ...structuredClone(BASE_PLAN), id: 'plan-joined', inviteCode: code })
      ),
      deletePlan: vi.fn((id) => of({ deletedId: id })),
    };

    await TestBed.configureTestingModule({
      imports: [SharedPlansComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: apiSpy },
        { provide: AuthService, useValue: { user: signal({ uid: 'u-1', email: 'jiya@example.com' }) } },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
        },
      ],
    }).compileComponents();
  });

  it('renders header stats, plan card summary fields, and selected workspace details', () => {
    const fixture = TestBed.createComponent(SharedPlansComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';

    expect(text).toContain('Shared Plans');
    expect(text).toContain('Make gifting more special by planning together.');
    expect(text).toContain("Ananya's Birthday Surprise");
    expect(text).toContain('2026-12-20');
    expect(text).toContain('Shortlisting');
    expect(text).toContain('GFT9X2');
    expect(text).toContain('Matte Ceramic Dripper');
  });

  it('shows polished empty state when no shared plans exist', () => {
    apiSpy.getPlans.mockReturnValueOnce(of([]));
    const fixture = TestBed.createComponent(SharedPlansComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';

    expect(text).toContain('Better gifts are planned together!');
    expect(text).toContain('+ Create Plan');
  });

  it('supports creating a plan, joining with invite link/code, managing ideas, inviting, and deleting', async () => {
    const fixture = TestBed.createComponent(SharedPlansComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    // Create plan
    cmp.createForm.setValue({
      title: 'Graduation Gift',
      recipientName: 'Kabir',
      occasion: 'Graduation',
      targetDate: '2026-12-30',
      budgetLimit: 4000,
      description: 'Watch fund',
    });
    await cmp.onCreatePlan();
    expect(apiSpy.createPlan).toHaveBeenCalledTimes(1);
    expect(cmp.plans()[0].id).toBe('plan-new');

    // Join via full link
    cmp.joinCodeForm.setValue({ code: 'https://thegiftlab.app/plans/join/XYZ789' });
    await cmp.onJoinByCode();
    expect(apiSpy.joinPlanByInviteCode).toHaveBeenCalledWith('XYZ789');

    // Add, toggle, remove idea, invite collaborator
    cmp.ideaForm.setValue({
      title: 'Brass Desk Lamp',
      productUrl: 'https://www.amazon.in/dp/B009LAMP',
      estimatedPrice: 3200,
      note: 'Warm brass',
    });
    await cmp.onAddIdea('plan-1');
    expect(apiSpy.updatePlan).toHaveBeenCalledWith('plan-1', {
      newIdea: {
        title: 'Brass Desk Lamp',
        productUrl: 'https://www.amazon.in/dp/B009LAMP',
        estimatedPrice: 3200,
        note: 'Warm brass',
      },
    });

    await cmp.onToggleIdea('plan-1', 'idea-1');
    expect(apiSpy.updatePlan).toHaveBeenCalledWith('plan-1', { toggleIdeaId: 'idea-1' });

    await cmp.onRemoveIdea('plan-1', 'idea-1');
    expect(apiSpy.updatePlan).toHaveBeenCalledWith('plan-1', { removeIdeaId: 'idea-1' });

    cmp.inviteForm.setValue({ email: 'riya@example.com' });
    await cmp.onInviteCollaborator('plan-1');
    expect(apiSpy.updatePlan).toHaveBeenCalledWith('plan-1', {
      collaboratorEmail: 'riya@example.com',
    });

    cmp.confirmDeletePlanId.set('plan-1');
    await cmp.onDeletePlan();
    expect(apiSpy.deletePlan).toHaveBeenCalledWith('plan-1');
  });
});
