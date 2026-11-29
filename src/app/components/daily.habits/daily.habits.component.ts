import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonModal, IonRefresher, IonRefresherContent, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, calendarOutline, checkmarkCircle, checkmarkOutline, documentTextOutline, ellipsisHorizontal, flame, listOutline, personOutline, statsChartOutline } from 'ionicons/icons';
import { EMPTY, catchError, finalize } from 'rxjs';
import { HabitViewRefresh } from 'src/app/classes/habit.view.refresh';
import { GENERAL } from 'src/app/constants/constants';
import { LongPressDirective } from 'src/app/directives/long-press.directive';
import { DaysOfWeek } from 'src/app/enums/days.enum';
import { CreateHabitProgressRequest, UpdateHabitProgressRequest } from 'src/app/models/dtos/habit.progress.model';
import { HabitView } from 'src/app/models/views/habit.view';
import { getDayOfWeek, getTwoMonthlyRangesForDate, todayToString } from '../../utils/helpers';
import { CalendarWeekProgressComponent } from '../calendar.week.progress/calendar.week.progress.component';
import { ChartMonthProgressComponent } from '../chart.month.progress/chart.month.progress.component';
import { DetailHabitProgressComponent } from '../detail.habit.progress/detail.habit.progress.component';
import { HelpTooltipComponent } from '../help.tooltip/help.tooltip.component';

@Component({
  selector: 'app-daily.habits',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonRefresher,
    IonRefresherContent,
    IonSpinner,
    IonIcon,
    IonContent,
    IonModal,
    RouterLink,
    DatePipe,
    LongPressDirective,
    DetailHabitProgressComponent,
    CalendarWeekProgressComponent,
    ChartMonthProgressComponent,
    HelpTooltipComponent,
  ],
  templateUrl: './daily.habits.component.html',
  styleUrls: ['./daily.habits.component.scss'],
})
export class DailyHabitsComponent extends HabitViewRefresh {

  todayDate = signal<Date>(new Date());
  todayStr = signal<string>(todayToString());
  todayNameOfWeek = signal<DaysOfWeek>(getDayOfWeek() as DaysOfWeek);

  private readonly optimisticChecked = signal<Record<number, boolean>>({});
  private readonly pendingIds = new Set<number>();

  readonly habits = this.habitState.habits;

  dailyHabits = computed(() => {
    return this.habitState.habits()
      .filter(habit => habit.days.includes(this.todayNameOfWeek()))
      .sort((a, b) => Number(this.isChecked(a)) - Number(this.isChecked(b)));
  });

  completedCount = computed(() => {
    return this.dailyHabits().filter(habit => this.isChecked(habit)).length;
  });

  completionPercentage = computed(() => {
    const total = this.dailyHabits().length;
    return total === 0 ? 0 : Math.round((this.completedCount() / total) * 100);
  });

  isAllCompleted = computed(() => {
    const total = this.dailyHabits().length;
    return total > 0 && this.completedCount() === total;
  });

  isOpen = signal<boolean>(false);
  selectedHabit = signal<HabitView | null>(null);
  selectedDate = signal<Date>(new Date());

  constructor() {
    super();
    addIcons({ personOutline, listOutline, addOutline, documentTextOutline, ellipsisHorizontal, 
      checkmarkOutline, checkmarkCircle, flame, calendarOutline, statsChartOutline
    });

    effect(() => {
      const currentDailyHabits = this.dailyHabits();
      untracked(() => {
        currentDailyHabits.forEach(habit => {
          if (habit.streak === undefined) {
            this.habitState.loadHabitStreak(habit.id);
          }
        });
      });
    });
  }

  override loadData(): void {
    this.todayDate.set(new Date());
    this.todayStr.set(todayToString());
    this.todayNameOfWeek.set(getDayOfWeek() as DaysOfWeek);

    const ranges = getTwoMonthlyRangesForDate(this.todayDate());
    this.habitState.loadHabitsWithProgress(ranges.start, ranges.end);
  }

  getTodayProgress(habit: HabitView) {
    return habit.progress.find(p => p.date === this.todayStr());
  }

  getTimesPerformed(habit: HabitView): number {
    return this.getTodayProgress(habit)?.timesPerformed ?? 0;
  }

  isChecked(habit: HabitView): boolean {
    const optimistic = this.optimisticChecked()[habit.id];
    return optimistic !== undefined ? optimistic : this.getTimesPerformed(habit) > 0;
  }

  hasNote(habit: HabitView): boolean {
    const note = this.getTodayProgress(habit)?.note;
    return !!note && note.trim().length > 0;
  }

  openDetailModal(habit: HabitView, date: Date = this.todayDate()) {
    this.selectedHabit.set(habit);
    this.selectedDate.set(date);
    this.isOpen.set(true);
  }

  onToggleHabit(habit: HabitView): void {
    if (this.pendingIds.has(habit.id)) {
      return;
    }

    const nextCheckedState = !this.isChecked(habit);
    const progress = this.getTodayProgress(habit);
    const currentTimes = progress?.timesPerformed ?? 0;

    if ((!nextCheckedState && !progress) || (nextCheckedState && currentTimes >= 1)) {
      return;
    }

    this.setOptimisticState(habit.id, nextCheckedState);
    this.pendingIds.add(habit.id);

    if (!nextCheckedState && progress && !this.hasNote(habit)) {
      this.habitState.deleteHabitProgress(habit.id, progress.id).pipe(
        catchError(() => EMPTY),
        finalize(() => this.clearOptimisticState(habit.id))
      ).subscribe();
      return;
    }

    const timesPerformed = nextCheckedState ? 1 : 0;
    const note = progress?.note || GENERAL.EMPTY_STRING;

    const payload = progress
      ? { timesPerformed, note } as UpdateHabitProgressRequest
      : { habitId: habit.id, date: this.todayStr(), timesPerformed, note } as CreateHabitProgressRequest;

    this.habitState.saveHabitProgress(habit.id, progress?.id, payload).pipe(
      catchError(() => EMPTY),
      finalize(() => this.clearOptimisticState(habit.id))
    ).subscribe();
  }

  private setOptimisticState(habitId: number, checked: boolean) {
    this.optimisticChecked.update(state => ({ ...state, [habitId]: checked }));
  }

  private clearOptimisticState(habitId: number) {
    this.optimisticChecked.update(state => {
      const { [habitId]: _, ...rest } = state;
      return rest;
    });
    this.pendingIds.delete(habitId);
  }

  handleOpenDetailFromCalendar(event: { habit: HabitView; date: Date }) {
    this.openDetailModal(event.habit, event.date);
  }
}