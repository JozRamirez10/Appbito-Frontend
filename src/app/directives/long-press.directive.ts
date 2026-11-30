import { Directive, OnDestroy, input, output } from '@angular/core';

@Directive({
  selector: '[appLongPress]',
  standalone: true,
  host: {
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp()',
    '(pointercancel)': 'cancel()',
    '(pointerleave)': 'cancel()'
  }
})
export class LongPressDirective implements OnDestroy {
  readonly duration = input<number>(450);
  readonly shortClick = output<void>();
  readonly longPress = output<void>();

  private timeoutId: ReturnType<typeof setTimeout> | null = null;
  private isLongPressTriggered = false;
  private startX = 0;
  private startY = 0;

  protected onPointerDown(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0) return;

    this.cancel();
    this.isLongPressTriggered = false;
    this.startX = event.clientX;
    this.startY = event.clientY;

    this.timeoutId = setTimeout(() => {
      this.isLongPressTriggered = true;
      this.timeoutId = null;
      this.longPress.emit();
    }, this.duration());
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.timeoutId) return;

    const moveX = Math.abs(event.clientX - this.startX);
    const moveY = Math.abs(event.clientY - this.startY);
    if (moveX > 10 || moveY > 10) {
      this.cancel();
    }
  }

  protected onPointerUp(): void {
    const isShortClick = this.timeoutId !== null && !this.isLongPressTriggered;
    this.cancel();

    if (isShortClick) {
      this.shortClick.emit();
    }
  }

  protected cancel(): void {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }

  ngOnDestroy(): void {
    this.cancel();
  }
}