import { ChangeDetectionStrategy, Component, computed, effect, signal, untracked } from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular/standalone';
import { ApexAxisChartSeries } from 'apexcharts';
import { BaseHabitChart } from 'src/app/classes/chart/base.habit.chart';
import { HelpTooltipComponent } from 'src/app/components/help.tooltip/help.tooltip.component';
import { CALENDAR } from 'src/app/constants/constants';
import { LongPressDirective } from 'src/app/directives/long.press.directive';
import { getMonthlyProgressKey } from 'src/app/utils/helpers';

@Component({
  selector: 'app-chart-month-progress',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonSpinner, IonIcon, LongPressDirective, HelpTooltipComponent],
  templateUrl: './chart.month.progress.component.html',
  styleUrls: ['./chart.month.progress.component.scss'],
})
export class ChartMonthProgressComponent extends BaseHabitChart {

  private readonly now = new Date();
  private readonly thisYear = this.now.getFullYear();
  private readonly thisMonth = this.now.getMonth();

  readonly currentYear = signal<number>(this.thisYear);
  readonly isCurrentYear = computed<boolean>(() => this.currentYear() === this.thisYear);

  readonly chartCategories = signal<string[]>(
    CALENDAR.MONTH_NAMES.map(name => name.slice(0, 3))
  );

  override readonly currentMarkerLabel = computed<string | null>(() =>
    this.isCurrentYear() ? this.chartCategories()[this.thisMonth] : null
  );

  private readonly yearStats = computed(() => {
    const year = this.currentYear();
    return this.habitState.habitProgressMonthly().filter(stat => stat.year === year);
  });

  readonly hasYearData = computed<boolean>(() =>
    this.yearStats().some(stat => stat.totalTimesPerformed > 0)
  );

  readonly chartSeries = computed<ApexAxisChartSeries>(() => {
    const habits = this.habitState.habits();
    if (habits.length === 0) return [];

    const year = this.currentYear();
    const statsMap = new Map<string, number>();

    for (const stat of this.yearStats()) {
      statsMap.set(
        getMonthlyProgressKey(stat.year, stat.month, stat.habitId),
        stat.totalTimesPerformed
      );
    }

    return habits.map(habit => ({
      name: habit.name,
      data: CALENDAR.MONTH_NAMES.map(
        (_, index) => statsMap.get(getMonthlyProgressKey(year, index + 1, habit.id)) ?? 0
      ),
    }));
  });

  constructor() {
    super();

    effect(() => {
      const hasHabits = this.habitState.habits().length > 0;
      const year = this.currentYear();

      if (!hasHabits) return;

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
    this.resetZoom();
    this.currentYear.set(year);
  }
}