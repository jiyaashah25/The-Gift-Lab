import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('ApiService resilience (timeouts, retries, slow notice)', () => {
  let api: ApiService;
  let httpMock: HttpTestingController;
  const wishlistUrl = `${environment.apiUrl}/wishlist`;
  const occasionsUrl = `${environment.apiUrl}/occasions`;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [ApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      httpMock.verify();
    } finally {
      // Always restore real timers, even when verify() throws, so one failure cannot cascade.
      vi.useRealTimers();
    }
  });

  const networkError = () => new ProgressEvent('error');

  it('retries a GET after a network failure and then succeeds', () => {
    const results: unknown[] = [];
    api.getWishlist().subscribe((items) => results.push(items));

    httpMock
      .expectOne(wishlistUrl)
      .error(networkError(), { status: 0, statusText: 'Unknown Error' });
    expect(results).toEqual([]);

    vi.advanceTimersByTime(1500);
    httpMock.expectOne(wishlistUrl).flush({ success: true, data: [{ id: 'w1' }] });
    expect(results).toEqual([[{ id: 'w1' }]]);
  });

  it('retries gateway errors (503) and gives up after three attempts with a friendly message', () => {
    let message = '';
    api.getWishlist().subscribe({ error: (err: Error) => (message = err.message) });

    httpMock
      .expectOne(wishlistUrl)
      .flush('Service Unavailable', { status: 503, statusText: 'Service Unavailable' });
    vi.advanceTimersByTime(1500);
    httpMock
      .expectOne(wishlistUrl)
      .flush('Service Unavailable', { status: 503, statusText: 'Service Unavailable' });
    vi.advanceTimersByTime(3000);
    httpMock
      .expectOne(wishlistUrl)
      .flush('Service Unavailable', { status: 503, statusText: 'Service Unavailable' });

    expect(message).toContain('temporarily unavailable');
  });

  it('times out a hung GET per attempt and retries it', () => {
    const results: unknown[] = [];
    api.getWishlist().subscribe((items) => results.push(items));

    vi.advanceTimersByTime(30_000); // first attempt hangs and is abandoned
    vi.advanceTimersByTime(1500); // backoff
    const [abandoned, retried] = httpMock.match(wishlistUrl);

    expect(abandoned.cancelled).toBe(true);
    expect(retried.cancelled).toBe(false);
    retried.flush({ success: true, data: [] });
    expect(results).toEqual([[]]);
  });

  it('surfaces a timeout message once every attempt has hung', () => {
    let message = '';
    api.getWishlist().subscribe({ error: (err: Error) => (message = err.message) });

    vi.advanceTimersByTime(30_000 + 1500 + 30_000 + 3000 + 30_000);

    expect(message).toContain('taking too long');
    httpMock.match(wishlistUrl); // consume the abandoned (cancelled) attempts
  });

  it('does not retry client errors and passes through the API error message', () => {
    let message = '';
    api.getWishlist().subscribe({ error: (err: Error) => (message = err.message) });

    httpMock
      .expectOne(wishlistUrl)
      .flush(
        { success: false, error: { code: 'FORBIDDEN', message: 'Not allowed.' } },
        { status: 403, statusText: 'Forbidden' },
      );
    vi.advanceTimersByTime(10_000);

    expect(message).toBe('Not allowed.');
  });

  it('never retries a POST, so a slow write is not sent twice', () => {
    let message = '';
    api.createPlanInvitation('plan-1', 'riya@example.com').subscribe({
      error: (err: Error) => (message = err.message),
    });

    httpMock
      .expectOne(`${environment.apiUrl}/plans/plan-1/invitations`)
      .error(networkError(), { status: 0, statusText: 'Unknown Error' });
    vi.advanceTimersByTime(10_000); // afterEach verify() fails if a second request was made

    expect(message).toContain('Could not reach the backend');
  });

  it('shows the slow-backend notice after 3.5s and clears it when the request finishes', () => {
    api.getWishlist().subscribe();
    expect(api.slowBackendNotice()).toBe(false);

    vi.advanceTimersByTime(3499);
    expect(api.slowBackendNotice()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(api.slowBackendNotice()).toBe(true);

    httpMock.expectOne(wishlistUrl).flush({ success: true, data: [] });
    expect(api.slowBackendNotice()).toBe(false);
  });

  it('keeps the notice visible while any other slow request is still pending', () => {
    api.getWishlist().subscribe();
    api.getOccasions().subscribe();
    vi.advanceTimersByTime(3500);
    expect(api.slowBackendNotice()).toBe(true);

    httpMock.expectOne(wishlistUrl).flush({ success: true, data: [] });
    expect(api.slowBackendNotice()).toBe(true);

    httpMock.expectOne(occasionsUrl).flush({ success: true, data: [] });
    expect(api.slowBackendNotice()).toBe(false);
  });

  it('keeps the notice up across retries and does not start a timer before subscribing', () => {
    api.getWishlist(); // created but never subscribed
    vi.advanceTimersByTime(10_000);
    expect(api.slowBackendNotice()).toBe(false);

    api.getWishlist().subscribe();
    vi.advanceTimersByTime(3500);
    expect(api.slowBackendNotice()).toBe(true);
    httpMock
      .expectOne(wishlistUrl)
      .error(networkError(), { status: 0, statusText: 'Unknown Error' });
    expect(api.slowBackendNotice()).toBe(true); // still retrying

    vi.advanceTimersByTime(1500);
    httpMock.expectOne(wishlistUrl).flush({ success: true, data: [] });
    expect(api.slowBackendNotice()).toBe(false);
  });

  it('unsubscribing releases the notice', () => {
    const sub = api.getWishlist().subscribe();
    vi.advanceTimersByTime(3500);
    expect(api.slowBackendNotice()).toBe(true);

    sub.unsubscribe();
    expect(api.slowBackendNotice()).toBe(false);
    httpMock.match(wishlistUrl);
  });
});