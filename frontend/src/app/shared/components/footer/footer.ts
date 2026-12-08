import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink],
  template: `
    <footer class="border-t border-[#B99B83]/45 bg-[#F8F3EC] py-10 text-[#35251F] transition-colors duration-200">
      <div class="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p class="font-[Fraunces] text-base font-medium text-[#35251F]">
            The Gift Lab
          </p>
          <p class="mt-1 text-xs text-[#795747]">
            AI-assisted preference intelligence paired with verified Indian marketplace listings.
          </p>
        </div>
        <div class="flex flex-wrap gap-5 text-xs font-medium text-[#795747]">
          <a routerLink="/" class="transition hover:text-[#35251F]">Home</a>
          <a routerLink="/quiz" class="transition hover:text-[#35251F]">Gift Quiz</a>
          <a routerLink="/occasions" class="transition hover:text-[#35251F]">Occasions</a>
          <a routerLink="/gift-cards" class="transition hover:text-[#35251F]">Digital Cards</a>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {}
