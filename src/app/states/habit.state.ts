import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, forkJoin, map, of, retry, switchMap, tap } from 'rxjs';
import { APP } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { MonthStatus } from 'src/app/enums/month.status.enum';
import { CreateHabitRequest, Habit, UpdateHabitRequest } from 'src/app/models/dtos/habit.model';
import { CreateHabitProgressRequest, HabitProgress, HabitProgressMonthly, UpdateHabitProgressRequest } from 'src/app/models/dtos/habit.progress.model';
import { MonthRecord, MonthStatusRecord } from 'src/app/models/internal/month.status.record';
import { HabitView } from 'src/app/models/views/habit.view';
import { HabitProgressService } from 'src/app/services/habit.progress.service';
import { HabitService } from 'src/app/services/habit.service';
import { ModalService } from 'src/app/services/modal.service';
import { catchAndNotify, decodeDateString, getMonthsFromRange, notifyError } from 'src/app/utils/helpers';

@Injectable({
  providedIn: 'root',
})
export class HabitState {

  private readonly habitService = inject(HabitService);
  private readonly habitProgressService = inject(HabitProgressService);
  private readonly modalService = inject(ModalService);

  private readonly loadedMonthlyKeys = new Set<string>();
  private readonly loadingStreakIds = new Set<number>();
  private pendingMonthlyRequests = 0;

  public readonly habits = signal<HabitView[]>([]);
  public readonly isLoading = signal<boolean>(false);

  public readonly monthStatusRecord = signal<MonthStatusRecord[]>([]);
  public readonly habitProgressMonthly = signal<HabitProgressMonthly[]>([]);
  public readonly isMonthlyLoading = signal<boolean>(false);

  loadHabitsWithProgress(startDate: string, endDate: string): void {
    this.isLoading.set(true);
    const period = getMonthsFromRange(startDate, endDate);

    this.habitService.getMyHabits().pipe(
      switchMap((habits: Habit[]) => {
        if (!habits || habits.length === 0) {
          return of([]);
        }

        const progressRequests = habits.map(habit =>
          this.habitProgressService.getProgressByDateRange(habit.id, startDate, endDate).pipe(
            map((progressData: HabitProgress[]): HabitView => ({
              ...habit,
              progress: progressData,
              hasProgressError: false,
            })),
            catchError(() =>
              of<HabitView>({
                ...habit,
                progress: [],
                hasProgressError: true,
              })
            )
          )
        );

        return forkJoin(progressRequests);
      }),
      finalize(() => this.isLoading.set(false))
    ).subscribe({
      next: (habitsWithProgress: HabitView[]) => {
        this.loadingStreakIds.clear();
        this.habits.set(habitsWithProgress);

        const freshRecords: MonthStatusRecord[] = habitsWithProgress.flatMap(habit => {
          const status = habit.hasProgressError ? MonthStatus.ERROR : MonthStatus.SUCCESS;
          return period.map(p => ({ habitId: habit.id, year: p.year, month: p.month, status }));
        });

        this.monthStatusRecord.set(freshRecords);
      },
      error: (err: HttpErrorResponse) => {
        notifyError(err, ModalActions.ERROR_HABITS_LOADING, this.modalService);
      },
    });
  }

  loadHabitStreak(habitId: number): void {
    const currentHabit = this.habits().find(h => h.id === habitId);

    if (!currentHabit || currentHabit.streak !== undefined || this.loadingStreakIds.has(habitId)) {
      return;
    }

    this.loadingStreakIds.add(habitId);

    this.habitProgressService.getHabitStreak(habitId).pipe(
      finalize(() => this.loadingStreakIds.delete(habitId))
    ).subscribe({
      next: (streakValue) => this.updateHabit(habitId, { streak: streakValue }),
      error: () => this.updateHabit(habitId, { streak: null }),
    });
  }

  loadMissingStreaks(habits: readonly HabitView[]): void {
    habits.forEach(habit => {
      if (habit.streak === undefined) {
        this.loadHabitStreak(habit.id);
      }
    });
  }

  saveHabit(payload: Partial<HabitView>) {
    const {
      id,
      progress,
      streak,
      hasProgressError,
      name = '',
      days = [],
      ...request
    } = payload;

    const request$ = id
      ? this.habitService.updateHabit(id, { name, days, ...request } as UpdateHabitRequest).pipe(
          tap((updatedHabit) =>
            this.updateHabit(updatedHabit.id, {
              ...updatedHabit,
              hour: updatedHabit.hour ?? undefined,
            })
          )
        )
      : this.habitService.createHabit({ name, days, ...request } as CreateHabitRequest).pipe(
          tap((newHabit) => {
            const newHabitView: HabitView = {
              ...newHabit,
              progress: [],
              hasProgressError: false,
            };
            this.habits.update(current => [newHabitView, ...current]);
          })
        );

    return request$.pipe(
      catchAndNotify(ModalActions.ERROR_SAVE, this.modalService, true)
    );
  }

  deleteHabit(id: number): void {
    this.modalService.showModal(ModalActions.LOADING);

    this.habitService.deleteHabit(id).pipe(
      finalize(() => this.modalService.dismissLoading())
    ).subscribe({
      next: () => {
        this.loadingStreakIds.delete(id);
        this.habits.update(current => current.filter(h => h.id !== id));
        this.monthStatusRecord.update(records => records.filter(r => r.habitId !== id));
        this.habitProgressMonthly.update(records => records.filter(r => r.habitId !== id));

        for (const key of this.loadedMonthlyKeys) {
          if (key.endsWith(`-${id}`)) {
            this.loadedMonthlyKeys.delete(key);
          }
        }

        this.modalService.showModal(ModalActions.DELETE);
      },
      error: (err: HttpErrorResponse) => {
        notifyError(err, ModalActions.ERROR_DELETE, this.modalService);
      },
    });
  }

  loadProgress(habitId: number, startDate: string, endDate: string): void {
    const period = getMonthsFromRange(startDate, endDate);

    const allCached = period.every(m => {
      const status = this.getMonthStatus({ habitId, year: m.year, month: m.month });
      return status === MonthStatus.SUCCESS || status === MonthStatus.LOADING;
    });

    if (allCached) return;

    this.setMonthStatus(habitId, period, MonthStatus.LOADING);

    this.habitProgressService.getProgressByDateRange(habitId, startDate, endDate).pipe(
      retry(APP.RETRY)
    ).subscribe({
      next: (newData) => {
        if (!this.habits().some(h => h.id === habitId)) return;

        this.setMonthStatus(habitId, period, MonthStatus.SUCCESS);
        if (newData.length === 0) return;

        this.mutateHabitProgress(habitId, (currentProgress) => {
          const newIds = new Set(newData.map(p => p.id));
          return [...currentProgress.filter(p => !newIds.has(p.id)), ...newData];
        });
      },
      error: () => {
        if (!this.habits().some(h => h.id === habitId)) return;
        this.setMonthStatus(habitId, period, MonthStatus.ERROR);
      },
    });
  }

  saveHabitProgress(
    habitId: number,
    progressId: number | undefined,
    payload: CreateHabitProgressRequest | UpdateHabitProgressRequest
  ) {
    const oldTimes = progressId
      ? (this.getProgressRecord(habitId, progressId)?.timesPerformed ?? 0)
      : 0;

    const request$ = progressId
      ? this.habitProgressService.updateProgress(
          progressId,
          payload as UpdateHabitProgressRequest
        ).pipe(
          tap((updatedRecord) => {
            this.mutateHabitProgress(habitId, (progress) =>
              progress.map(p => (p.id === updatedRecord.id ? updatedRecord : p))
            );
            this.updateMonthlyProgress(
              habitId,
              updatedRecord.date,
              updatedRecord.timesPerformed - oldTimes
            );
          })
        )
      : this.habitProgressService.createProgress(payload as CreateHabitProgressRequest).pipe(
          tap((newRecord) => {
            this.mutateHabitProgress(habitId, (progress) => [...progress, newRecord]);
            this.updateMonthlyProgress(habitId, newRecord.date, newRecord.timesPerformed);
          })
        );

    return request$.pipe(
      catchAndNotify(ModalActions.ERROR_SAVE, this.modalService, true)
    );
  }

  deleteHabitProgress(habitId: number, progressId: number) {
    const oldRecord = this.getProgressRecord(habitId, progressId);

    return this.habitProgressService.deleteProgress(progressId).pipe(
      tap(() => {
        this.mutateHabitProgress(habitId, (progress) =>
          progress.filter(p => p.id !== progressId)
        );
        if (oldRecord) {
          this.updateMonthlyProgress(habitId, oldRecord.date, -oldRecord.timesPerformed);
        }
      }),
      catchAndNotify(ModalActions.ERROR_DELETE, this.modalService, true)
    );
  }

  loadHabitProgressMonthly(
    years: number[],
    options?: { habitIds?: number[]; force?: boolean }
  ): void {
    const targetIds = options?.habitIds ?? this.habits().map(h => h.id);
    if (years.length === 0 || targetIds.length === 0) return;

    const force = options?.force ?? false;
    const yearsToFetch = force
      ? years
      : years.filter(year =>
          targetIds.some(id => !this.loadedMonthlyKeys.has(this.getLoadedMonthlyKey(year, id)))
        );

    if (yearsToFetch.length === 0) return;

    const keysToFetch = yearsToFetch.flatMap(year =>
      targetIds.map(id => this.getLoadedMonthlyKey(year, id))
    );
    keysToFetch.forEach(key => this.loadedMonthlyKeys.add(key));

    this.pendingMonthlyRequests++;
    this.isMonthlyLoading.set(true);

    this.habitProgressService.getMonthlyProgress(yearsToFetch, targetIds).pipe(
      finalize(() => {
        this.pendingMonthlyRequests = Math.max(0, this.pendingMonthlyRequests - 1);
        if (this.pendingMonthlyRequests === 0) {
          this.isMonthlyLoading.set(false);
        }
      })
    ).subscribe({
      next: (newData: HabitProgressMonthly[]) => {
        const fetchedYears = new Set(yearsToFetch);
        const fetchedIds = new Set(targetIds);

        this.habitProgressMonthly.update(current => [
          ...current.filter(d => !(fetchedYears.has(d.year) && fetchedIds.has(d.habitId))),
          ...newData,
        ]);
      },
      error: () => {
        keysToFetch.forEach(key => this.loadedMonthlyKeys.delete(key));
      },
    });
  }

  public getMonthStatus(monthRecord: MonthRecord): MonthStatus | undefined {
    return this.monthStatusRecord().find(s => this.isSameMonthRecord(s, monthRecord))?.status;
  }

  private getLoadedMonthlyKey(year: number, habitId: number): string {
    return `${year}-${habitId}`;
  }

  private updateHabit(habitId: number, changes: Partial<HabitView>): void {
    this.habits.update(habits =>
      habits.map(h => (h.id === habitId ? { ...h, ...changes } : h))
    );
  }

  private isSameMonthRecord(a: MonthRecord, b: MonthRecord): boolean {
    return a.habitId === b.habitId && a.year === b.year && a.month === b.month;
  }

  private setMonthStatus(
    habitId: number,
    period: { year: number; month: number }[],
    status: MonthStatus
  ): void {
    this.updateMonthStatus(
      period.map(p => ({ habitId, year: p.year, month: p.month, status }))
    );
  }

  private updateMonthStatus(newRecords: MonthStatusRecord[]): void {
    this.monthStatusRecord.update(current => {
      const filtered = current.filter(old =>
        !newRecords.some(n => this.isSameMonthRecord(n, old))
      );
      return [...filtered, ...newRecords];
    });
  }

  private mutateHabitProgress(
    habitId: number,
    mutator: (currentProgress: HabitProgress[]) => HabitProgress[]
  ): void {
    this.habits.update(habits =>
      habits.map(h => (h.id === habitId ? { ...h, progress: mutator(h.progress) } : h))
    );
  }

  private getProgressRecord(habitId: number, progressId: number): HabitProgress | undefined {
    return this.habits()
      .find(h => h.id === habitId)?.progress
      .find(p => p.id === progressId);
  }

  private updateMonthlyProgress(habitId: number, dateStr: string, difference: number): void {
    if (difference === 0) return;

    const dateDecoded = decodeDateString(dateStr);
    const recordToMatch: MonthRecord = {
      habitId,
      year: dateDecoded.year,
      month: dateDecoded.month + 1,
    };

    this.habitProgressMonthly.update(current => {
      const index = current.findIndex(stat => this.isSameMonthRecord(stat, recordToMatch));

      if (index >= 0) {
        const updated = [...current];
        updated[index] = {
          ...updated[index],
          totalTimesPerformed: Math.max(0, updated[index].totalTimesPerformed + difference),
        };
        return updated;
      }

      if (difference > 0) {
        return [...current, { ...recordToMatch, totalTimesPerformed: difference }];
      }

      return current;
    });
  }
}