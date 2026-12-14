import { Injectable, computed, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, finalize } from 'rxjs';
import { GENERAL } from 'src/app/constants/constants';
import { CreateHabitProgressRequest, HabitProgress, UpdateHabitProgressRequest } from 'src/app/models/dtos/habit.progress.model';
import { HabitView } from 'src/app/models/views/habit.view';
import { HabitState } from 'src/app/states/habit.state';

@Injectable({ providedIn: 'root' })
export class HabitProgressActionService {

  private readonly habitState = inject(HabitState);
  private readonly optimisticTimes = signal<Record<string, number>>({});

  private readonly progressIndex = computed(() => {
    const index = new Map<string, HabitProgress>();
    for (const habit of this.habitState.habits()) {
      for (const progress of habit.progress) {
        index.set(this.getKey(habit.id, progress.date), progress);
      }
    }
    return index;
  });

  getProgress(habit: HabitView, dateStr: string): HabitProgress | undefined {
    return this.progressIndex().get(this.getKey(habit.id, dateStr));
  }

  getTimesPerformed(habit: HabitView, dateStr: string): number {
    const key = this.getKey(habit.id, dateStr);
    const optimistic = this.optimisticTimes()[key];
    return optimistic !== undefined
      ? optimistic
      : (this.progressIndex().get(key)?.timesPerformed ?? 0);
  }

  isCompleted(habit: HabitView, dateStr: string): boolean {
    return this.getTimesPerformed(habit, dateStr) > 0;
  }

  hasNote(habit: HabitView, dateStr: string): boolean {
    return this.hasNonEmptyNote(this.getProgress(habit, dateStr)?.note);
  }

  toggle(habit: HabitView, dateStr: string): void {
    const key = this.getKey(habit.id, dateStr);
    if (this.optimisticTimes()[key] !== undefined) {
      return;
    }

    const progress = this.progressIndex().get(key);
    const nextChecked = (progress?.timesPerformed ?? 0) === 0;
    const nextTimes = nextChecked ? 1 : 0;

    this.setOptimistic(key, nextTimes);

    const request$: Observable<unknown> = (!nextChecked && progress && !this.hasNonEmptyNote(progress.note))
      ? this.habitState.deleteHabitProgress(habit.id, progress.id)
      : this.habitState.saveHabitProgress(
          habit.id,
          progress?.id,
          this.buildPayload(habit.id, dateStr, nextTimes, progress)
        );

    request$.pipe(
      catchError(() => EMPTY),
      finalize(() => this.clearOptimistic(key))
    ).subscribe();
  }

  private buildPayload(
    habitId: number,
    date: string,
    timesPerformed: number,
    progress?: HabitProgress
  ): CreateHabitProgressRequest | UpdateHabitProgressRequest {
    const note = progress?.note || GENERAL.EMPTY_STRING;
    return progress
      ? { timesPerformed, note }
      : { habitId, date, timesPerformed, note };
  }

  private hasNonEmptyNote(note?: string | null): boolean {
    return !!note && note.trim().length > 0;
  }

  private getKey(habitId: number, dateStr: string): string {
    return `${habitId}${GENERAL.HYPEN}${dateStr}`;
  }

  private setOptimistic(key: string, times: number): void {
    this.optimisticTimes.update(state => ({ ...state, [key]: times }));
  }

  private clearOptimistic(key: string): void {
    this.optimisticTimes.update(state => {
      const { [key]: _, ...rest } = state;
      return rest;
    });
  }
}