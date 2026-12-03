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
        <div class="w-full max-w-md rounded-2xl border border-[#e8e2da] bg-white p-6 shadow-xl">
          <h3 class="font-['Fraunces'] text-lg font-semibold text-[#1a1816]">{{ title() }}</h3>
          <p class="mt-2 text-sm leading-relaxed text-[#453f3a]">{{ message() }}</p>
          <div class="mt-6 flex justify-end gap-3">
            <button
              type="button"
              (click)="cancelled.emit()"
              class="rounded-xl border border-[#dfd7cd] bg-white px-4 py-2 text-sm font-medium text-[#453f3a] hover:bg-[#f5efe8]"
            >
              Cancel
            </button>
            <button
              type="button"
              (click)="confirmed.emit()"
              class="rounded-xl bg-[#c84520] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a53517]"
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

