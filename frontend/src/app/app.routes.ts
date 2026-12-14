import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/landing/landing').then((m) => m.LandingComponent),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/authentication/login').then((m) => m.LoginComponent),
  },
  {
    path: 'signup',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/authentication/signup').then((m) => m.SignupComponent),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/dashboard/dashboard').then((m) => m.DashboardComponent),
  },
  {
    path: 'quiz',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/gift-quiz/gift-quiz').then((m) => m.GiftQuizComponent),
  },
  {
    path: 'recommendations',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/recommendations/recommendations').then(
        (m) => m.RecommendationsComponent
      ),
  },
  {
    path: 'wishlist',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/wishlist/wishlist').then((m) => m.WishlistComponent),
  },
  {
    path: 'plans',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/shared-plans/shared-plans').then((m) => m.SharedPlansComponent),
  },
  {
    path: 'plans/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/shared-plans/shared-plans').then((m) => m.SharedPlansComponent),
  },
  {
    path: 'occasions',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/occasions/occasions').then((m) => m.OccasionsComponent),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/profile/profile').then((m) => m.ProfileComponent),
  },
  {
    path: 'settings',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/settings/settings').then((m) => m.SettingsComponent),
  },
  {
    path: 'gift-cards',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/gift-cards/gift-cards').then((m) => m.GiftCardsComponent),
  },
  {
    path: 'gift-cards/:id',
    loadComponent: () =>
      import('./features/gift-cards/gift-cards').then((m) => m.GiftCardsComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
];