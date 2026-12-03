import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink],
  template: `
    <footer class="border-t border-[#e8e2da] bg-white/80 py-10">
      <div class="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p class="font-['Fraunces'] text-base font-semibold text-[#1a1816]">The Gift Lab</p>
          <p class="mt-1 text-xs text-[#786f67]">
            AI-assisted preference intelligence paired with verified Amazon &amp; Flipkart product listings.
          </p>
        </div>
        <div class="flex flex-wrap gap-5 text-xs font-medium text-[#453f3a]">
          <a routerLink="/" class="hover:text-[#df5b33]">Home</a>
          <a routerLink="/quiz" class="hover:text-[#df5b33]">Gift Quiz</a>
          <a routerLink="/occasions" class="hover:text-[#df5b33]">Occasions</a>
          <a routerLink="/gift-cards" class="hover:text-[#df5b33]">Digital Cards</a>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {}

