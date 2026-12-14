import { ChangeDetectionStrategy, Component, computed, effect, signal, untracked } from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular/standalone';
import { ApexAxisChartSeries } from 'apexcharts';
import { BaseHabitChart } from 'src/app/classes/chart/base.habit.chart';
import { HelpTooltipComponent } from 'src/app/components/help.tooltip/help.tooltip.component';
import { CALENDAR } from 'src/app/constants/constants';
import { LongPressDirective } from 'src/app/directives/long.press.directive';
import { getMonthlyProgressKey } from 'src/app/utils/helpers';

const MONTH_LABELS = CALENDAR.MONTH_NAMES.map(name => name.slice(0, 3));

@Component({
  selector: 'app-chart-month-progress',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonSpinner, IonIcon, LongPressDirective, HelpTooltipComponent],
  templateUrl: './chart.month.progress.component.html',
  styleUrls: ['./chart.month.progress.component.scss'],
})
export class ChartMonthProgressComponent extends BaseHabitChart {

  private readonly thisYear = new Date().getFullYear();
  private readonly thisMonth = new Date().getMonth();

  readonly currentYear = signal<number>(this.thisYear);
  readonly isCurrentYear = computed<boolean>(() => this.currentYear() === this.thisYear);
  readonly chartCategories = signal<string[]>(MONTH_LABELS).asReadonly();

  override readonly currentMarkerLabel = computed<string | null>(() =>
    this.isCurrentYear() ? MONTH_LABELS[this.thisMonth] : null
  );

  override readonly forecastCount = computed<number>(() => {
    if (!this.isCurrentYear() || this.thisMonth === 0) return 0;
    return MONTH_LABELS.length - this.thisMonth;
  });

  private readonly hasHabits = computed<boolean>(() => this.habitState.habits().length > 0);

  private readonly yearStats = computed(() => {
    const year = this.currentYear();
    return this.habitState.habitProgressMonthly().filter(stat => stat.year === year);
  });

  readonly hasYearData = computed<boolean>(() =>
    this.yearStats().some(stat => stat.totalTimesPerformed > 0)
  );

  readonly hasChartData = computed<boolean>(() => this.hasHabits() && this.hasYearData());

  readonly chartSeries = computed<ApexAxisChartSeries>(() => {
    const habits = this.habitState.habits();
    if (habits.length === 0) return [];

    const year = this.currentYear();
    const isCurrentYear = this.isCurrentYear();
    const statsMap = new Map<string, number>();

    for (const stat of this.yearStats()) {
      statsMap.set(
        getMonthlyProgressKey(stat.year, stat.month, stat.habitId),
        stat.totalTimesPerformed
      );
    }

    return habits.map(habit => ({
      name: habit.name,
      data: MONTH_LABELS.map((_, index) => {
        if (isCurrentYear && index > this.thisMonth) return null;
        return statsMap.get(getMonthlyProgressKey(year, index + 1, habit.id)) ?? 0;
      }),
    }));
  });

  constructor() {
    super();

    effect(() => {
      if (!this.hasHabits()) return;
      const year = this.currentYear();

      untracked(() => {
        this.habitState.loadHabitProgressMonthly([year - 1, year]);
      });
    });
  }

  changeYear(offset: number): void {
    this.setYear(this.currentYear() + offset);
  }

  goToCurrentYear(): void {
    this.setYear(this.thisYear);
  }

  override reloadData(): void {
    this.habitState.loadHabitProgressMonthly([this.currentYear()], { force: true });
  }

  private setYear(year: number): void {
    if (year === this.currentYear() || year > this.thisYear) return;
    this.resetZoom();
    this.currentYear.set(year);
  }
}
