import { AfterViewInit, Component, DestroyRef, ElementRef, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [RouterLink],
  styles: [
    `
      :host {
        display: block;
        background-color: #f8f3ec;
        color: #35251f;
      }

      @keyframes editorialFadeUp {
        from {
          opacity: 0;
          transform: translateY(16px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      .hero-enter {
        animation: editorialFadeUp 0.75s cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      .hero-enter-delay-1 {
        animation: editorialFadeUp 0.75s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both;
      }

      .hero-enter-delay-2 {
        animation: editorialFadeUp 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.18s both;
      }

      [data-reveal] {
        opacity: 0;
        transform: translateY(20px);
        transition:
          opacity 0.7s cubic-bezier(0.22, 1, 0.36, 1),
          transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
      }

      [data-reveal='visible'] {
        opacity: 1;
        transform: translateY(0);
      }

      @media (prefers-reduced-motion: reduce) {
        .hero-enter,
        .hero-enter-delay-1,
        .hero-enter-delay-2 {
          animation: none !important;
          opacity: 1 !important;
          transform: none !important;
        }

        [data-reveal] {
          opacity: 1 !important;
          transform: none !important;
          transition: none !important;
        }
      }
    `,
  ],
  template: `
    <div class="overflow-x-hidden bg-[#F8F3EC] text-[#35251F]">
      <!-- 1. Editorial Masthead Hero -->
      <section class="mx-auto max-w-7xl px-4 pt-8 pb-14 sm:px-6 sm:pt-12 sm:pb-20 lg:px-8 lg:pt-14 lg:pb-24">
        <!-- Typographic Top Spread -->
        <div class="grid items-end gap-6 border-b border-[#B99B83]/45 pb-8 lg:grid-cols-12 lg:gap-12 lg:pb-10">
          <div class="lg:col-span-8">
            <p class="hero-enter text-[11px] font-medium tracking-[0.22em] text-[#795747] uppercase">
              AI Preference Intelligence · Verified Retail Discovery
            </p>
            <h1
              class="hero-enter-delay-1 mt-4 font-['Fraunces'] text-[1.95rem] leading-[1.06] font-normal tracking-[-0.025em] text-[#35251F] sm:text-5xl lg:text-[4.4rem]"
            >
              Thoughtful gifts, chosen with
              <em class="font-normal italic text-[#795747]">quiet certainty.</em>
            </h1>
          </div>

          <div class="hero-enter-delay-1 lg:col-span-4 lg:pb-1">
            <p class="text-sm leading-relaxed text-[#795747] sm:text-[15px]">
              Tell us who they are — their temperament, interests, occasion, and your budget. We pair
              Gemini intelligence with verified listings across Amazon, Flipkart, and curated Indian brands.
            </p>

            <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
              @if (!auth.authReady()) {
                <span
                  class="h-12 w-full animate-pulse bg-[#E9DCCE] sm:w-48"
                  aria-hidden="true"
                ></span>
                <span
                  class="h-6 w-32 animate-pulse bg-[#E9DCCE]/70"
                  aria-hidden="true"
                ></span>
              } @else {
                <a
                  [routerLink]="auth.isAuthenticated() ? '/quiz' : '/signup'"
                  class="inline-flex min-h-12 items-center justify-center rounded-[2px] bg-[#35251F] px-7 py-3.5 text-sm font-medium tracking-wide text-[#FFFFFF] transition duration-200 hover:bg-[#795747] active:scale-[0.98]"
                >
                  Find the Perfect Gift
                </a>
                @if (!auth.isAuthenticated()) {
                  <a
                    routerLink="/login"
                    class="inline-flex min-h-10 items-center justify-center border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747] sm:justify-start"
                  >
                    Log in to Your Lab →
                  </a>
                } @else {
                  <a
                    routerLink="/dashboard"
                    class="inline-flex min-h-10 items-center justify-center border-b border-[#795747]/60 pb-0.5 text-sm font-medium text-[#35251F] transition hover:border-[#35251F] hover:text-[#795747] sm:justify-start"
                  >
                    Open Dashboard →
                  </a>
                }
              }
            </div>
          </div>
        </div>

        <!-- Asymmetric Diptych Photography Spread -->
        <div class="hero-enter-delay-2 mt-8 grid items-start gap-6 lg:mt-10 lg:grid-cols-12 lg:gap-8">
          <div class="group overflow-hidden lg:col-span-8">
            <img
              src="/assets/landing/discovery-showcase.jpg"
              srcset="/assets/landing/discovery-showcase-640.jpg 640w, /assets/landing/discovery-showcase.jpg 1200w"
              sizes="(min-width: 1280px) 800px, (min-width: 1024px) 60vw, 100vw"
              alt="Stacked linen and espresso gift boxes tied with chocolate ribbon beside ceramic vase, leather notebook, and brass tray on travertine stone"
              class="aspect-[4/3] w-full object-cover object-center transition duration-700 ease-out group-hover:scale-[1.025] sm:aspect-[16/10]"
            />
          </div>

          <div class="flex flex-col justify-between bg-[#E9DCCE] p-5 sm:p-6 lg:col-span-4 lg:p-7">
            <div class="group overflow-hidden bg-[#F8F3EC]">
              <img
                src="/assets/landing/hero-gifting.jpg"
                srcset="/assets/landing/hero-gifting-640.jpg 640w, /assets/landing/hero-gifting.jpg 1200w"
                sizes="(min-width: 1280px) 400px, (min-width: 1024px) 30vw, 100vw"
                alt="Kraft and linen gift box wrapped in dark brown ribbon with a warm cream wax seal"
                class="aspect-[16/10] w-full object-cover object-center transition duration-700 ease-out group-hover:scale-[1.03] lg:aspect-[4/3.6]"
              />
            </div>

            <div class="mt-5 border-t border-[#B99B83]/50 pt-4">
              <p class="text-[11px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                Weighted Precision
              </p>
              <p class="mt-2 font-['Fraunces'] text-lg leading-snug font-normal text-[#35251F]">
                35% interest · 15% personality · 40% relationship + occasion · 10% budget.
              </p>
              <p class="mt-2 text-xs leading-relaxed text-[#795747]">
                Zero invented items. Every recommendation points directly to an authentic store listing.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Personalisation Atelier Section -->
      <section class="border-y border-[#B99B83]/40 bg-[#E9DCCE] py-16 sm:py-20 lg:py-24" data-reveal>
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
            <div class="lg:col-span-5">
              <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
                Personalisation Without Guesswork
              </p>
              <h2 class="mt-3 font-['Fraunces'] text-3xl leading-[1.12] font-normal text-[#35251F] sm:text-4xl">
                Curated around their <em class="italic text-[#795747]">true</em> sensibilities.
              </h2>
              <p class="mt-4 text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                Rather than drowning you in unrelated trending gadgets, The Gift Lab keeps every
                search strictly anchored to the recipient’s real interests while weighing nuance across
                relationship and personality.
              </p>

              <dl class="mt-8 divide-y divide-[#B99B83]/45 border-y border-[#B99B83]/45 text-sm">
                <div class="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt class="font-['Fraunces'] text-base text-[#35251F]">Relationships</dt>
                  <dd class="text-xs tracking-wide text-[#795747]">
                    33 distinct roles, from partner to mentor
                  </dd>
                </div>
                <div class="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt class="font-['Fraunces'] text-base text-[#35251F]">Personality Nuance</dt>
                  <dd class="text-xs tracking-wide text-[#795747]">
                    39 traits, zero arbitrary selection caps
                  </dd>
                </div>
                <div class="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <dt class="font-['Fraunces'] text-base text-[#35251F]">Strict Filtering</dt>
                  <dd class="text-xs tracking-wide text-[#795747]">
                    25 interest categories + budget ceiling
                  </dd>
                </div>
              </dl>
            </div>

            <div class="group overflow-hidden lg:col-span-7">
              <img
                src="/assets/landing/personal-gifting-moment.jpg"
                srcset="/assets/landing/personal-gifting-moment-640.jpg 640w, /assets/landing/personal-gifting-moment.jpg 1264w"
                sizes="(min-width: 1280px) 700px, (min-width: 1024px) 56vw, 100vw"
                alt="Hands tying a chocolate-brown grosgrain ribbon around an ivory linen gift box over oak wood"
                class="aspect-[4/3] w-full object-cover object-center transition duration-700 ease-out group-hover:scale-[1.025] sm:aspect-[16/10]"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- 3. How It Works (Architectural Three-Column Hairline Sequence) -->
      <section class="bg-[#F8F3EC] py-16 sm:py-20 lg:py-24" data-reveal>
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="flex flex-col justify-between gap-4 border-b border-[#B99B83]/45 pb-6 md:flex-row md:items-end">
            <div>
              <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
                How It Works
              </p>
              <h2 class="mt-2 font-['Fraunces'] text-3xl leading-tight font-normal text-[#35251F] sm:text-4xl">
                Three calm steps from profile to present.
              </h2>
            </div>
            <a
              [routerLink]="auth.isAuthenticated() ? '/quiz' : '/signup'"
              class="inline-flex items-center self-start border-b border-[#35251F] pb-0.5 text-xs font-medium tracking-wider text-[#35251F] uppercase transition hover:text-[#795747] md:self-auto"
            >
              Take the 4-Step Quiz →
            </a>
          </div>

          <div class="mt-10 grid gap-8 md:grid-cols-3 md:gap-0">
            <div class="md:pr-8">
              <span class="font-['Fraunces'] text-3xl font-normal italic text-[#795747]">I.</span>
              <h3 class="mt-4 font-['Fraunces'] text-xl font-medium text-[#35251F]">
                Define the Recipient
              </h3>
              <p class="mt-2.5 text-sm leading-relaxed text-[#795747]">
                Choose age group, gender, relationship, interests, focus tags, personality traits,
                occasion, and your INR budget ceiling.
              </p>
            </div>

            <div class="border-t border-[#B99B83]/40 pt-8 md:border-t-0 md:border-l md:px-8 md:pt-0">
              <span class="font-['Fraunces'] text-3xl font-normal italic text-[#795747]">II.</span>
              <h3 class="mt-4 font-['Fraunces'] text-xl font-medium text-[#35251F]">
                AI Search Strategy
              </h3>
              <p class="mt-2.5 text-sm leading-relaxed text-[#795747]">
                Google Gemini converts recipient context into focused retail search terms per
                interest — never inventing fake items, prices, or links.
              </p>
            </div>

            <div class="border-t border-[#B99B83]/40 pt-8 md:border-t-0 md:border-l md:pl-8 md:pt-0">
              <span class="font-['Fraunces'] text-3xl font-normal italic text-[#795747]">III.</span>
              <h3 class="mt-4 font-['Fraunces'] text-xl font-medium text-[#35251F]">
                Grouped Ranked Picks
              </h3>
              <p class="mt-2.5 text-sm leading-relaxed text-[#795747]">
                Verified products across Amazon, Flipkart, Nykaa, Chumbak, GIVA, boAt &amp; more are scored
                0–100% and organized cleanly under each selected interest.
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. Gift Discovery & Smart Recommendations Showcase -->
      <section class="border-y border-[#B99B83]/40 bg-[#FFFFFF] py-16 sm:py-20 lg:py-24" data-reveal>
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
            <div class="group overflow-hidden lg:col-span-6">
              <img
                src="/assets/landing/curated-objects.jpg"
                srcset="/assets/landing/curated-objects-640.jpg 640w, /assets/landing/curated-objects.jpg 1200w"
                sizes="(min-width: 1280px) 600px, (min-width: 1024px) 45vw, 100vw"
                alt="Minimalist objects curated for gifting: ceramic mug, classic camera, leather journal, and brass keepsake box on warm linen"
                class="aspect-[4/3] w-full object-cover object-center transition duration-700 ease-out group-hover:scale-[1.025] lg:aspect-[5/4]"
                loading="lazy"
              />
            </div>

            <div class="lg:col-span-6">
              <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
                Gift Discovery &amp; Smart Matching
              </p>
              <h2 class="mt-3 font-['Fraunces'] text-3xl leading-[1.12] font-normal text-[#35251F] sm:text-4xl">
                Real stores. Transparent math. Zero filler.
              </h2>
              <p class="mt-4 text-sm leading-relaxed text-[#795747] sm:text-[15px]">
                Every recommended product explains why it fits and separates live merchant prices
                from indicative catalogue estimates. Products outside your budget or selected
                interests never appear.
              </p>

              <!-- Editorial Compatibility Ledger -->
              <div class="mt-7 border border-[#E9DCCE] bg-[#F8F3EC] p-5 sm:p-6">
                <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#B99B83]/40 pb-3.5">
                  <div>
                    <p class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                      Sample Compatibility Ledger
                    </p>
                    <p class="mt-1 font-['Fraunces'] text-lg text-[#35251F]">
                      Instant Camera &amp; Film — Creative Photographer
                    </p>
                  </div>
                  <span class="font-['Fraunces'] text-2xl font-medium text-[#35251F]">98%</span>
                </div>

                <div class="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-xs sm:grid-cols-4">
                  <div>
                    <span class="block text-[#795747]">Interest (35%)</span>
                    <span class="mt-0.5 block font-['Fraunces'] text-base text-[#35251F]">100%</span>
                  </div>
                  <div>
                    <span class="block text-[#795747]">Personality (15%)</span>
                    <span class="mt-0.5 block font-['Fraunces'] text-base text-[#35251F]">95%</span>
                  </div>
                  <div>
                    <span class="block text-[#795747]">Relationship + occasion (40%)</span>
                    <span class="mt-0.5 block font-['Fraunces'] text-base text-[#35251F]">100%</span>
                  </div>
                  <div>
                    <span class="block text-[#795747]">Budget (10%)</span>
                    <span class="mt-0.5 block font-['Fraunces'] text-base text-[#35251F]">86%</span>
                  </div>
                </div>
              </div>

              <div class="mt-6">
                <a
                  [routerLink]="auth.isAuthenticated() ? '/recommendations' : '/quiz'"
                  class="inline-flex items-center border-b border-[#35251F] pb-0.5 text-sm font-medium text-[#35251F] transition hover:text-[#795747]"
                >
                  Explore Recommendations →
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 5. Studio Features & Gift Card Studio Composition -->
      <section class="bg-[#F8F3EC] py-16 sm:py-20 lg:py-24" data-reveal>
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div class="max-w-2xl">
            <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
              Beyond Recommendations
            </p>
            <h2 class="mt-2 font-['Fraunces'] text-3xl leading-tight font-normal text-[#35251F] sm:text-4xl">
              An integrated studio for thoughtful planning.
            </h2>
          </div>

          <!-- Editorial Index Rows (Wishlist, Shared Plans, Occasion Reminders) -->
          <div class="mt-10 divide-y divide-[#B99B83]/45 border-y border-[#B99B83]/45">
            <a
              routerLink="/wishlist"
              class="group grid items-center gap-3 py-6 transition hover:bg-[#E9DCCE]/45 sm:px-3 md:grid-cols-12 md:gap-6"
            >
              <div class="md:col-span-4">
                <span class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  01 · Saved Wishlist
                </span>
                <h3 class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  Bookmark &amp; Compare
                </h3>
              </div>
              <p class="text-sm leading-relaxed text-[#795747] md:col-span-6">
                Keep promising recommendations saved in Firestore with match scores, pricing clarity,
                and direct verified store links ready whenever you decide.
              </p>
              <span class="text-xs font-medium tracking-wider text-[#35251F] uppercase transition group-hover:translate-x-1 md:col-span-2 md:text-right">
                Open Wishlist →
              </span>
            </a>

            <a
              routerLink="/plans"
              class="group grid items-center gap-3 py-6 transition hover:bg-[#E9DCCE]/45 sm:px-3 md:grid-cols-12 md:gap-6"
            >
              <div class="md:col-span-4">
                <span class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  02 · Shared Gift Plans
                </span>
                <h3 class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  Collaborate with Friends
                </h3>
              </div>
              <p class="text-sm leading-relaxed text-[#795747] md:col-span-6">
                Create shared gift plans, invite friends by email or invite link, pool product links,
                and check off chosen gifts without spoiling the surprise.
              </p>
              <span class="text-xs font-medium tracking-wider text-[#35251F] uppercase transition group-hover:translate-x-1 md:col-span-2 md:text-right">
                Open Plans →
              </span>
            </a>

            <a
              routerLink="/occasions"
              class="group grid items-center gap-3 py-6 transition hover:bg-[#E9DCCE]/45 sm:px-3 md:grid-cols-12 md:gap-6"
            >
              <div class="md:col-span-4">
                <span class="text-[10px] font-medium tracking-[0.18em] text-[#795747] uppercase">
                  03 · Occasion Reminders
                </span>
                <h3 class="mt-1 font-['Fraunces'] text-2xl font-normal text-[#35251F]">
                  Dates Worth Remembering
                </h3>
              </div>
              <p class="text-sm leading-relaxed text-[#795747] md:col-span-6">
                Track birthdays, anniversaries, graduations, and festivals in Firestore with
                custom lead-time reminders surfaced cleanly in your Dashboard.
              </p>
              <span class="text-xs font-medium tracking-wider text-[#35251F] uppercase transition group-hover:translate-x-1 md:col-span-2 md:text-right">
                Occasions →
              </span>
            </a>
          </div>

          <!-- Gift Card Studio Editorial Feature -->
          <div class="mt-14 grid items-center gap-8 bg-[#E9DCCE] p-5 sm:p-8 lg:grid-cols-12 lg:gap-12 lg:p-10">
            <div class="lg:col-span-5">
              <p class="text-[11px] font-medium tracking-[0.2em] text-[#795747] uppercase">
                04 · Gift Card Studio
              </p>
              <h3 class="mt-3 font-['Fraunces'] text-3xl leading-tight font-normal text-[#35251F]">
                Finish every gift with a personal note.
              </h3>
              <p class="mt-3.5 text-sm leading-relaxed text-[#795747]">
                Craft a shareable digital greeting card across four distinct editorial themes and
                send a private link alongside your gift.
              </p>

              <div class="mt-5 flex flex-wrap items-center gap-2.5 text-xs text-[#795747]">
                <span class="h-4 w-4 shrink-0 rounded-[2px] bg-[#35251F]" title="Midnight Gold"></span>
                <span class="h-4 w-4 shrink-0 rounded-[2px] bg-[#795747]" title="Mocha"></span>
                <span class="h-4 w-4 shrink-0 rounded-[2px] bg-[#B99B83]" title="Beige"></span>
                <span class="h-4 w-4 shrink-0 rounded-[2px] border border-[#795747]/40 bg-[#F8F3EC]" title="Ivory"></span>
                <span class="ml-0.5">Four curated stationery finishes</span>
              </div>

              <div class="mt-7">
                <a
                  routerLink="/gift-cards"
                  class="inline-flex min-h-11 items-center justify-center rounded-[2px] bg-[#35251F] px-6 py-3 text-xs font-medium tracking-wider text-[#FFFFFF] uppercase transition duration-200 hover:bg-[#795747] active:scale-[0.98]"
                >
                  Open Gift Card Studio
                </a>
              </div>
            </div>

            <div class="group overflow-hidden lg:col-span-7">
              <img
                src="/assets/landing/gift-card-moment.jpg"
                srcset="/assets/landing/gift-card-moment-640.jpg 640w, /assets/landing/gift-card-moment.jpg 1200w"
                sizes="(min-width: 1280px) 700px, (min-width: 1024px) 56vw, 100vw"
                alt="Cotton stationery greeting card, brass pen, wax seal, and ribboned gift box on warm wood"
                class="aspect-[16/10] w-full object-cover object-center transition duration-700 ease-out group-hover:scale-[1.025]"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- 6. Full-Bleed Deep Chocolate Closing CTA -->
      <section class="bg-[#35251F] py-16 text-[#F8F3EC] sm:py-24" data-reveal>
        <div class="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <p class="text-[11px] font-medium tracking-[0.24em] text-[#B99B83] uppercase">
            Begin Finding Today
          </p>
          <h2 class="mt-4 font-['Fraunces'] text-3xl leading-[1.1] font-normal text-[#FFFFFF] sm:text-5xl">
            Give something unmistakably <em class="italic text-[#E9DCCE]">theirs.</em>
          </h2>
          <p class="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-[#E9DCCE] sm:text-base">
            Complete our concise four-step quiz and receive transparent, strictly matched
            recommendations in seconds.
          </p>

          <div class="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
            @if (!auth.authReady()) {
              <span
                class="h-12 w-full animate-pulse bg-[#795747]/60 sm:w-52"
                aria-hidden="true"
              ></span>
            } @else {
              <a
                [routerLink]="auth.isAuthenticated() ? '/quiz' : '/signup'"
                class="inline-flex min-h-12 w-full items-center justify-center rounded-[2px] bg-[#F8F3EC] px-8 py-3.5 text-sm font-medium tracking-wide text-[#35251F] transition duration-200 hover:bg-[#E9DCCE] active:scale-[0.98] sm:w-auto"
              >
                Find the Perfect Gift
              </a>
              <a
                [routerLink]="auth.isAuthenticated() ? '/dashboard' : '/login'"
                class="inline-flex min-h-10 items-center justify-center border-b border-[#B99B83]/70 pb-0.5 text-sm font-medium text-[#F8F3EC] transition hover:border-[#FFFFFF] hover:text-[#E9DCCE]"
              >
                {{ auth.isAuthenticated() ? 'Go to Dashboard →' : 'Sign In →' }}
              </a>
            }
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LandingComponent implements AfterViewInit {
  readonly auth = inject(AuthService);
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);

  ngAfterViewInit(): void {
    const root = this.hostRef.nativeElement as HTMLElement;
    const sections = Array.from(root.querySelectorAll('[data-reveal]'));
    if (sections.length === 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      for (const el of sections) el.setAttribute('data-reveal', 'visible');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-reveal', 'visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );

    for (const el of sections) observer.observe(el);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }
}
