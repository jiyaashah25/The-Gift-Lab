import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiErrorResponse,
  ApiSuccessResponse,
  CurrencyOption,
  DigitalGiftCard,
  ExchangeRatesPayload,
  GiftCardTheme,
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

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  readonly slowBackendNotice = signal(false);

  private request<T>(obs: Observable<ApiSuccessResponse<T>>): Observable<T> {
    const timer = setTimeout(() => this.slowBackendNotice.set(true), 3500);
    return obs.pipe(
      map((res) => res.data),
      catchError((err: HttpErrorResponse) => {
        const apiErr = err.error as ApiErrorResponse | undefined;
        const message =
          apiErr?.error?.message ||
          (err.status === 0
            ? 'Could not reach the backend API. If hosted on Render free tier, the server may be waking up—please retry in a few seconds.'
            : `Request failed (HTTP ${err.status}).`);
        return throwError(() => new Error(message));
      }),
      finalize(() => {
        clearTimeout(timer);
        this.slowBackendNotice.set(false);
      })
    );
  }

  getHealth(): Observable<Record<string, unknown>> {
    return this.request(this.http.get<ApiSuccessResponse<Record<string, unknown>>>(`${this.baseUrl}/health`));
  }

  getExchangeRates(base = 'INR'): Observable<ExchangeRatesPayload> {
    return this.request(
      this.http.get<ApiSuccessResponse<ExchangeRatesPayload>>(
        `${this.baseUrl}/currency/rates?base=${encodeURIComponent(base)}`
      )
    );
  }

  getMyProfile(): Observable<UserProfile> {
    return this.request(this.http.get<ApiSuccessResponse<UserProfile>>(`${this.baseUrl}/users/me`));
  }

  // Clients send consent as a boolean; the server stores it as an object with a timestamp.
  updateMyProfile(payload: UserProfilePatch): Observable<UserProfile> {
    return this.request(this.http.put<ApiSuccessResponse<UserProfile>>(`${this.baseUrl}/users/me`, payload));
  }

  recommendGifts(preferences: GiftPreferences): Observable<RecommendationResult> {
    return this.request(
      this.http.post<ApiSuccessResponse<RecommendationResult>>(`${this.baseUrl}/gifts/recommend`, preferences)
    );
  }

  getSearchHistory(): Observable<GiftSearchHistory[]> {
    return this.request(
      this.http.get<ApiSuccessResponse<GiftSearchHistory[]>>(`${this.baseUrl}/gifts/search-history`)
    );
  }

  getSearchHistoryById(id: string): Observable<RecommendationResult> {
    return this.request(
      this.http.get<ApiSuccessResponse<RecommendationResult>>(
        `${this.baseUrl}/gifts/search-history/${encodeURIComponent(id)}`
      )
    );
  }

  getWishlist(): Observable<WishlistItem[]> {
    return this.request(this.http.get<ApiSuccessResponse<WishlistItem[]>>(`${this.baseUrl}/wishlist`));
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
    return this.request(this.http.get<ApiSuccessResponse<SharedPlan[]>>(`${this.baseUrl}/plans`));
  }

  getPlanById(id: string): Observable<SharedPlan> {
    return this.request(this.http.get<ApiSuccessResponse<SharedPlan>>(`${this.baseUrl}/plans/${id}`));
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
      )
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
    return this.request(this.http.get<ApiSuccessResponse<Occasion[]>>(`${this.baseUrl}/occasions`));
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
      this.http.get<ApiSuccessResponse<Occasion[]>>(`${this.baseUrl}/reminders/upcoming`)
    );
  }

  getMyGiftCards(): Observable<DigitalGiftCard[]> {
    return this.request(
      this.http.get<ApiSuccessResponse<DigitalGiftCard[]>>(`${this.baseUrl}/gift-cards`)
    );
  }

  createGiftCard(payload: {
    recipientName: string;
    senderName: string;
    occasion: string;
    message: string;
    theme: GiftCardTheme;
  }): Observable<DigitalGiftCard> {
    return this.request(
      this.http.post<ApiSuccessResponse<DigitalGiftCard>>(`${this.baseUrl}/gift-cards`, payload)
    );
  }

  getGiftCardById(id: string): Observable<DigitalGiftCard> {
    return this.request(
      this.http.get<ApiSuccessResponse<DigitalGiftCard>>(`${this.baseUrl}/gift-cards/${id}`)
    );
  }
}