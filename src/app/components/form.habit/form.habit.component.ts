import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRouterLink } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowBackOutline, calendarOutline, checkmarkOutline, chevronDownOutline, createOutline, flame, repeatOutline, sparklesOutline, timeOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm } from 'src/app/classes/form/base.form';
import { APP, GENERAL, HABIT_FREQUENCIES, VIEWS } from 'src/app/constants/constants';
import { DaysOfWeek } from 'src/app/enums/days.enum';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { Habit } from 'src/app/models/dtos/habit.model';
import { HabitView } from 'src/app/models/views/habit.view';
import { ModalService } from 'src/app/services/modal.service';
import { HabitState } from 'src/app/states/habit.state';
import { getHabitColor } from 'src/app/utils/habit.colors';
import { dateToDatetimeStr } from 'src/app/utils/helpers';
import { CalendarProgressComponent } from '../calendar.progress/calendar.progress.component';

type FormMode = 'create' | 'edit' | 'view';
type DayPreset = 'all' | 'weekdays' | 'weekends';

interface DayOption {
  readonly value: DaysOfWeek;
  readonly short: string;
  readonly label: string;
}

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

const PRESET_DAYS: Record<DayPreset, readonly DaysOfWeek[]> = {
  all: ALL_DAY_VALUES,
  weekdays: [
    DaysOfWeek.MONDAY,
    DaysOfWeek.TUESDAY,
    DaysOfWeek.WEDNESDAY,
    DaysOfWeek.THURSDAY,
    DaysOfWeek.FRIDAY,
  ],
  weekends: [DaysOfWeek.SATURDAY, DaysOfWeek.SUNDAY],
};

const MODE_COPY: Record<FormMode, { readonly title: string; readonly subtitle: string }> = {
  create: { title: 'New Habit', subtitle: 'Build a consistent daily routine' },
  edit: { title: 'Edit Habit', subtitle: 'Update routine details and history' },
  view: { title: 'Habit Details', subtitle: 'Schedule and monthly progress' },
};

function normalizeHour(raw?: string | null): string {
  if (!raw) return '';
  if (raw.includes(GENERAL.SEPARATE_DATETIME)) {
    return dateToDatetimeStr(new Date(raw));
  }
  return raw.slice(0, 5);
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

  readonly dayOptions = DAY_OPTIONS;

  readonly habitId = signal<number>(0);
  readonly name = signal<string>('');
  readonly description = signal<string>('');
  readonly days = signal<readonly DaysOfWeek[]>([]);
  readonly hourAllowed = signal<boolean>(false);
  readonly hour = signal<string>('');
  readonly showEditProgress = signal<boolean>(false);

  private readonly viewMode = signal<FormMode>('create');
  private readonly nameTouched = signal<boolean>(false);
  private readonly errorHour = signal<boolean>(false);
  private readonly isSubmitting = signal<boolean>(false);

  readonly isViewMode = computed<boolean>(() => this.viewMode() === 'view');
  readonly isEditMode = computed<boolean>(() => this.viewMode() === 'edit');

  readonly currentHabit = computed<HabitView | null>(() => {
    const id = this.habitId();
    return id > 0 ? (this.habitState.habits().find(h => h.id === id) ?? null) : null;
  });

  readonly habitColor = computed<string>(() => {
    const id = this.habitId();
    return id > 0 ? getHabitColor(id) : 'var(--app-accent)';
  });

  readonly selectedDaysSet = computed<ReadonlySet<DaysOfWeek>>(() => {
    const activeDays = this.isViewMode() ? (this.currentHabit()?.days ?? []) : this.days();
    return new Set(activeDays);
  });

  readonly isAllDays = computed<boolean>(() => matchesDaySet(this.selectedDaysSet(), PRESET_DAYS.all));
  readonly isWeekdays = computed<boolean>(() => matchesDaySet(this.selectedDaysSet(), PRESET_DAYS.weekdays));
  readonly isWeekends = computed<boolean>(() => matchesDaySet(this.selectedDaysSet(), PRESET_DAYS.weekends));

  readonly frequencyLabel = computed<string | null>(() => {
    if (this.isAllDays()) return HABIT_FREQUENCIES.ALL_WEEK;
    if (this.isWeekdays()) return HABIT_FREQUENCIES.WEEKDAYS;
    if (this.isWeekends()) return HABIT_FREQUENCIES.WEEKEND;
    return null;
  });

  readonly pageTitle = computed<string>(() => MODE_COPY[this.viewMode()].title);
  readonly pageSubtitle = computed<string>(() => MODE_COPY[this.viewMode()].subtitle);

  readonly backRoute = computed<string[]>(() =>
    this.isEditMode() ? ['/listHabits'] : ['/dailyHabits']
  );

  readonly nameError = computed<string | null>(() => {
    const backendError = this.errors()['name'];
    if (backendError) return backendError;
    if (this.nameTouched() && !this.name().trim()) return 'The name is required';
    return null;
  });

  readonly hourError = computed<string | null>(() => {
    if (this.errorHour()) return 'Please select an hour';
    return this.errors()['hour'] ?? null;
  });

  readonly canSubmit = computed<boolean>(() =>
    Boolean(this.name().trim()) &&
    this.days().length > 0 &&
    !this.isSubmitting()
  );

  constructor() {
    super();
    addIcons({ arrowBackOutline, calendarOutline, checkmarkOutline, chevronDownOutline, 
      createOutline, flame, repeatOutline, sparklesOutline, timeOutline
    });

    this.route.paramMap
      .pipe(takeUntilDestroyed())
      .subscribe(params => this.initializeFromParams(params));
  }

  onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  onNameBlur(): void {
    this.nameTouched.set(true);
  }

  onDescriptionInput(event: Event): void {
    this.description.set((event.target as HTMLTextAreaElement).value);
  }

  toggleHourAllowed(): void {
    const next = !this.hourAllowed();
    this.hourAllowed.set(next);
    this.errorHour.set(false);

    if (!next) {
      this.hour.set('');
    } else if (!this.hour()) {
      this.hour.set(dateToDatetimeStr(new Date()));
    }
  }

  onHourInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.hour.set(value);
    if (value) this.errorHour.set(false);
  }

  toggleDay(day: DaysOfWeek): void {
    this.days.update(current => {
      const nextSet = new Set(current);
      if (nextSet.has(day)) {
        nextSet.delete(day);
      } else {
        nextSet.add(day);
      }
      return ALL_DAY_VALUES.filter(d => nextSet.has(d));
    });
  }

  applyDayPreset(preset: DayPreset): void {
    const target = PRESET_DAYS[preset];
    this.days.set(matchesDaySet(this.selectedDaysSet(), target) ? [] : [...target]);
  }

  toggleEditProgress(): void {
    this.showEditProgress.update(open => !open);
  }

  onSubmit(event?: Event): void {
    event?.preventDefault();
    this.nameTouched.set(true);
    this.errorHour.set(false);
    this.clearErrors();

    const trimmedName = this.name().trim();
    if (!trimmedName || this.days().length === 0 || this.isSubmitting()) return;

    const normalizedHour = this.hourAllowed() ? normalizeHour(this.hour()) : undefined;
    if (this.hourAllowed() && !normalizedHour) {
      this.errorHour.set(true);
      return;
    }

    const id = this.habitId();
    const payload: Partial<Habit> = {
      ...(id > 0 ? { id } : {}),
      name: trimmedName,
      description: this.description().trim(),
      days: [...this.days()],
      hour: normalizedHour,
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

  private initializeFromParams(params: ParamMap): void {
    const id = Number(params.get(APP.ID)) || GENERAL.ZERO;
    const rawView = params.get(APP.VIEW) || GENERAL.EMPTY_STRING;
    const mode: FormMode =
      rawView === 'view' ? 'view' : rawView === 'edit' || id > 0 ? 'edit' : 'create';

    this.viewMode.set(mode);
    this.clearErrors();
    this.nameTouched.set(false);
    this.errorHour.set(false);
    this.showEditProgress.set(false);

    if (id > 0) {
      const existingHabit = this.habitState.habits().find(h => h.id === id);

      if (!existingHabit) {
        this.router.navigate([VIEWS.LIST_HABITS]);
        return;
      }

      const existingHour = normalizeHour(existingHabit.hour);
      this.habitId.set(id);
      this.name.set(existingHabit.name ?? '');
      this.description.set(existingHabit.description ?? '');
      this.days.set(ALL_DAY_VALUES.filter(d => existingHabit.days?.includes(d)));
      this.hour.set(existingHour);
      this.hourAllowed.set(Boolean(existingHour));

      if (mode === 'view') {
        this.habitState.loadHabitStreak(id);
      }
    } else {
      this.habitId.set(0);
      this.name.set('');
      this.description.set('');
      this.days.set([]);
      this.hour.set('');
      this.hourAllowed.set(false);
    }
  }
}