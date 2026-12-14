import { Directive, OnDestroy, input, output } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

const DEFAULT_PRESS_DURATION_MS = 450;
const MOVE_CANCEL_THRESHOLD_PX = 10;
const PRIMARY_BUTTON = 0;

@Directive({
  selector: '[appLongPress]',
  standalone: true,
  host: {
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp()',
    '(pointercancel)': 'cancel()',
    '(pointerleave)': 'cancel()',
  },
})
export class LongPressDirective implements OnDestroy {
  readonly duration = input<number>(DEFAULT_PRESS_DURATION_MS);
  readonly haptic = input<boolean>(true);
  readonly hapticStyle = input<ImpactStyle>(ImpactStyle.Medium);

  readonly shortClick = output<void>();
  readonly longPress = output<void>();

  private timeoutId: ReturnType<typeof setTimeout> | null = null;
  private isLongPressTriggered = false;
  private startX = 0;
  private startY = 0;

  protected onPointerDown(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== PRIMARY_BUTTON) return;

    this.cancel();
    this.isLongPressTriggered = false;
    this.startX = event.clientX;
    this.startY = event.clientY;

    this.timeoutId = setTimeout(() => {
      this.isLongPressTriggered = true;
      this.timeoutId = null;
      this.triggerHaptic();
      this.longPress.emit();
    }, this.duration());
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.timeoutId) return;

    const moveX = Math.abs(event.clientX - this.startX);
    const moveY = Math.abs(event.clientY - this.startY);
    if (moveX > MOVE_CANCEL_THRESHOLD_PX || moveY > MOVE_CANCEL_THRESHOLD_PX) {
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

  private triggerHaptic(): void {
    if (!this.haptic() || !Capacitor.isNativePlatform()) return;

    void Haptics.impact({ style: this.hapticStyle() }).catch(() => undefined);
  }
}