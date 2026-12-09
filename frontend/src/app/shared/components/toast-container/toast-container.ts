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
          role="status"
          class="tgl-toast-enter pointer-events-auto flex items-center justify-between gap-3 rounded-[2px] border border-l-4 px-4 py-3 text-sm shadow-lg transition"
          [class]="
            toast.type === 'success'
              ? 'border-[#B99B83]/70 border-l-[#35251F] bg-[#FFFFFF] text-[#35251F]'
              : toast.type === 'error'
                ? 'border-[#B99B83] border-l-[#795747] bg-[#F8F3EC] text-[#35251F]'
                : 'border-[#B99B83]/70 border-l-[#B99B83] bg-[#E9DCCE] text-[#35251F]'
          "
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <span
              class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] text-[11px] font-semibold"
              [class]="
                toast.type === 'success'
                  ? 'bg-[#35251F] text-[#FFFFFF]'
                  : toast.type === 'error'
                    ? 'bg-[#795747] text-[#FFFFFF]'
                    : 'bg-[#FFFFFF] text-[#35251F]'
              "
              aria-hidden="true"
            >
              {{ toast.type === 'success' ? '✓' : toast.type === 'error' ? '!' : 'i' }}
            </span>
            <span class="leading-snug font-medium break-words">{{ toast.text }}</span>
          </div>
          <button
            type="button"
            (click)="toastService.dismiss(toast.id)"
            class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] text-xs font-semibold text-[#795747] transition hover:bg-[#E9DCCE]/60 hover:text-[#35251F]"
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

