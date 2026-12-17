import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import {
  Observable,
  TimeoutError,
  catchError,
  defer,
  finalize,
  map,
  retry,
  throwError,
  timeout,
  timer,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiErrorResponse,
  ApiSuccessResponse,
  CurrencyOption,
  DigitalGiftCard,
  ExchangeRatesPayload,
  GiftCardTheme,
  GiftCardTemplate,
  GiftCardTone,
  GiftPreferences,
  GiftSearchHistory,
  MerchantName,
  Occasion,
  RecommendationResult,
  SharedPlan,
  SharedPlanInvitation,
  SharedPlanInvitationPreview,
  UserProfile,
  WishlistItem,
} from '../models/gift.models';


export type UserProfilePatch = Partial<Omit<UserProfile, 'adultConsent'>> & { adultConsent?: boolean };


export interface InvitationRequestResult {
  status: 'invitation_requested';
  message: string;
}

/** How long a request may take before the "waking up" notice is shown. */
const SLOW_NOTICE_DELAY_MS = 3500;
/** Per-attempt limits. A cold Render instance can take ~60s, so reads get a few attempts. */
const READ_ATTEMPT_TIMEOUT_MS = 30_000;
const WRITE_TIMEOUT_MS = 60_000;
const RECOMMEND_TIMEOUT_MS = 120_000;
/** Reads are retried this many times (so up to 3 attempts) with exponential backoff. */
const READ_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 1500;

interface RequestOptions {
  /**
   * Safe to repeat (GET). Idempotent requests get a per-attempt timeout and automatic retries on
   * network failures, timeouts and gateway errors. Everything else is attempted exactly once,
   * so a slow POST is never silently sent twice.
   */
  idempotent?: boolean;
  /** Overrides the per-attempt timeout. */
  timeoutMs?: number;
}

function isRetryableError(err: unknown): boolean {
  if (err instanceof TimeoutError) return true;
  if (err instanceof HttpErrorResponse) {
    return err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  return false;
}

function toFriendlyError(err: unknown): Error {
  if (err instanceof TimeoutError) {
    return new Error(
      'The server is taking too long to respond. It may still be starting up, so please try again in a moment.',
    );
  }
  const http = err as HttpErrorResponse;
  const apiErr = http?.error as ApiErrorResponse | undefined;
  if (apiErr?.error?.message) return new Error(apiErr.error.message);
  if (http?.status === 0) {
    return new Error(
      'Could not reach the backend API. If hosted on Render free tier, the server may be waking up. Please retry in a few seconds.',
    );
  }
  if (http?.status === 502 || http?.status === 503 || http?.status === 504) {
    return new Error('The server is temporarily unavailable. Please try again in a moment.');
  }
  if (typeof http?.status === 'number') {
    return new Error(`Request failed (HTTP ${http.status}).`);
  }
  return err instanceof Error ? err : new Error('Request failed.');
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  /** True while at least one in-flight request has been running longer than SLOW_NOTICE_DELAY_MS. */
  readonly slowBackendNotice = signal(false);
  private slowRequestCount = 0;

  private request<T>(
    source: Observable<ApiSuccessResponse<T>>,
    options: RequestOptions = {},
  ): Observable<T> {
    const idempotent = options.idempotent ?? false;
    const attemptTimeoutMs =
      options.timeoutMs ?? (idempotent ? READ_ATTEMPT_TIMEOUT_MS : WRITE_TIMEOUT_MS);

    // defer(): the notice timer starts on subscribe (not when the observable is created) and every
    // subscription gets its own bookkeeping, so one finishing request cannot hide another's notice.
    return defer(() => {
      let markedSlow = false;
      const slowTimer = setTimeout(() => {
        markedSlow = true;
        this.slowRequestCount += 1;
        this.slowBackendNotice.set(true);
      }, SLOW_NOTICE_DELAY_MS);

      const release = () => {
        clearTimeout(slowTimer);
        if (!markedSlow) return;
        markedSlow = false;
        this.slowRequestCount = Math.max(0, this.slowRequestCount - 1);
        if (this.slowRequestCount === 0) {
          this.slowBackendNotice.set(false);
        }
      };

      let attempt$ = source.pipe(
        map((res) => res.data),
        timeout(attemptTimeoutMs),
      );

      if (idempotent) {
        attempt$ = attempt$.pipe(
          retry({
            count: READ_RETRIES,
            delay: (err, retryCount) =>
              isRetryableError(err)
                ? timer(RETRY_BASE_DELAY_MS * 2 ** (retryCount - 1))
                : throwError(() => err),
          }),
        );
      }

      return attempt$.pipe(
        catchError((err) => throwError(() => toFriendlyError(err))),
        finalize(release),
      );
    });
  }

  getHealth(): Observable<Record<string, unknown>> {
    return this.request(this.http.get<ApiSuccessResponse<Record<string, unknown>>>(`${this.baseUrl}/health`), { idempotent: true });
  }

  getExchangeRates(base = 'INR'): Observable<ExchangeRatesPayload> {
    return this.request(
      this.http.get<ApiSuccessResponse<ExchangeRatesPayload>>(
        `${this.baseUrl}/currency/rates?base=${encodeURIComponent(base)}`
      )
    );
  }

  getMyProfile(): Observable<UserProfile> {
    return this.request(this.http.get<ApiSuccessResponse<UserProfile>>(`${this.baseUrl}/users/me`), { idempotent: true });
  }

  // Clients send consent as a boolean; the server stores it as an object with a timestamp.
  updateMyProfile(payload: UserProfilePatch): Observable<UserProfile> {
    return this.request(this.http.put<ApiSuccessResponse<UserProfile>>(`${this.baseUrl}/users/me`, payload));
  }

  deleteMyAccount(): Observable<{ deleted: boolean }> {
    return this.request(this.http.delete<ApiSuccessResponse<{ deleted: boolean }>>(`${this.baseUrl}/users/me`));
  }

  clearSearchHistory(): Observable<{ deletedCount: number }> {
    return this.request(this.http.delete<ApiSuccessResponse<{ deletedCount: number }>>(`${this.baseUrl}/gifts/search-history`));
  }

  recommendGifts(preferences: GiftPreferences): Observable<RecommendationResult> {
    return this.request(
      this.http.post<ApiSuccessResponse<RecommendationResult>>(`${this.baseUrl}/gifts/recommend`, preferences), { timeoutMs: RECOMMEND_TIMEOUT_MS }
    );
  }

  generateGiftNote(payload: {
    productTitle: string;
    relationship?: string;
    occasion?: string;
    personality?: string[];
    recipientName?: string;
  }): Observable<{ notes: Array<{ tone: string; message: string }>; usedFallback: boolean }> {
    return this.request(
      this.http.post<ApiSuccessResponse<{ notes: Array<{ tone: string; message: string }>; usedFallback: boolean }>>(
        `${this.baseUrl}/gifts/gift-note`,
        payload
      )
    );
  }

  getSearchHistory(): Observable<GiftSearchHistory[]> {
    return this.request(
      this.http.get<ApiSuccessResponse<GiftSearchHistory[]>>(`${this.baseUrl}/gifts/search-history`), { idempotent: true }
    );
  }

  /** Owner action: makes a saved list publicly viewable for a limited time. */
  shareSearch(id: string): Observable<{ searchId: string; sharedUntil: string }> {
    return this.request(
      this.http.post<ApiSuccessResponse<{ searchId: string; sharedUntil: string }>>(
        `${this.baseUrl}/gifts/search-history/${encodeURIComponent(id)}/share`,
        {}
      )
    );
  }

  getSharedRecommendation(id: string): Observable<RecommendationResult> {
    return this.request(
      this.http.get<ApiSuccessResponse<RecommendationResult>>(`${this.baseUrl}/gifts/shared/${encodeURIComponent(id)}`),
      { idempotent: true }
    );
  }

  getSearchHistoryById(id: string): Observable<RecommendationResult> {
    return this.request(
      this.http.get<ApiSuccessResponse<RecommendationResult>>(
        `${this.baseUrl}/gifts/search-history/${encodeURIComponent(id)}`
      ), { idempotent: true }
    );
  }

  getWishlist(): Observable<WishlistItem[]> {
    return this.request(this.http.get<ApiSuccessResponse<WishlistItem[]>>(`${this.baseUrl}/wishlist`), { idempotent: true });
  }

  addToWishlist(item: {
    productId: string;
    title: string;
    description: string;
    imageUrl: string;
    imageType?: 'marketplace' | 'category-illustration' | 'placeholder';
    price: number | null;
    priceStatus: 'verified' | 'indicative' | 'unavailable';
    currency: string;
    merchant: MerchantName;
    productUrl: string;
    category: string;
    matchScore?: number;
  }): Observable<WishlistItem> {
    return this.request(this.http.post<ApiSuccessResponse<WishlistItem>>(`${this.baseUrl}/wishlist`, item));
  }

  removeFromWishlist(id: string): Observable<{ deletedId: string }> {
    return this.request(
      this.http.delete<ApiSuccessResponse<{ deletedId: string }>>(`${this.baseUrl}/wishlist/${id}`)
    );
  }

  getPlans(): Observable<SharedPlan[]> {
    return this.request(this.http.get<ApiSuccessResponse<SharedPlan[]>>(`${this.baseUrl}/plans`), { idempotent: true });
  }

  getPlanById(id: string): Observable<SharedPlan> {
    return this.request(this.http.get<ApiSuccessResponse<SharedPlan>>(`${this.baseUrl}/plans/${id}`), { idempotent: true });
  }

  createPlan(payload: {
    title: string;
    recipientName: string;
    occasion: string;
    targetDate?: string;
    budgetLimit?: number;
    description?: string;
  }): Observable<SharedPlan> {
    return this.request(this.http.post<ApiSuccessResponse<SharedPlan>>(`${this.baseUrl}/plans`, payload));
  }

  updatePlan(id: string, payload: Record<string, unknown>): Observable<SharedPlan> {
    return this.request(this.http.put<ApiSuccessResponse<SharedPlan>>(`${this.baseUrl}/plans/${id}`, payload));
  }

  // The same response whether or not the address has an account, so it reveals nothing about registration.
  createPlanInvitation(id: string, email: string): Observable<InvitationRequestResult> {
    return this.request(
      this.http.post<ApiSuccessResponse<InvitationRequestResult>>(
        `${this.baseUrl}/plans/${encodeURIComponent(id)}/invitations`,
        { email }
      )
    );
  }

  getPlanInvitations(id: string): Observable<SharedPlanInvitation[]> {
    return this.request(
      this.http.get<ApiSuccessResponse<SharedPlanInvitation[]>>(
        `${this.baseUrl}/plans/${encodeURIComponent(id)}/invitations`
      ), { idempotent: true }
    );
  }

  previewPlanInvitation(token: string): Observable<SharedPlanInvitationPreview> {
    return this.request(
      this.http.post<ApiSuccessResponse<SharedPlanInvitationPreview>>(
        `${this.baseUrl}/plans/invitations/preview`,
        { token }
      )
    );
  }

  acceptPlanInvitation(token: string): Observable<SharedPlan> {
    return this.request(
      this.http.post<ApiSuccessResponse<SharedPlan>>(`${this.baseUrl}/plans/invitations/accept`, { token })
    );
  }

  declinePlanInvitation(token: string): Observable<{ status: 'declined' }> {
    return this.request(
      this.http.post<ApiSuccessResponse<{ status: 'declined' }>>(
        `${this.baseUrl}/plans/invitations/decline`,
        { token }
      )
    );
  }

  deletePlan(id: string): Observable<{ deletedId: string }> {
    return this.request(
      this.http.delete<ApiSuccessResponse<{ deletedId: string }>>(`${this.baseUrl}/plans/${id}`)
    );
  }

  getOccasions(): Observable<Occasion[]> {
    return this.request(this.http.get<ApiSuccessResponse<Occasion[]>>(`${this.baseUrl}/occasions`), { idempotent: true });
  }

  createOccasion(payload: {
    recipientName: string;
    occasionType: string;
    occasionDate: string;
    reminderEnabled: boolean;
    reminderOffsets?: number[];
    remindDaysBefore?: number;
    isRecurring?: boolean;
    notes?: string;
  }): Observable<Occasion> {
    return this.request(this.http.post<ApiSuccessResponse<Occasion>>(`${this.baseUrl}/occasions`, payload));
  }

  updateOccasion(id: string, payload: Partial<Occasion>): Observable<Occasion> {
    return this.request(this.http.put<ApiSuccessResponse<Occasion>>(`${this.baseUrl}/occasions/${id}`, payload));
  }

  deleteOccasion(id: string): Observable<{ deletedId: string }> {
    return this.request(
      this.http.delete<ApiSuccessResponse<{ deletedId: string }>>(`${this.baseUrl}/occasions/${id}`)
    );
  }

  getUpcomingReminders(): Observable<Occasion[]> {
    return this.request(
      this.http.get<ApiSuccessResponse<Occasion[]>>(`${this.baseUrl}/reminders/upcoming`), { idempotent: true }
    );
  }

  getMyGiftCards(): Observable<DigitalGiftCard[]> {
    return this.request(
      this.http.get<ApiSuccessResponse<DigitalGiftCard[]>>(`${this.baseUrl}/gift-cards`), { idempotent: true }
    );
  }

  createGiftCard(payload: {
    recipientName: string;
    senderName: string;
    occasion: string;
    message: string;
    theme: GiftCardTheme;
    template: GiftCardTemplate;
    borderTone: GiftCardTone;
    accentTone: GiftCardTone;
    textTone: GiftCardTone;
  }): Observable<DigitalGiftCard> {
    return this.request(
      this.http.post<ApiSuccessResponse<DigitalGiftCard>>(`${this.baseUrl}/gift-cards`, payload)
    );
  }

  getGiftCardById(id: string): Observable<DigitalGiftCard> {
    return this.request(
      this.http.get<ApiSuccessResponse<DigitalGiftCard>>(`${this.baseUrl}/gift-cards/${id}`), { idempotent: true }
    );
  }
}