import { afterNextRender, Component, ElementRef, HostListener, input, output, viewChild } from "@angular/core";

@Component({
  selector: 'app-delete-confirmation',
  templateUrl: './delete-confirmation.html',
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
  },
})
export class DeleteConfirmation {
  readonly contactName = input.required<string>();
  readonly deleting = input(false);
  readonly error = input<string | null>(null);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');
  private readonly cancelButton = viewChild.required<ElementRef<HTMLButtonElement>>('cancelButton');

  constructor() {
    afterNextRender(() => this.cancelButton().nativeElement.focus());
  }

  confirm(): void {
    if (this.deleting()) return;
    this.confirmed.emit();
  }

  cancel(): void {
    if (this.deleting()) return;
    this.cancelled.emit();
  }

  onEscape(event: Event): void {
    if (this.deleting()) return;
    event.preventDefault();
    this.cancel();
  }

  onDialogKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;

    const dialog = this.dialog().nativeElement;

    const focusableElements = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), ' +
        'a[href], ' +
        '[tabindex]:not([tabindex="-1"])',
      ),
    ).filter(element =>
      element.getClientRects().length > 0
    );

    if (focusableElements.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const first = focusableElements[0];
    const last = focusableElements[focusableElements.length - 1];
    const activeElement = document.activeElement;

    if (event.shiftKey) {
      if (activeElement === first || !dialog.contains(activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else {
      if (activeElement === last || !dialog.contains(activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }
  }
}