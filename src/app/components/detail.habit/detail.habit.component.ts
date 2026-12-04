import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { calendar, calendarOutline, createOutline, flame, repeatOutline, timeOutline, trashOutline } from 'ionicons/icons';
import { CalendarProgressComponent } from 'src/app/components/calendar.progress/calendar.progress.component';
import { HABIT_FREQUENCIES } from 'src/app/constants/constants';
import { DaysOfWeek } from 'src/app/enums/days.enum';
import { HabitView } from 'src/app/models/views/habit.view';
import { ModalService } from 'src/app/services/modal.service';
import { HabitState } from 'src/app/states/habit.state';
import { getHabitColor } from 'src/app/utils/habit.colors';

interface FrequencyInfo {
  readonly label: string | null;
  readonly days: readonly string[];
}

const WEEK_ORDER: readonly string[] = Object.values(DaysOfWeek);
const EMPTY_FREQUENCY: FrequencyInfo = { label: null, days: [] };
const ALL_WEEK_FREQUENCY: FrequencyInfo = { label: HABIT_FREQUENCIES.ALL_WEEK, days: [] };
const WEEKDAYS_FREQUENCY: FrequencyInfo = { label: HABIT_FREQUENCIES.WEEKDAYS, days: [] };
const WEEKEND_FREQUENCY: FrequencyInfo = { label: HABIT_FREQUENCIES.WEEKEND, days: [] };

function resolveFrequency(rawDays?: Iterable<string> | null): FrequencyInfo {
  if (!rawDays) return EMPTY_FREQUENCY;

  const daysSet = new Set(rawDays);
  const total = daysSet.size;

  if (total === 0) return EMPTY_FREQUENCY;
  if (total === WEEK_ORDER.length) return ALL_WEEK_FREQUENCY;

  const hasSat = daysSet.has(DaysOfWeek.SATURDAY);
  const hasSun = daysSet.has(DaysOfWeek.SUNDAY);

  if (total === 5 && !hasSat && !hasSun) return WEEKDAYS_FREQUENCY;
  if (total === 2 && hasSat && hasSun) return WEEKEND_FREQUENCY;

  return {
    label: null,
    days: WEEK_ORDER
      .filter(day => daysSet.has(day))
      .map(day => `${day.charAt(0).toUpperCase()}${day.slice(1, 3).toLowerCase()}`),
  };
}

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
  readonly frequency = computed<FrequencyInfo>(() => resolveFrequency(this.habitDays()));

  constructor() {
    addIcons({ calendar, calendarOutline, createOutline, trashOutline, timeOutline, repeatOutline, 
      flame });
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