import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRouterLink } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowBackOutline, calendarOutline, checkmarkOutline, chevronDownOutline, createOutline, flame, repeatOutline, sparklesOutline, timeOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm, FieldErrors, FormField, StringFormField } from 'src/app/classes/form/base.form';
import { APP, CSS_VARIABLES, FORM_HABIT_MESSAGES, GENERAL, HABIT_FREQUENCIES, PATHS } from 'src/app/constants/constants';
import { DaysOfWeek } from 'src/app/enums/days.enum';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { Habit } from 'src/app/models/dtos/habit.model';
import { HabitView } from 'src/app/models/views/habit.view';
import { HabitState } from 'src/app/states/habit.state';
import { validateRequired } from 'src/app/utils/form.validators';
import { getHabitColor } from 'src/app/utils/habit.colors';
import { dateToDatetimeStr } from 'src/app/utils/helpers';
import { CalendarProgressComponent } from '../calendar.progress/calendar.progress.component';

const FORM_MODES = {
  create: 'create',
  edit: 'edit',
  view: 'view',
} as const;

const DAY_PRESETS = {
  all: 'all',
  weekdays: 'weekdays',
  weekends: 'weekends',
} as const;

type FormMode = (typeof FORM_MODES)[keyof typeof FORM_MODES];
type DayPreset = (typeof DAY_PRESETS)[keyof typeof DAY_PRESETS];
type HabitFormField = keyof Pick<Habit, 'name' | 'description' | 'days' | 'hour'>;

type HabitFormValues = {
  [K in HabitFormField]: K extends 'days' ? readonly DaysOfWeek[] : string;
};

interface DayOption {
  readonly value: DaysOfWeek;
  readonly short: string;
  readonly label: string;
}

interface DayPresetOption {
  readonly value: DayPreset;
  readonly label: string;
  readonly frequencyLabel: string;
  readonly days: readonly DaysOfWeek[];
}

const NO_HABIT_ID = GENERAL.ZERO;
const HOUR_STRING_LENGTH = 5;
const DEFAULT_ACCENT_COLOR = `var(${CSS_VARIABLES.APP_ACCENT})`;

const INITIAL_FORM: Readonly<HabitFormValues> = {
  name: GENERAL.EMPTY_STRING,
  description: GENERAL.EMPTY_STRING,
  days: [],
  hour: GENERAL.EMPTY_STRING,
};

const DAY_OPTIONS: readonly DayOption[] = [
  { value: DaysOfWeek.MONDAY, short: 'Mon', label: 'Monday' },
  { value: DaysOfWeek.TUESDAY, short: 'Tue', label: 'Tuesday' },
  { value: DaysOfWeek.WEDNESDAY, short: 'Wed', label: 'Wednesday' },
  { value: DaysOfWeek.THURSDAY, short: 'Thu', label: 'Thursday' },
  { value: DaysOfWeek.FRIDAY, short: 'Fri', label: 'Friday' },
  { value: DaysOfWeek.SATURDAY, short: 'Sat', label: 'Saturday' },
  { value: DaysOfWeek.SUNDAY, short: 'Sun', label: 'Sunday' },
];

const ALL_DAY_VALUES: readonly DaysOfWeek[] = DAY_OPTIONS.map(d => d.value);

const DAY_PRESET_OPTIONS: readonly DayPresetOption[] = [
  {
    value: DAY_PRESETS.all,
    label: 'Every day',
    frequencyLabel: HABIT_FREQUENCIES.ALL_WEEK,
    days: ALL_DAY_VALUES,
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

const MODE_COPY: Record<FormMode, { readonly title: string; readonly subtitle: string }> = {
  [FORM_MODES.create]: { title: 'New Habit', subtitle: 'Build a consistent daily routine' },
  [FORM_MODES.edit]: { title: 'Edit Habit', subtitle: 'Update routine details and history' },
  [FORM_MODES.view]: { title: 'Habit Details', subtitle: 'Schedule and monthly progress' },
};

function normalizeHour(raw?: string | null): string {
  if (!raw) return GENERAL.EMPTY_STRING;
  if (raw.includes(GENERAL.SEPARATE_DATETIME)) {
    return dateToDatetimeStr(new Date(raw));
  }
  return raw.slice(0, HOUR_STRING_LENGTH);
}

function matchesDaySet(selected: ReadonlySet<DaysOfWeek>, target: readonly DaysOfWeek[]): boolean {
  return selected.size === target.length && target.every(day => selected.has(day));
}

@Component({
  selector: 'app-form.habit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonContent,
    IonIcon,
    IonRouterLink,
    RouterLink,
    CalendarProgressComponent,
  ],
  templateUrl: './form.habit.component.html',
  styleUrls: ['./form.habit.component.scss'],
})
export class FormHabitComponent extends BaseForm<HabitFormValues> {

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly habitState = inject(HabitState);

  readonly dayOptions = DAY_OPTIONS;
  readonly dayPresets = DAY_PRESET_OPTIONS;

  readonly habitId = signal<number>(NO_HABIT_ID);
  readonly hourAllowed = signal<boolean>(false);
  readonly showEditProgress = signal<boolean>(false);

  private readonly viewMode = signal<FormMode>(FORM_MODES.create);

  readonly isViewMode = computed<boolean>(() => this.viewMode() === FORM_MODES.view);
  readonly isEditMode = computed<boolean>(() => this.viewMode() === FORM_MODES.edit);

  readonly currentHabit = computed<HabitView | null>(() => {
    const id = this.habitId();
    return id > NO_HABIT_ID ? (this.habitState.habits().find(h => h.id === id) ?? null) : null;
  });

  readonly habitColor = computed<string>(() => {
    const id = this.habitId();
    return id > NO_HABIT_ID ? getHabitColor(id) : DEFAULT_ACCENT_COLOR;
  });

  readonly selectedDaysSet = computed<ReadonlySet<DaysOfWeek>>(() => {
    const activeDays = this.isViewMode() ? (this.currentHabit()?.days ?? []) : this.form().days;
    return new Set(activeDays);
  });

  readonly activePreset = computed<DayPresetOption | null>(() => {
    const selected = this.selectedDaysSet();
    return DAY_PRESET_OPTIONS.find(preset => matchesDaySet(selected, preset.days)) ?? null;
  });

  readonly frequencyLabel = computed<string | null>(
    () => this.activePreset()?.frequencyLabel ?? null
  );

  readonly pageTitle = computed<string>(() => MODE_COPY[this.viewMode()].title);
  readonly pageSubtitle = computed<string>(() => MODE_COPY[this.viewMode()].subtitle);

  readonly backRoute = computed<string[]>(() => [
    this.isEditMode() ? PATHS.LIST_HABITS : PATHS.DAILY_HABITS,
  ]);

  readonly editRoute = computed<(string | number)[]>(() => [
    PATHS.HABIT,
    this.habitId(),
    FORM_MODES.edit,
  ]);

  protected readonly validationErrors = computed<FieldErrors<HabitFormValues>>(() => {
    const { name, hour } = this.form();

    return {
      name: validateRequired(name, FORM_HABIT_MESSAGES.NAME_REQUIRED),
      description: null,
      days: null,
      hour: this.hourAllowed() && !normalizeHour(hour) ? FORM_HABIT_MESSAGES.HOUR_REQUIRED : null,
    };
  });

  constructor() {
    super(INITIAL_FORM);
    addIcons({ alertCircleOutline, arrowBackOutline, calendarOutline, checkmarkOutline, 
      chevronDownOutline, createOutline, flame, repeatOutline, sparklesOutline, timeOutline
    });

    this.route.paramMap
      .pipe(takeUntilDestroyed())
      .subscribe(params => this.initializeFromParams(params));
  }

  onTextInput(field: StringFormField<HabitFormValues>, event: Event): void {
    this.onInput(field, event);
  }

  toggleHourAllowed(): void {
    const next = !this.hourAllowed();
    this.hourAllowed.set(next);

    if (!next) {
      this.setFieldValue(this.fields.hour, GENERAL.EMPTY_STRING);
    } else if (!this.form().hour) {
      this.setFieldValue(this.fields.hour, dateToDatetimeStr(new Date()));
    } else {
      this.clearFieldError(this.fields.hour);
    }
  }

  toggleDay(day: DaysOfWeek): void {
    const nextSet = new Set(this.form().days);
    if (nextSet.has(day)) {
      nextSet.delete(day);
    } else {
      nextSet.add(day);
    }
    this.setFieldValue(
      this.fields.days,
      ALL_DAY_VALUES.filter(d => nextSet.has(d))
    );
  }

  applyDayPreset(preset: DayPresetOption): void {
    const nextDays = this.activePreset()?.value === preset.value ? [] : [...preset.days];
    this.setFieldValue(this.fields.days, nextDays);
  }

  toggleEditProgress(): void {
    this.showEditProgress.update(open => !open);
  }

  onSubmit(event?: Event): void {
    if (!this.prepareSubmit(event)) return;

    const { name, description, days, hour } = this.form();
    const id = this.habitId();
    const payload: Partial<Habit> = {
      ...(id > NO_HABIT_ID ? { id } : {}),
      name: name.trim(),
      description: description.trim(),
      days: [...days],
      hour: this.hourAllowed() ? normalizeHour(hour) : undefined,
    };

    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.habitState.saveHabit(payload).pipe(
      finalize(() => this.modalService.dismissLoading())
    ).subscribe({
      next: () => {
        this.router.navigate([PATHS.LIST_HABITS]);
      },
      error: (err: HttpErrorResponse) => {
        this.isSubmitting.set(false);
        this.handleFormError(err);
      },
    });
  }

  protected override areExtraRulesValid(): boolean {
    return this.form().days.length > 0;
  }

  protected override resolveFieldError(
    field: FormField<HabitFormValues>,
    validationError: string | null,
    backendError?: string
  ): string | null {
    if (field === this.fields.hour) {
      return backendError || validationError;
    }
    return super.resolveFieldError(field, validationError, backendError);
  }

  private initializeFromParams(params: ParamMap): void {
    const id = Number(params.get(APP.ID)) || NO_HABIT_ID;
    const rawView = params.get(APP.VIEW) || GENERAL.EMPTY_STRING;
    const mode: FormMode =
      rawView === FORM_MODES.view
        ? FORM_MODES.view
        : rawView === FORM_MODES.edit || id > NO_HABIT_ID
          ? FORM_MODES.edit
          : FORM_MODES.create;

    this.viewMode.set(mode);
    this.showEditProgress.set(false);

    if (id > NO_HABIT_ID) {
      const existingHabit = this.habitState.habits().find(h => h.id === id);

      if (!existingHabit) {
        this.resetForm();
        this.router.navigate([PATHS.LIST_HABITS]);
        return;
      }

      const existingHour = normalizeHour(existingHabit.hour);
      this.habitId.set(id);
      this.hourAllowed.set(Boolean(existingHour));
      this.resetForm({
        name: existingHabit.name ?? GENERAL.EMPTY_STRING,
        description: existingHabit.description ?? GENERAL.EMPTY_STRING,
        days: ALL_DAY_VALUES.filter(d => existingHabit.days?.includes(d)),
        hour: existingHour,
      });

      if (mode === FORM_MODES.view) {
        this.habitState.loadHabitStreak(id);
      }
    } else {
      this.habitId.set(NO_HABIT_ID);
      this.hourAllowed.set(false);
      this.resetForm();
    }
  }
}