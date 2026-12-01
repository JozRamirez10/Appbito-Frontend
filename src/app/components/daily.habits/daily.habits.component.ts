import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonModal, IonRefresher, IonRefresherContent, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, calendarOutline, checkmarkCircle, checkmarkOutline, documentTextOutline, ellipsisHorizontal, flame, listOutline, personOutline, statsChartOutline } from 'ionicons/icons';
import { HabitViewRefresh } from 'src/app/classes/refresh/habit.view.refresh';
import { LongPressDirective } from 'src/app/directives/long.press.directive';
import { DaysOfWeek } from 'src/app/enums/days.enum';
import { HabitView } from 'src/app/models/views/habit.view';
import { HabitProgressActionService } from 'src/app/services/habit.progress.action.service';
import { formatDateToString, getDayOfWeek, getTwoMonthlyRangesForDate, todayToString } from '../../utils/helpers';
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

  private readonly progressAction = inject(HabitProgressActionService);

  todayDate = signal<Date>(new Date());
  todayStr = computed(() => formatDateToString(this.todayDate()));
  todayNameOfWeek = signal<DaysOfWeek>(getDayOfWeek());

  readonly habits = this.habitState.habits;

  dailyHabits = computed(() => {
    const today = this.todayStr();
    return this.habits()
      .filter(habit => habit.days.includes(this.todayNameOfWeek()))
      .sort((a, b) =>
        Number(this.progressAction.isCompleted(a, today)) -
        Number(this.progressAction.isCompleted(b, today))
      );
  });

  completedCount = computed(() => {
    const today = this.todayStr();
    return this.dailyHabits().filter(habit => this.progressAction.isCompleted(habit, today)).length;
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

  protected override checkHasData(): boolean {
    return super.checkHasData() && this.todayStr() === todayToString();
  }

  override loadData(): void {
    this.todayDate.set(new Date());
    this.todayNameOfWeek.set(getDayOfWeek());

    const ranges = getTwoMonthlyRangesForDate(this.todayDate());
    this.habitState.loadHabitsWithProgress(ranges.start, ranges.end);
  }

  getTimesPerformed(habit: HabitView): number {
    return this.progressAction.getTimesPerformed(habit, this.todayStr());
  }

  isChecked(habit: HabitView): boolean {
    return this.progressAction.isCompleted(habit, this.todayStr());
  }

  hasNote(habit: HabitView): boolean {
    return this.progressAction.hasNote(habit, this.todayStr());
  }

  onToggleHabit(habit: HabitView): void {
    this.progressAction.toggle(habit, this.todayStr());
  }

  openDetailModal(habit: HabitView, date: Date = this.todayDate()): void {
    this.selectedHabit.set(habit);
    this.selectedDate.set(date);
    this.isOpen.set(true);
  }

  handleOpenDetailFromCalendar(event: { habit: HabitView; date: Date }): void {
    this.openDetailModal(event.habit, event.date);
  }
}