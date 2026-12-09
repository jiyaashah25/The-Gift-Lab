import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { SharedPlanInvitation } from '../models/gift.models';
import { ApiService } from './api.service';

describe('ApiService shared plan invitations', () => {
  let api: ApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('creates an invitation with POST to the plan-specific invitations endpoint', () => {
    const expected: SharedPlanInvitation = {
      id: 'inv-1',
      planId: 'plan-1',
      inviteeEmail: 'riya@example.com',
      invitedByName: 'Jiya',
      status: 'pending',
      createdAt: '2026-12-09T00:00:00.000Z',
      expiresAt: '2026-12-16T00:00:00.000Z',
    };

    api.createPlanInvitation('plan-1', 'riya@example.com').subscribe((invitation) => {
      expect(invitation).toEqual(expected);
    });

    const request = httpMock.expectOne(`${environment.apiUrl}/plans/plan-1/invitations`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'riya@example.com' });
    request.flush({ success: true, data: expected });
  });
});
