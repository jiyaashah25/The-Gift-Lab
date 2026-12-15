import { Component, ElementRef, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CurrencyService } from '../../../core/services/currency.service';

@Component({
  selector: 'app-currency-selector',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="relative w-full">
      <button
        type="button"
        [id]="inputId()"
        (click)="toggleOpen()"
        [attr.aria-expanded]="open()"
        aria-haspopup="listbox"
        class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/65 px-3.5 py-2.5 text-left text-sm text-[#35251F] transition hover:border-[#35251F] focus:border-[#35251F] focus:bg-[#FFFFFF]"
      >
        <span class="flex min-w-0 items-center gap-2 truncate">
          <span aria-hidden="true">{{ selectedOption().flag }}</span>
          <span class="font-medium">{{ selectedOption().code }}</span>
          <span class="truncate text-[#795747]">
            — {{ selectedOption().name }} ({{ selectedOption().symbol }})
          </span>
        </span>
        <span class="shrink-0 text-xs text-[#795747]" aria-hidden="true">{{ open() ? '▲' : '▼' }}</span>
      </button>

      @if (open()) {
        <div
          class="absolute z-40 mt-1.5 w-full rounded-[2px] border border-[#B99B83] bg-[#FFFFFF] shadow-xl"
        >
          <div class="border-b border-[#E9DCCE] p-2.5">
            <input
              type="search"
              [ngModel]="query()"
              (ngModelChange)="query.set($event)"
              placeholder="Search currency, code, or symbol..."
              aria-label="Search currency"
              class="min-h-[38px] w-full rounded-[2px] border border-[#B99B83]/70 bg-[#F8F3EC]/70 px-3 py-1.5 text-xs text-[#35251F] placeholder:text-[#85644F] outline-none focus:border-[#35251F] focus:bg-[#FFFFFF]"
            />
          </div>
          <ul
            role="listbox"
            class="max-h-60 overflow-y-auto divide-y divide-[#E9DCCE]/60 py-1"
          >
            @if (filteredCurrencies().length === 0) {
              <li class="px-3.5 py-3 text-xs text-[#795747]">
                No currencies match "{{ query() }}".
              </li>
            } @else {
              @for (item of filteredCurrencies(); track item.code) {
                <li>
                  <button
                    type="button"
                    role="option"
                    [attr.aria-selected]="item.code === selectedCode()"
                    (click)="selectCurrency(item.code)"
                    class="flex min-h-[40px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition"
                    [class]="
                      item.code === selectedCode()
                        ? 'bg-[#35251F] font-medium text-[#FFFFFF]'
                        : 'text-[#35251F] hover:bg-[#F8F3EC]'
                    "
                  >
                    <span class="flex min-w-0 items-center gap-2 truncate">
                      <span aria-hidden="true">{{ item.flag }}</span>
                      <span class="font-semibold">{{ item.code }}</span>
                      <span
                        class="truncate"
                        [class]="item.code === selectedCode() ? 'text-[#E9DCCE]' : 'text-[#795747]'"
                      >
                        {{ item.name }}
                      </span>
                    </span>
                    <span
                      class="shrink-0 font-medium"
                      [class]="item.code === selectedCode() ? 'text-[#E9DCCE]' : 'text-[#795747]'"
                    >
                      {{ item.symbol }}
                    </span>
                  </button>
                </li>
              }
            }
          </ul>
        </div>
      }
    </div>
  `,
})
export class CurrencySelectorComponent {
  private readonly currencyService = inject(CurrencyService);
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly inputId = input('currency-selector');
  readonly value = input<string | null>(null);
  readonly valueChange = output<string>();

  readonly open = signal(false);
  readonly query = signal('');

  readonly selectedCode = computed(() => this.value() || this.currencyService.selectedCurrency());

  readonly selectedOption = computed(() => {
    const code = this.selectedCode();
    return (
      this.currencyService.currencies().find((c) => c.code === code) || {
        code,
        name: code,
        symbol: code,
        flag: '🌐',
        decimals: 2,
      }
    );
  });

  readonly filteredCurrencies = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.currencyService.currencies();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  });

  toggleOpen(): void {
    this.open.update((v) => !v);
    if (!this.open()) {
      this.query.set('');
    }
  }

  selectCurrency(code: string): void {
    this.open.set(false);
    this.query.set('');
    this.valueChange.emit(code);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    if (!this.hostRef.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) {
      this.open.set(false);
    }
  }
}
