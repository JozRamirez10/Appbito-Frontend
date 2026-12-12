import { HABIT_FREQUENCIES } from '../constants/constants';
import { DaysOfWeek } from '../enums/days.enum';

export const DAY_PRESETS = {
  all: 'all',
  weekdays: 'weekdays',
  weekends: 'weekends',
} as const;

export type DayPreset = (typeof DAY_PRESETS)[keyof typeof DAY_PRESETS];

export interface DayOption {
  readonly value: DaysOfWeek;
  readonly short: string;
  readonly label: string;
}

export interface DayPresetOption {
  readonly value: DayPreset;
  readonly label: string;
  readonly frequencyLabel: string;
  readonly days: readonly DaysOfWeek[];
}

export interface FrequencyInfo {
  readonly label: string | null;
  readonly days: readonly string[];
}

export const HABIT_DAY_OPTIONS: readonly DayOption[] = [
  { value: DaysOfWeek.MONDAY, short: 'Mon', label: 'Monday' },
  { value: DaysOfWeek.TUESDAY, short: 'Tue', label: 'Tuesday' },
  { value: DaysOfWeek.WEDNESDAY, short: 'Wed', label: 'Wednesday' },
  { value: DaysOfWeek.THURSDAY, short: 'Thu', label: 'Thursday' },
  { value: DaysOfWeek.FRIDAY, short: 'Fri', label: 'Friday' },
  { value: DaysOfWeek.SATURDAY, short: 'Sat', label: 'Saturday' },
  { value: DaysOfWeek.SUNDAY, short: 'Sun', label: 'Sunday' },
];

export const ALL_HABIT_DAYS: readonly DaysOfWeek[] = HABIT_DAY_OPTIONS.map(d => d.value);

export const HABIT_DAY_PRESETS: readonly DayPresetOption[] = [
  {
    value: DAY_PRESETS.all,
    label: 'Every day',
    frequencyLabel: HABIT_FREQUENCIES.ALL_WEEK,
    days: ALL_HABIT_DAYS,
  },
  {
    value: DAY_PRESETS.weekdays,
    label: 'Weekdays',
    frequencyLabel: HABIT_FREQUENCIES.WEEKDAYS,
    days: [
      DaysOfWeek.MONDAY,
      DaysOfWeek.TUESDAY,
      DaysOfWeek.WEDNESDAY,
      DaysOfWeek.THURSDAY,
      DaysOfWeek.FRIDAY,
    ],
  },
  {
    value: DAY_PRESETS.weekends,
    label: 'Weekends',
    frequencyLabel: HABIT_FREQUENCIES.WEEKEND,
    days: [DaysOfWeek.SATURDAY, DaysOfWeek.SUNDAY],
  },
];

const EMPTY_FREQUENCY: FrequencyInfo = { label: null, days: [] };

export function matchesDaySet(
  selected: ReadonlySet<DaysOfWeek>,
  target: readonly DaysOfWeek[]
): boolean {
  return selected.size === target.length && target.every(day => selected.has(day));
}

export function findDayPreset(selected: ReadonlySet<DaysOfWeek>): DayPresetOption | null {
  return HABIT_DAY_PRESETS.find(preset => matchesDaySet(selected, preset.days)) ?? null;
}

export function resolveHabitFrequency(rawDays?: Iterable<DaysOfWeek> | null): FrequencyInfo {
  if (!rawDays) return EMPTY_FREQUENCY;

  const daysSet = new Set(rawDays);
  if (daysSet.size === 0) return EMPTY_FREQUENCY;

  const preset = findDayPreset(daysSet);
  if (preset) return { label: preset.frequencyLabel, days: [] };

  return {
    label: null,
    days: HABIT_DAY_OPTIONS
      .filter(option => daysSet.has(option.value))
      .map(option => option.short),
  };
}