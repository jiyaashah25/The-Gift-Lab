import { Injectable, signal } from '@angular/core';
import { GiftPreferences, RecommendationResult } from '../models/gift.models';

const STORAGE_KEY = 'the_gift_lab_latest_result';

@Injectable({ providedIn: 'root' })
export class GiftStateService {
  readonly latestResult = signal<RecommendationResult | null>(this.loadStoredResult());
  readonly lastPreferences = signal<GiftPreferences | null>(this.latestResult()?.preferences ?? null);

  setResult(result: RecommendationResult): void {
    this.latestResult.set(result);
    this.lastPreferences.set(result.preferences);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(result));
    } catch {
      // Ignore storage quota issues
    }
  }

  clearResult(): void {
    this.latestResult.set(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  private loadStoredResult(): RecommendationResult | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as RecommendationResult) : null;
    } catch {
      return null;
    }
  }
}

