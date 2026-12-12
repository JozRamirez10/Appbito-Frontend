import { ChangeDetectionStrategy, Component, computed, inject, output, signal, untracked } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { chevronBackOutline, chevronForwardOutline, todayOutline } from 'ionicons/icons';
import { CALENDAR } from 'src/app/constants/constants';
import { LongPressDirective } from 'src/app/directives/long.press.directive';
import { HabitView } from 'src/app/models/views/habit.view';
import { HabitProgressActionService } from 'src/app/services/habit.progress.action.service';
import { HabitState } from 'src/app/states/habit.state';
import { getHabitColor } from 'src/app/utils/habit.colors';
import { formatDateToString, getMondayDayIndex, getMonthlyRanges, isToday } from 'src/app/utils/helpers';

export interface WeekDayInfo {
  date: Date;
  dateStr: string;
  isToday: boolean;
  completionPercent: number;
}

@Component({
  selector: 'app-calendar-week-progress',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, LongPressDirective],
  templateUrl: './calendar.week.progress.component.html',
  styleUrls: ['./calendar.week.progress.component.scss'],
})
export class CalendarWeekProgressComponent {

  private readonly habitState = inject(HabitState);
  private readonly progressAction = inject(HabitProgressActionService);

  readonly habits = this.habitState.habits;
  readonly monthNames = CALENDAR.MONTH_NAMES;
  readonly weekdays = CALENDAR.WEEKDAYS;
  readonly getHabitColor = getHabitColor;

  readonly currentDay = signal<Date>(new Date());

  readonly weekDays = computed<WeekDayInfo[]>(() => {
    const current = this.currentDay();
    const startOffset = getMondayDayIndex(current);
    const startOfWeek = new Date(current);
    startOfWeek.setDate(current.getDate() - startOffset);

    const allHabits = this.habits();
    const totalHabits = allHabits.length;

    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(startOfWeek);
      date.setDate(startOfWeek.getDate() + i);
      const dateStr = formatDateToString(date);
      const completed = totalHabits === 0
        ? 0
        : allHabits.filter(h => this.progressAction.isCompleted(h, dateStr)).length;

      return {
        date,
        dateStr,
        isToday: isToday(date),
        completionPercent: totalHabits === 0 ? 0 : Math.round((completed / totalHabits) * 100),
      };
    });
  });

  readonly isCurrentWeek = computed<boolean>(() => this.weekDays().some(day => day.isToday));

  readonly openDetail = output<{ habit: HabitView; date: Date }>();

  constructor() {
    addIcons({ chevronBackOutline, chevronForwardOutline, todayOutline });
  }

  changeWeek(offset: number): void {
    const newDate = new Date(this.currentDay());
    newDate.setDate(newDate.getDate() + (offset * 7));
    this.setWeekDate(newDate);
  }

  goToCurrentWeek(): void {
    this.setWeekDate(new Date());
  }

  private setWeekDate(newDate: Date): void {
    this.currentDay.set(newDate);

    const days = this.weekDays();
    const start = getMonthlyRanges(days[0].date).start;
    const end = getMonthlyRanges(days[days.length - 1].date).end;

    untracked(() => {
      this.habits().forEach(habit => {
        this.habitState.loadProgress(habit.id, start, end);
      });
    });
  }

  getDoneCount(dateStr: string, habit: HabitView): number {
    return this.progressAction.getTimesPerformed(habit, dateStr);
  }

  getWeeklyTotal(habit: HabitView): number {
    return this.weekDays().reduce((sum, day) => sum + this.progressAction.getTimesPerformed(habit, day.dateStr), 0);
  }

  hasNoteData(dateStr: string, habit: HabitView): boolean {
    return this.progressAction.hasNote(habit, dateStr);
  }

  isConnectedLeft(habit: HabitView, index: number): boolean {
    if (index <= 0) return false;
    return this.progressAction.isCompleted(habit, this.weekDays()[index - 1].dateStr);
  }

  isConnectedRight(habit: HabitView, index: number): boolean {
    const days = this.weekDays();
    if (index >= days.length - 1) return false;
    return this.progressAction.isCompleted(habit, days[index + 1].dateStr);
  }

  onToggleDay(habit: HabitView, dateStr: string): void {
    this.progressAction.toggle(habit, dateStr);
  }

  openDetailModal(habit: HabitView, date: Date): void {
    this.openDetail.emit({ habit, date });
  }
}