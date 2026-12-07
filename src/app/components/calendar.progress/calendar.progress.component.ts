import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { IonIcon, IonModal, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { chevronBackOutline, chevronForwardOutline, cloudOfflineOutline, refreshOutline } from 'ionicons/icons';
import { CALENDAR } from 'src/app/constants/constants';
import { LongPressDirective } from 'src/app/directives/long.press.directive';
import { MonthStatus } from 'src/app/enums/month.status.enum';
import { HabitProgress } from 'src/app/models/dtos/habit.progress.model';
import { HabitView } from 'src/app/models/views/habit.view';
import { HabitProgressActionService } from 'src/app/services/habit.progress.action.service';
import { HabitState } from 'src/app/states/habit.state';
import { getHabitColor } from 'src/app/utils/habit.colors';
import { formatDateToString, getMonthlyRanges, getTwoMonthlyRangesForDate } from 'src/app/utils/helpers';
import { DetailHabitProgressComponent } from '../detail.habit.progress/detail.habit.progress.component';

interface CalendarCell {
  readonly key: string;
  readonly date: Date | null;
  readonly dayNumber: number | null;
  readonly done: number;
  readonly hasNote: boolean;
  readonly isToday: boolean;
  readonly isFuture: boolean;
  readonly isInteractive: boolean;
  readonly title: string;
}

interface DayProgressSummary {
  done: number;
  hasNote: boolean;
}

const EMPTY_PROGRESS: HabitProgress[] = [];

function createEmptyCell(key: string): CalendarCell {
  return {
    key,
    date: null,
    dayNumber: null,
    done: 0,
    hasNote: false,
    isToday: false,
    isFuture: false,
    isInteractive: false,
    title: '',
  };
}

function buildCellTitle(done: number, note: boolean, canEdit: boolean): string {
  if (canEdit) {
    const status = done > 0 ? `${done}x completed` : note ? 'Has note' : 'Not completed';
    return `${status} · Click to toggle, hold or right-click for details`;
  }

  if (done > 0 && note) return `${done}x completed · View note`;
  if (done > 0) return `${done}x completed`;
  return note ? 'View note' : '';
}

@Component({
  selector: 'app-calendar-progress',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonModal, IonSpinner, LongPressDirective, DetailHabitProgressComponent],
  templateUrl: './calendar.progress.component.html',
  styleUrls: ['./calendar.progress.component.scss'],
})
export class CalendarProgressComponent {

  private readonly habitState = inject(HabitState);
  private readonly progressAction = inject(HabitProgressActionService);

  readonly edit = input<boolean>(false);
  readonly habitId = input.required<number>();

  readonly weekDays: readonly string[] = CALENDAR.WEEKDAYS;

  private readonly currentDate = signal<Date>(new Date());
  readonly isOpen = signal<boolean>(false);
  readonly selectedDay = signal<Date | null>(null);

  readonly habitColor = computed<string>(() => getHabitColor(this.habitId()));

  private readonly habit = computed<HabitView | undefined>(() => {
    const id = this.habitId();
    return this.habitState.habits().find(h => h.id === id);
  });

  readonly habitProgress = computed<HabitProgress[]>(() => this.habit()?.progress ?? EMPTY_PROGRESS);

  readonly currentMonthLabel = computed<string>(() => {
    const date = this.currentDate();
    return `${CALENDAR.MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
  });

  readonly isCurrentMonth = computed<boolean>(() => {
    const date = this.currentDate();
    const now = new Date();
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });

  private readonly currentMonthStatus = computed<MonthStatus>(() => {
    const date = this.currentDate();
    return this.habitState.getMonthStatus({
      habitId: this.habitId(),
      year: date.getFullYear(),
      month: date.getMonth(),
    }) ?? MonthStatus.SUCCESS;
  });

  readonly isLoading = computed<boolean>(() => this.currentMonthStatus() === MonthStatus.LOADING);
  readonly hasError = computed<boolean>(() => this.currentMonthStatus() === MonthStatus.ERROR);

  private readonly progressByDate = computed<ReadonlyMap<string, DayProgressSummary>>(() => {
    const map = new Map<string, DayProgressSummary>();

    for (const entry of this.habitProgress()) {
      const done = entry.timesPerformed >= 1 ? entry.timesPerformed : 0;
      const note = Boolean(entry.note?.length);
      const existing = map.get(entry.date);

      if (existing) {
        if (existing.done === 0 && done > 0) existing.done = done;
        if (note) existing.hasNote = true;
      } else {
        map.set(entry.date, { done, hasNote: note });
      }
    }

    return map;
  });

  readonly calendarCells = computed<readonly CalendarCell[]>(() => {
    const date = this.currentDate();
    const year = date.getFullYear();
    const month = date.getMonth();
    const canEdit = this.edit();
    const progressMap = this.progressByDate();

    const firstDayOfMonth = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const leadingEmpty = (firstDayOfMonth + 6) % 7;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    const cells: CalendarCell[] = [];

    for (let i = 0; i < leadingEmpty; i++) {
      cells.push(createEmptyCell(`lead-${year}-${month}-${i}`));
    }

    for (let dayNum = 1; dayNum <= totalDays; dayNum++) {
      const dayDate = new Date(year, month, dayNum);
      const dayTime = dayDate.getTime();
      const dateKey = formatDateToString(dayDate);
      const summary = progressMap.get(dateKey);

      const done = summary?.done ?? 0;
      const note = summary?.hasNote ?? false;

      cells.push({
        key: dateKey,
        date: dayDate,
        dayNumber: dayNum,
        done,
        hasNote: note,
        isToday: dayTime === todayStart,
        isFuture: dayTime > todayStart,
        isInteractive: canEdit || note,
        title: buildCellTitle(done, note, canEdit),
      });
    }

    const trailingEmpty = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailingEmpty; i++) {
      cells.push(createEmptyCell(`trail-${year}-${month}-${i}`));
    }

    return cells;
  });

  readonly monthStats = computed(() => {
    let completedDays = 0;
    let totalCompletions = 0;

    for (const cell of this.calendarCells()) {
      if (cell.done > 0) {
        completedDays++;
        totalCompletions += cell.done;
      }
    }

    return { completedDays, totalCompletions };
  });

  constructor() {
    addIcons({ chevronBackOutline, chevronForwardOutline, cloudOfflineOutline, refreshOutline });

    effect(() => {
      const id = this.habitId();
      const date = this.currentDate();

      untracked(() => {
        if (!id) return;
        this.loadMonthProgress(id, date, this.isCurrentMonth());
      });
    });
  }

  changeMonth(offset: number): void {
    const current = this.currentDate();
    this.currentDate.set(new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  goToCurrentMonth(): void {
    if (this.isCurrentMonth()) return;
    this.currentDate.set(new Date());
  }

  retryCurrentMonth(): void {
    this.loadMonthProgress(this.habitId(), this.currentDate(), false);
  }

  onDayShortClick(cell: CalendarCell): void {
    if (!cell.date || !cell.isInteractive) return;

    if (this.edit()) {
      const currentHabit = this.habit();
      if (currentHabit) {
        this.progressAction.toggle(currentHabit, cell.key);
      }
      return;
    }

    this.openDayDetail(cell);
  }

  onDayContextMenu(event: MouseEvent, cell: CalendarCell): void {
    if (!cell.date || !cell.isInteractive) return;
    event.preventDefault();
    this.openDayDetail(cell);
  }

  openDayDetail(cell: CalendarCell): void {
    if (!cell.date || !cell.isInteractive) return;
    this.selectedDay.set(cell.date);
    this.isOpen.set(true);
  }

  closeModal(): void {
    this.isOpen.set(false);
    this.selectedDay.set(null);
  }

  private loadMonthProgress(habitId: number, date: Date, includeAdjacent: boolean): void {
    const ranges = includeAdjacent
      ? getTwoMonthlyRangesForDate(date)
      : getMonthlyRanges(date);
    this.habitState.loadProgress(habitId, ranges.start, ranges.end);
  }
}