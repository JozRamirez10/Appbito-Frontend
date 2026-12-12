import { Months } from "src/app/enums/months.enum";

export interface MonthRecord {
  readonly habitId: number;
  readonly year: number;
  readonly month: Months;
}