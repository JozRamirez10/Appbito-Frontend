import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { IonIcon, IonPopover } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { helpCircleOutline } from 'ionicons/icons';
import { UI_HINTS } from 'src/app/constants/constants';

@Component({
  selector: 'app-help-tooltip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonPopover],
  templateUrl: './help.tooltip.component.html',
  styleUrls: ['./help.tooltip.component.scss'],
})
export class HelpTooltipComponent {

  readonly message = input<string>(UI_HINTS.HABIT_INTERACTION);

  protected readonly isOpen = signal<boolean>(false);
  protected readonly popoverEvent = signal<Event | undefined>(undefined);

  constructor() {
    addIcons({ helpCircleOutline });
  }

  protected open(event: Event): void {
    event.stopPropagation();
    this.popoverEvent.set(event);
    this.isOpen.set(true);
  }
}
