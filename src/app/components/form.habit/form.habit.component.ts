import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRouterLink } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowBackOutline, calendarOutline, checkmarkOutline, chevronDownOutline, createOutline, flame, repeatOutline, sparklesOutline, timeOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm } from 'src/app/classes/form/base.form';
import { APP, CSS_VARIABLES, FORM_HABIT_MESSAGES, GENERAL, HABIT_FREQUENCIES, VIEWS } from 'src/app/constants/constants';
import { DaysOfWeek } from 'src/app/enums/days.enum';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { Habit } from 'src/app/models/dtos/habit.model';
import { HabitView } from 'src/app/models/views/habit.view';
import { ModalService } from 'src/app/services/modal.service';
import { HabitState } from 'src/app/states/habit.state';
import { getHabitColor } from 'src/app/utils/habit.colors';
import { dateToDatetimeStr } from 'src/app/utils/helpers';
import { CalendarProgressComponent } from '../calendar.progress/calendar.progress.component';

const FORM_MODES = {
  create: 'create',
  edit: 'edit',
  view: 'view',
} as const;

type FormMode = (typeof FORM_MODES)[keyof typeof FORM_MODES];
type DayPreset = 'all' | 'weekdays' | 'weekends';

type HabitFormField = keyof Pick<Habit, 'name' | 'description' | 'days' | 'hour'>;
type HabitTextField = Exclude<HabitFormField, 'days'>;
type HabitFieldMap = { readonly [K in HabitFormField]: K };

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

const HOUR_STRING_LENGTH = 5;
const DEFAULT_ACCENT_COLOR = `var(${CSS_VARIABLES.APP_ACCENT})`;

const INITIAL_FORM: Readonly<HabitFormValues> = {
  name: '',
  description: '',
  days: [],
  hour: '',
};

const FORM_FIELDS = Object.keys(INITIAL_FORM) as readonly HabitFormField[];

const HABIT_FIELDS = Object.fromEntries(
  FORM_FIELDS.map(field => [field, field])
) as HabitFieldMap;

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
    value: 'all',
    label: 'Every day',
    frequencyLabel: HABIT_FREQUENCIES.ALL_WEEK,
    days: ALL_DAY_VALUES,
  },
  {
    value: 'weekdays',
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
    value: 'weekends',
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
  if (!raw) return '';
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
export class FormHabitComponent extends BaseForm {

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly habitState = inject(HabitState);
  private readonly modalService = inject(ModalService);

  readonly fields = HABIT_FIELDS;
  readonly dayOptions = DAY_OPTIONS;
  readonly dayPresets = DAY_PRESET_OPTIONS;

  readonly habitId = signal<number>(0);
  readonly form = signal<HabitFormValues>({ ...INITIAL_FORM });
  readonly hourAllowed = signal<boolean>(false);
  readonly showEditProgress = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);

  private readonly viewMode = signal<FormMode>(FORM_MODES.create);
  private readonly touched = signal<ReadonlySet<HabitFormField>>(new Set());
  private readonly submitted = signal<boolean>(false);

  readonly isViewMode = computed<boolean>(() => this.viewMode() === FORM_MODES.view);
  readonly isEditMode = computed<boolean>(() => this.viewMode() === FORM_MODES.edit);

  readonly currentHabit = computed<HabitView | null>(() => {
    const id = this.habitId();
    return id > 0 ? (this.habitState.habits().find(h => h.id === id) ?? null) : null;
  });

  readonly habitColor = computed<string>(() => {
    const id = this.habitId();
    return id > 0 ? getHabitColor(id) : DEFAULT_ACCENT_COLOR;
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
    `/${this.isEditMode() ? VIEWS.LIST_HABITS : VIEWS.DAILY_HABITS}`,
  ]);

  readonly editRoute = computed<(string | number)[]>(() => [
    `/${VIEWS.HABIT}`,
    this.habitId(),
    FORM_MODES.edit,
  ]);

  private readonly validationErrors = computed<Record<HabitFormField, string | null>>(() => {
    const { name, hour } = this.form();

    return {
      name: name.trim() ? null : FORM_HABIT_MESSAGES.NAME_REQUIRED,
      description: null,
      days: null,
      hour: this.hourAllowed() && !normalizeHour(hour) ? FORM_HABIT_MESSAGES.HOUR_REQUIRED : null,
    };
  });

  readonly fieldErrors = computed<Record<HabitFormField, string | null>>(() => {
    const backend = this.errors();
    const validation = this.validationErrors();
    const result = {} as Record<HabitFormField, string | null>;

    for (const field of FORM_FIELDS) {
      const showClientError = field === HABIT_FIELDS.hour || this.shouldShowError(field);
      result[field] = backend[field] || (showClientError ? validation[field] : null);
    }

    return result;
  });

  private readonly isFormValid = computed<boolean>(() =>
    FORM_FIELDS.every(field => this.validationErrors()[field] === null) &&
    this.form().days.length > 0
  );

  readonly canSubmit = computed<boolean>(() =>
    this.isFormValid() && !this.isSubmitting()
  );

  constructor() {
    super();
    addIcons({ alertCircleOutline, arrowBackOutline, calendarOutline, checkmarkOutline, 
      chevronDownOutline, createOutline, flame, repeatOutline, sparklesOutline, timeOutline
    });

    this.route.paramMap
      .pipe(takeUntilDestroyed())
      .subscribe(params => this.initializeFromParams(params));
  }

  onTextInput(field: HabitTextField, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.form.update(current => ({ ...current, [field]: value }));
    this.clearFieldError(field);
  }

  markTouched(field: HabitFormField): void {
    this.touched.update(current => {
      if (current.has(field)) return current;
      const next = new Set(current);
      next.add(field);
      return next;
    });
  }

  toggleHourAllowed(): void {
    const next = !this.hourAllowed();
    this.hourAllowed.set(next);
    this.clearFieldError(HABIT_FIELDS.hour);

    if (!next) {
      this.form.update(current => ({ ...current, hour: '' }));
    } else if (!this.form().hour) {
      this.form.update(current => ({ ...current, hour: dateToDatetimeStr(new Date()) }));
    }
  }

  toggleDay(day: DaysOfWeek): void {
    this.form.update(current => {
      const nextSet = new Set(current.days);
      if (nextSet.has(day)) {
        nextSet.delete(day);
      } else {
        nextSet.add(day);
      }
      return {
        ...current,
        days: ALL_DAY_VALUES.filter(d => nextSet.has(d)),
      };
    });
    this.clearFieldError(HABIT_FIELDS.days);
  }

  applyDayPreset(preset: DayPresetOption): void {
    const nextDays = this.activePreset()?.value === preset.value ? [] : [...preset.days];
    this.form.update(current => ({ ...current, days: nextDays }));
    this.clearFieldError(HABIT_FIELDS.days);
  }

  toggleEditProgress(): void {
    this.showEditProgress.update(open => !open);
  }

  onSubmit(event?: Event): void {
    event?.preventDefault();
    if (this.isSubmitting()) return;

    this.submitted.set(true);
    this.clearErrors();

    if (!this.isFormValid()) return;

    const { name, description, days, hour } = this.form();
    const id = this.habitId();
    const payload: Partial<Habit> = {
      ...(id > 0 ? { id } : {}),
      name: name.trim(),
      description: description.trim(),
      days: [...days],
      hour: this.hourAllowed() ? normalizeHour(hour) : undefined,
    };

    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.habitState.saveHabit(payload).pipe(
      finalize(() => {
        this.isSubmitting.set(false);
        this.modalService.dismissLoading();
      })
    ).subscribe({
      next: () => {
        this.router.navigate([VIEWS.LIST_HABITS]);
      },
      error: (err: HttpErrorResponse) => {
        this.handleFormError(err);
      },
    });
  }

  private shouldShowError(field: HabitFormField): boolean {
    return this.submitted() || this.touched().has(field);
  }

  private initializeFromParams(params: ParamMap): void {
    const id = Number(params.get(APP.ID)) || 0;
    const rawView = params.get(APP.VIEW) || '';
    const mode: FormMode =
      rawView === FORM_MODES.view
        ? FORM_MODES.view
        : rawView === FORM_MODES.edit || id > 0
          ? FORM_MODES.edit
          : FORM_MODES.create;

    this.viewMode.set(mode);
    this.clearErrors();
    this.touched.set(new Set());
    this.submitted.set(false);
    this.showEditProgress.set(false);

    if (id > 0) {
      const existingHabit = this.habitState.habits().find(h => h.id === id);

      if (!existingHabit) {
        this.router.navigate([VIEWS.LIST_HABITS]);
        return;
      }

      const existingHour = normalizeHour(existingHabit.hour);
      this.habitId.set(id);
      this.form.set({
        name: existingHabit.name ?? '',
        description: existingHabit.description ?? '',
        days: ALL_DAY_VALUES.filter(d => existingHabit.days?.includes(d)),
        hour: existingHour,
      });
      this.hourAllowed.set(Boolean(existingHour));

      if (mode === FORM_MODES.view) {
        this.habitState.loadHabitStreak(id);
      }
    } else {
      this.habitId.set(0);
      this.form.set({ ...INITIAL_FORM });
      this.hourAllowed.set(false);
    }
  }
}