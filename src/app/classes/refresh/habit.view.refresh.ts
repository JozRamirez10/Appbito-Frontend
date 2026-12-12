import { Directive, inject } from '@angular/core';
import { HabitState } from '../../states/habit.state';
import { getTwoMonthlyRangesForDate } from '../../utils/helpers';
import { BaseViewRefresh } from './base.view.refresh';

@Directive()
export abstract class HabitViewRefresh extends BaseViewRefresh {

  protected readonly habitState = inject(HabitState);

  override loadData(): void {
    const ranges = getTwoMonthlyRangesForDate(new Date());
    this.habitState.loadHabitsWithProgress(ranges.start, ranges.end);
  }

  protected override checkIsLoading(): boolean {
    return this.habitState.isLoading();
  }

  protected override checkHasData(): boolean {
    return this.habitState.habits().length > 0;
  }
}