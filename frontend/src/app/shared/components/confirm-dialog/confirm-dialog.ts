import { Component, HostListener, input, output } from '@angular/core';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  template: `
    @if (open()) {
      <div
        (click)="onBackdropClick($event)"
        class="tgl-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#35251F]/55 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
      >
        <div
          class="tgl-modal-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[2px] border border-[#B99B83]/60 bg-[#FFFFFF] p-6 shadow-xl sm:p-7"
        >
          <p class="text-[10px] font-medium tracking-[0.22em] text-[#795747] uppercase">
            Confirm Action
          </p>
          <h3 id="confirm-dialog-title" class="mt-1.5 font-['Fraunces'] text-xl font-normal text-[#35251F]">
            {{ title() }}
          </h3>
          <p class="mt-2.5 text-sm leading-relaxed text-[#795747]">{{ message() }}</p>
          <div
            class="mt-6 flex flex-col-reverse gap-2.5 border-t border-[#E9DCCE] pt-5 sm:flex-row sm:justify-end sm:gap-3"
          >
            <button
              type="button"
              (click)="cancelled.emit()"
              class="inline-flex min-h-[44px] w-full items-center justify-center rounded-[2px] border border-[#B99B83] bg-[#F8F3EC] px-5 py-2.5 text-xs font-medium tracking-wide text-[#35251F] transition hover:border-[#35251F] hover:bg-[#E9DCCE] active:scale-[0.98] sm:w-auto sm:py-2"
            >
              Cancel
            </button>
            <button
              type="button"
              (click)="confirmed.emit()"
              class="inline-flex min-h-[44px] w-full items-center justify-center rounded-[2px] bg-[#35251F] px-5 py-2.5 text-xs font-medium tracking-wide text-[#FFFFFF] transition hover:bg-[#795747] active:scale-[0.98] sm:w-auto sm:py-2"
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

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) {
      this.cancelled.emit();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.cancelled.emit();
    }
  }
}

