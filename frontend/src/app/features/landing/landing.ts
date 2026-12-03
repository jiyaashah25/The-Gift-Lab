import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="bg-[#faf8f5]">
      <!-- Hero Section -->
      <section class="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 lg:px-8 lg:pt-20 lg:pb-24">
        <div class="grid items-center gap-12 lg:grid-cols-12">
          <div class="lg:col-span-7">
            <span
              class="inline-flex items-center gap-2 rounded-full border border-[#f2d0c4] bg-[#fdf5f2] px-3.5 py-1 text-xs font-semibold tracking-wide text-[#a53517]"
            >
              AI Preference Intelligence • Real Verified Products
            </span>

            <h1
              class="mt-5 font-['Fraunces'] text-4xl leading-[1.12] font-semibold tracking-tight text-[#1a1816] sm:text-5xl lg:text-6xl"
            >
              Thoughtful gifts, matched with science and soul.
            </h1>

            <p class="mt-5 max-w-2xl text-base leading-relaxed text-[#453f3a] sm:text-lg">
              Stop scrolling endless generic gift lists. Tell The Gift Lab about someone’s age,
              hobbies, personality, and your budget — our Gemini AI translates their profile into
              search intelligence and ranks real, purchasable gifts from Amazon and Flipkart.
            </p>

            <div class="mt-8 flex flex-wrap items-center gap-4">
              <a
                [routerLink]="auth.isAuthenticated() ? '/quiz' : '/signup'"
                class="rounded-xl bg-[#df5b33] px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-[#c84520]"
              >
                Find the Perfect Gift
              </a>
              @if (!auth.isAuthenticated()) {
                <a
                  routerLink="/login"
                  class="rounded-xl border border-[#dfd7cd] bg-white px-6 py-3.5 text-base font-semibold text-[#1a1816] transition hover:bg-[#f5efe8]"
                >
                  Log in to Your Lab
                </a>
              } @else {
                <a
                  routerLink="/dashboard"
                  class="rounded-xl border border-[#dfd7cd] bg-white px-6 py-3.5 text-base font-semibold text-[#1a1816] transition hover:bg-[#f5efe8]"
                >
                  Open Dashboard
                </a>
              }
            </div>

            <div class="mt-8 flex flex-wrap gap-6 text-xs font-medium text-[#786f67]">
              <span>✓ Zero AI-invented fake products</span>
              <span>✓ Transparent 40/25/20/15 compatibility score</span>
              <span>✓ Direct Amazon &amp; Flipkart product links</span>
            </div>
          </div>

          <!-- Editorial Preview Card -->
          <div class="lg:col-span-5">
            <div class="rounded-3xl border border-[#e8e2da] bg-white p-6 shadow-sm">
              <div class="flex items-center justify-between border-b border-[#f0eae1] pb-4">
                <div>
                  <p class="text-xs font-semibold tracking-wider text-[#786f67] uppercase">
                    Sample Match Preview
                  </p>
                  <p class="mt-0.5 font-['Fraunces'] text-lg font-semibold text-[#1a1816]">
                    For a Creative Photographer, 24
                  </p>
                </div>
                <span class="rounded-full bg-[#f3f7f4] px-3 py-1 text-xs font-bold text-[#3d6b52]">
                  94% Match
                </span>
              </div>

              <div class="mt-4 flex gap-4 rounded-2xl bg-[#faf8f5] p-4">
                <img
                  src="/assets/gifts/photography.svg"
                  alt="Instant camera illustration"
                  class="h-24 w-28 shrink-0 rounded-xl bg-white object-contain p-2"
                />
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="rounded-full bg-[#1a1816] px-2 py-0.5 text-[10px] font-semibold text-white">
                      Amazon
                    </span>
                    <span class="text-[11px] font-medium text-[#786f67]">Photography</span>
                  </div>
                  <h2 class="mt-1.5 font-['Fraunces'] text-base font-semibold text-[#1a1816]">
                    Fujifilm Instax Mini 12 Instant Camera
                  </h2>
                  <p class="mt-1 text-xs text-[#453f3a]">
                    Indicative ~₹7,499 • Matches Photography &amp; Creative traits for Birthday.
                  </p>
                </div>
              </div>

              <div class="mt-4 grid grid-cols-4 gap-2 text-center text-[11px]">
                <div class="rounded-xl bg-[#fdf5f2] p-2">
                  <span class="block text-[#786f67]">Interest</span>
                  <strong class="text-[#a53517]">100%</strong>
                </div>
                <div class="rounded-xl bg-[#f3f7f4] p-2">
                  <span class="block text-[#786f67]">Personality</span>
                  <strong class="text-[#3d6b52]">95%</strong>
                </div>
                <div class="rounded-xl bg-[#faf8f5] p-2">
                  <span class="block text-[#786f67]">Occasion</span>
                  <strong class="text-[#1a1816]">100%</strong>
                </div>
                <div class="rounded-xl bg-[#faf8f5] p-2">
                  <span class="block text-[#786f67]">Budget</span>
                  <strong class="text-[#1a1816]">86%</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- How It Works -->
      <section class="border-y border-[#e8e2da] bg-white py-16">
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="max-w-2xl">
            <p class="text-xs font-semibold tracking-wider text-[#df5b33] uppercase">How It Works</p>
            <h2 class="mt-2 font-['Fraunces'] text-3xl font-semibold text-[#1a1816]">
              From recipient personality to verified checkout in three steps.
            </h2>
          </div>

          <div class="mt-10 grid gap-6 md:grid-cols-3">
            <div class="rounded-2xl border border-[#e8e2da] bg-[#faf8f5] p-6">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#fbe8e1] text-sm font-bold text-[#a53517]">1</span>
              <h3 class="mt-4 font-['Fraunces'] text-xl font-semibold text-[#1a1816]">Complete the Gift Quiz</h3>
              <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
                Share age group, interests, personality traits, occasion, relationship, and your exact budget range.
              </p>
            </div>
            <div class="rounded-2xl border border-[#e8e2da] bg-[#faf8f5] p-6">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#fbe8e1] text-sm font-bold text-[#a53517]">2</span>
              <h3 class="mt-4 font-['Fraunces'] text-xl font-semibold text-[#1a1816]">Gemini Search Intelligence</h3>
              <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
                Google Gemini generates structured gift categories and merchant search keywords — never invented products.
              </p>
            </div>
            <div class="rounded-2xl border border-[#e8e2da] bg-[#faf8f5] p-6">
              <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#fbe8e1] text-sm font-bold text-[#a53517]">3</span>
              <h3 class="mt-4 font-['Fraunces'] text-xl font-semibold text-[#1a1816]">Weighted Match &amp; Buy</h3>
              <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
                Real products from Amazon, Flipkart, and our verified catalogue are scored 0–100% and linked directly to merchants.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- Features Grid -->
      <section class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div class="max-w-2xl">
          <p class="text-xs font-semibold tracking-wider text-[#3d6b52] uppercase">Everything Included</p>
          <h2 class="mt-2 font-['Fraunces'] text-3xl font-semibold text-[#1a1816]">
            Built for every celebration, solo or with friends.
          </h2>
        </div>

        <div class="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <div class="rounded-2xl border border-[#e8e2da] bg-white p-6">
            <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">Explainable Matching</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
              Every gift shows its exact 40% Interest, 25% Personality, 20% Occasion, and 15% Budget score breakdown.
            </p>
          </div>
          <div class="rounded-2xl border border-[#e8e2da] bg-white p-6">
            <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">Shared Gift Planner</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
              Invite friends or family via email or share link to brainstorm gift ideas and track picks together.
            </p>
          </div>
          <div class="rounded-2xl border border-[#e8e2da] bg-white p-6">
            <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">Occasions &amp; Reminders</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
              Save birthdays and anniversaries in Firestore and stay ahead with scheduled reminder checks.
            </p>
          </div>
          <div class="rounded-2xl border border-[#e8e2da] bg-white p-6">
            <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">Saved Wishlist</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
              Bookmark promising gifts with verified merchant links so you can compare options anytime.
            </p>
          </div>
          <div class="rounded-2xl border border-[#e8e2da] bg-white p-6">
            <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">Digital Greeting Cards</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
              Craft and share custom digital greeting cards with four curated themes and shareable URLs.
            </p>
          </div>
          <div class="rounded-2xl border border-[#e8e2da] bg-white p-6">
            <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">Verified Pricing Honesty</h3>
            <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">
              Live merchant prices are clearly distinguished from indicative curated prices — zero guesswork.
            </p>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LandingComponent {
  readonly auth = inject(AuthService);
}

