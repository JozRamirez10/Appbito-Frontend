import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { catchError, Observable, throwError } from 'rxjs';
import { APP, ERRORS, GENERAL } from '../constants/constants';
import { DaysOfWeek } from '../enums/days.enum';
import { ModalActions } from '../enums/modal.actions.enum';
import { Months } from '../enums/months.enum';
import { HabitProgress } from '../models/dtos/habit.progress.model';
import { ModalService } from '../services/modal.service';

const DATE_PART_LENGTH = 2;
const FILE_SIZE_DECIMALS = 2;
const INTERCEPTOR_STATUS_CODES: ReadonlySet<number> = new Set(ERRORS.ERROR_STATUS_INTERCEPTOR);

const DAY_MAP: readonly DaysOfWeek[] = [
  DaysOfWeek.SUNDAY,
  DaysOfWeek.MONDAY,
  DaysOfWeek.TUESDAY,
  DaysOfWeek.WEDNESDAY,
  DaysOfWeek.THURSDAY,
  DaysOfWeek.FRIDAY,
  DaysOfWeek.SATURDAY,
];

/**********************
 * Date
 **********************/

export function getDayOfWeek(): DaysOfWeek {
  return DAY_MAP[new Date().getDay()];
}

export function dateToDatetimeStr(date: Date): string {
  const hour = date.getHours().toString().padStart(APP.HOUR_CHARS, GENERAL.ZERO_STRING);
  const minutes = date.getMinutes().toString().padStart(APP.MINUTES_CHARS, GENERAL.ZERO_STRING);
  return [hour, minutes].join(GENERAL.COLON);
}

export function formatDateToString(date: Date): string {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(DATE_PART_LENGTH, GENERAL.ZERO_STRING);
  const day = date.getDate().toString().padStart(DATE_PART_LENGTH, GENERAL.ZERO_STRING);
  return [year, month, day].join(GENERAL.HYPEN);
}

export function todayToString(): string {
  return formatDateToString(new Date());
}

export function isToday(day: Date): boolean {
  return Boolean(day) && compareDay(day, new Date());
}

export function decodeDateString(dateString: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateString.split(GENERAL.HYPEN).map(Number);
  return { year, month: month - 1, day };
}

export function compareDay(day1: Date, day2: Date): boolean {
  return (
    day1.getDate() === day2.getDate() &&
    day1.getMonth() === day2.getMonth() &&
    day1.getFullYear() === day2.getFullYear()
  );
}

export function getTwoMonthlyRangesForDate(date: Date): { start: string; end: string } {
  const prevMonthDate = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  const nextMonthDate = new Date(date.getFullYear(), date.getMonth() + 1, 1);

  return {
    start: getMonthlyRanges(prevMonthDate).start,
    end: getMonthlyRanges(nextMonthDate).end,
  };
}

export function getMonthlyRanges(day: Date): { start: string; end: string } {
  const startOfCurrentMonth = new Date(day.getFullYear(), day.getMonth(), 1);
  const endOfCurrentMonth = new Date(day.getFullYear(), day.getMonth() + 1, 0);

  return {
    start: formatDateToString(startOfCurrentMonth),
    end: formatDateToString(endOfCurrentMonth),
  };
}

export function getMonthsFromRange(
  startDate: string,
  endDate: string
): { year: number; month: number }[] {
  const start = decodeDateString(startDate);
  const end = decodeDateString(endDate);

  const period: { year: number; month: number }[] = [];
  let currentYear = start.year;
  let currentMonth = start.month;

  while (currentYear < end.year || (currentYear === end.year && currentMonth <= end.month)) {
    period.push({ year: currentYear, month: currentMonth });
    currentMonth++;

    if (currentMonth > Months.DEC) {
      currentMonth = Months.JAN;
      currentYear++;
    }
  }

  return period;
}

/**********************
 * Progress
 **********************/

export function getMonthlyProgressKey(year: number, month: number, habitId: number): string {
  return [year, month, habitId].join(GENERAL.HYPEN);
}

export function getDone(day: Date, habitProgress: readonly HabitProgress[]): number {
  if (!day || !habitProgress) return 0;

  const dayStr = formatDateToString(day);
  const progress = habitProgress.find(p => p.date === dayStr && p.timesPerformed >= 1);

  return progress ? progress.timesPerformed : 0;
}

export function hasNote(day: Date, habitProgress: readonly HabitProgress[]): boolean {
  if (!day || !habitProgress) return false;

  const dayStr = formatDateToString(day);
  return habitProgress.some(p => p.date === dayStr && Boolean(p.note?.length));
}

/**********************
 * Files
 **********************/

export function formatFileSize(bytes: number): string {
  const kb = bytes / APP.SIZE_KB;
  if (kb < APP.SIZE_KB) return `${Math.round(kb)} KB`;
  return `${(kb / APP.SIZE_KB).toFixed(FILE_SIZE_DECIMALS)} MB`;
}

/**********************
 * Errors
 **********************/

export function hasNotErrorInterceptors(err: HttpErrorResponse): boolean {
  return !INTERCEPTOR_STATUS_CODES.has(err.status);
}

export function notifyError(
  err: HttpErrorResponse,
  action: ModalActions,
  modalService: ModalService,
  ignoreBadRequest = false
): void {
  if (!hasNotErrorInterceptors(err)) return;
  if (ignoreBadRequest && err.status === HttpStatusCode.BadRequest) return;

  modalService.showModal(action);
}

export function catchAndNotify<T>(
  action: ModalActions,
  modalService: ModalService,
  ignoreBadRequest = false
) {
  return catchError<T, Observable<never>>((err: HttpErrorResponse) => {
    notifyError(err, action, modalService, ignoreBadRequest);
    return throwError(() => err);
  });
}