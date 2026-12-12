import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { calendar, calendarOutline, createOutline, flame, repeatOutline, timeOutline, trashOutline } from 'ionicons/icons';
import { CalendarProgressComponent } from 'src/app/components/calendar.progress/calendar.progress.component';
import { HabitView } from 'src/app/models/views/habit.view';
import { ModalService } from 'src/app/services/modal.service';
import { HabitState } from 'src/app/states/habit.state';
import { getHabitColor } from 'src/app/utils/habit.colors';
import { FrequencyInfo, resolveHabitFrequency } from 'src/app/utils/habit.schedule';

@Component({
  selector: 'app-detail-habit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, RouterLink, CalendarProgressComponent],
  host: {
    '[class.is-expanded]': 'viewProgress()',
  },
  templateUrl: './detail.habit.component.html',
  styleUrls: ['./detail.habit.component.scss'],
})
export class DetailHabitComponent {

  private readonly habitState = inject(HabitState);
  private readonly modalService = inject(ModalService);

  readonly habit = input.required<HabitView>();
  readonly viewProgress = signal<boolean>(false);

  private readonly habitDays = computed(() => this.habit().days);

  readonly habitColor = computed<string>(() => getHabitColor(this.habit().id));
  readonly frequency = computed<FrequencyInfo>(() => resolveHabitFrequency(this.habitDays()));

  constructor() {
    addIcons({ calendar, calendarOutline, createOutline, trashOutline, timeOutline, repeatOutline, 
      flame
    });
  }

  toggleProgress(): void {
    this.viewProgress.update(open => !open);
  }

  async remove(): Promise<void> {
    const id = this.habit().id;
    if (!id) return;

    const isConfirmed = await this.modalService.confirmDelete();
    if (isConfirmed) {
      this.habitState.deleteHabit(id);
    }
  }
}