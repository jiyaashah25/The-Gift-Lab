import { Component, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div
      class="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col gap-2.5 sm:left-auto sm:right-6 sm:bottom-6 sm:w-full sm:max-w-sm"
      aria-live="polite"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg transition"
          [class]="
            toast.type === 'success'
              ? 'border-[#b9d6c4] bg-[#f3f7f4] text-[#224733]'
              : toast.type === 'error'
                ? 'border-[#f1b8ad] bg-[#fdf2f0] text-[#8c2718]'
                : 'border-[#e8e2da] bg-white text-[#1a1816]'
          "
        >
          <span class="leading-snug font-medium">{{ toast.text }}</span>
          <button
            type="button"
            (click)="toastService.dismiss(toast.id)"
            class="shrink-0 text-xs font-semibold opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}

