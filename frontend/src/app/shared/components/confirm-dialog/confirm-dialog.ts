import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-[#1a1816]/45 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
      >
        <div class="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e8e2da] bg-white p-5 shadow-xl sm:p-6">
          <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">{{ title() }}</h3>
          <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">{{ message() }}</p>
          <div class="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              (click)="cancelled.emit()"
              class="min-h-[44px] w-full rounded-xl border border-[#dfd7cd] bg-white px-4 py-2.5 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8] sm:w-auto sm:py-2"
            >
              Cancel
            </button>
            <button
              type="button"
              (click)="confirmed.emit()"
              class="min-h-[44px] w-full rounded-xl bg-[#c84520] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#a53517] sm:w-auto sm:py-2"
            >
              {{ confirmLabel() }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  readonly open = input(false);
  readonly title = input('Confirm action');
  readonly message = input('Are you sure you want to proceed?');
  readonly confirmLabel = input('Confirm');

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}

