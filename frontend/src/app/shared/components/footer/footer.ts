import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink],
  template: `
    <footer
      [class]="
        'border-t py-10 transition-colors duration-200 ' +
        (isLanding()
          ? 'border-[#B99B83]/45 bg-[#F8F3EC] text-[#35251F]'
          : 'border-[#e8e2da] bg-white/80 text-[#1a1816]')
      "
    >
      <div class="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p
            [class]="
              'font-[Fraunces] text-base font-medium ' +
              (isLanding() ? 'text-[#35251F]' : 'font-semibold text-[#1a1816]')
            "
          >
            The Gift Lab
          </p>
          <p [class]="'mt-1 text-xs ' + (isLanding() ? 'text-[#795747]' : 'text-[#786f67]')">
            AI-assisted preference intelligence paired with verified Indian marketplace listings.
          </p>
        </div>
        <div
          [class]="
            'flex flex-wrap gap-5 text-xs font-medium ' +
            (isLanding() ? 'text-[#795747]' : 'text-[#453f3a]')
          "
        >
          <a routerLink="/" [class]="'transition ' + (isLanding() ? 'hover:text-[#35251F]' : 'hover:text-[#df5b33]')">Home</a>
          <a routerLink="/quiz" [class]="'transition ' + (isLanding() ? 'hover:text-[#35251F]' : 'hover:text-[#df5b33]')">Gift Quiz</a>
          <a routerLink="/occasions" [class]="'transition ' + (isLanding() ? 'hover:text-[#35251F]' : 'hover:text-[#df5b33]')">Occasions</a>
          <a routerLink="/gift-cards" [class]="'transition ' + (isLanding() ? 'hover:text-[#35251F]' : 'hover:text-[#df5b33]')">Digital Cards</a>
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  private readonly router = inject(Router);
  readonly isLanding = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => this.checkIsLanding(this.router.url))
    ),
    { initialValue: this.checkIsLanding(this.router.url) }
  );

  private checkIsLanding(url: string): boolean {
    const clean = (url || '/').split('?')[0].split('#')[0];
    return (
      clean === '' ||
      clean === '/' ||
      clean === '/dashboard' ||
      clean === '/login' ||
      clean === '/signup' ||
      clean === '/quiz' ||
      clean === '/recommendations' ||
      clean === '/wishlist' ||
      clean === '/plans' ||
      clean.startsWith('/plans/') ||
      clean === '/occasions' ||
      clean === '/gift-cards' ||
      clean.startsWith('/gift-cards/')
    );
  }
}
