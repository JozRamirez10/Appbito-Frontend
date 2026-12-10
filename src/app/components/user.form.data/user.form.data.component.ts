import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, model, signal, untracked } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, calendarOutline, checkmarkOutline, createOutline, logOutOutline, personOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm } from 'src/app/classes/form/base.form';
import { CALENDAR, FORM_USER_MESSAGES, GENERAL } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { UpdateUserRequest } from 'src/app/models/dtos/user.model';
import { AuthService } from 'src/app/services/auth.service';
import { ModalService } from 'src/app/services/modal.service';
import { UserState } from 'src/app/states/user.state';
import { decodeDateString, todayToString } from 'src/app/utils/helpers';

type DataFormField = keyof UpdateUserRequest;
type DataFieldMap = { readonly [K in DataFormField]: K };

const DATE_STRING_LENGTH = 10;
const EMPTY_FIELD_FALLBACK = 'Not set';

const INITIAL_FORM: Readonly<UpdateUserRequest> = {
  name: '',
  lastname: '',
  birthDate: '',
};

const FORM_FIELDS = Object.keys(INITIAL_FORM) as readonly DataFormField[];

const DATA_FIELDS = Object.fromEntries(
  FORM_FIELDS.map(field => [field, field])
) as DataFieldMap;

function normalizeDate(raw?: string | null): string {
  if (!raw) return '';
  if (raw.includes(GENERAL.SEPARATE_DATETIME)) {
    return raw.split(GENERAL.SEPARATE_DATETIME)[0];
  }
  return raw.slice(0, DATE_STRING_LENGTH);
}

function formatBirthDate(dateStr: string): string {
  if (!dateStr) return EMPTY_FIELD_FALLBACK;

  const { year, month, day } = decodeDateString(dateStr);
  const monthName = CALENDAR.MONTH_NAMES[month];

  if (!monthName || Number.isNaN(year) || Number.isNaN(day)) {
    return dateStr;
  }

  return `${monthName} ${day}, ${year}`;
}

function areFormsEqual(a: UpdateUserRequest, b: UpdateUserRequest): boolean {
  return (
    a.name === b.name &&
    a.lastname === b.lastname &&
    a.birthDate === b.birthDate
  );
}

@Component({
  selector: 'app-user-form-data',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  templateUrl: './user.form.data.component.html',
  styleUrls: ['./user.form.data.component.scss'],
})
export class UserFormDataComponent extends BaseForm {

  private readonly userState = inject(UserState);
  private readonly authService = inject(AuthService);
  private readonly modalService = inject(ModalService);

  readonly isEditing = model<boolean>(false);

  readonly emptyFallback = EMPTY_FIELD_FALLBACK;
  readonly fields = DATA_FIELDS;
  readonly maxBirthDate = todayToString();

  readonly form = signal<UpdateUserRequest>({ ...INITIAL_FORM });
  readonly isSubmitting = signal<boolean>(false);

  private readonly touched = signal<ReadonlySet<DataFormField>>(new Set());
  private readonly submitted = signal<boolean>(false);

  readonly persistedForm = computed<UpdateUserRequest>(
    () => {
      const user = this.userState.user();
      return {
        name: user?.name ?? '',
        lastname: user?.lastname ?? '',
        birthDate: normalizeDate(user?.birthDate),
      };
    },
    { equal: areFormsEqual }
  );

  readonly formattedBirthDate = computed<string>(() =>
    formatBirthDate(this.persistedForm().birthDate)
  );

  private readonly validationErrors = computed<Record<DataFormField, string | null>>(() => {
    const { name, lastname, birthDate } = this.form();

    return {
      name: name.trim() ? null : FORM_USER_MESSAGES.NAME_REQUIRED,
      lastname: lastname.trim() ? null : FORM_USER_MESSAGES.LASTNAME_REQUIRED,
      birthDate: !birthDate
        ? FORM_USER_MESSAGES.BIRTHDATE_REQUIRED
        : birthDate > this.maxBirthDate
          ? FORM_USER_MESSAGES.BIRTHDATE_FUTURE
          : null,
    };
  });

  readonly fieldErrors = computed<Record<DataFormField, string | null>>(() => {
    const backend = this.errors();
    const validation = this.validationErrors();
    const result = {} as Record<DataFormField, string | null>;

    for (const field of FORM_FIELDS) {
      result[field] = backend[field] || (this.shouldShowError(field) ? validation[field] : null);
    }

    return result;
  });

  readonly hasChanges = computed<boolean>(() => {
    const current = this.form();
    const persisted = this.persistedForm();

    return (
      current.name.trim() !== persisted.name.trim() ||
      current.lastname.trim() !== persisted.lastname.trim() ||
      current.birthDate !== persisted.birthDate
    );
  });

  private readonly isFormValid = computed<boolean>(() =>
    FORM_FIELDS.every(field => this.validationErrors()[field] === null)
  );

  readonly canSubmit = computed<boolean>(() =>
    this.isFormValid() && this.hasChanges() && !this.isSubmitting()
  );

  constructor() {
    super();
    addIcons({ alertCircleOutline, calendarOutline, checkmarkOutline, createOutline, logOutOutline, 
      personOutline
    });

    effect(() => {
      const persisted = this.persistedForm();
      const editing = this.isEditing();
      untracked(() => {
        if (!editing) {
          this.resetTo(persisted);
        }
      });
    });
  }

  startEditing(): void {
    this.isEditing.set(true);
  }

  cancelEditing(): void {
    if (this.isSubmitting()) return;
    this.isEditing.set(false);
  }

  onInput(field: DataFormField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update(current => ({ ...current, [field]: value }));
    this.clearFieldError(field);
  }

  markTouched(field: DataFormField): void {
    this.touched.update(current => {
      if (current.has(field)) return current;
      const next = new Set(current);
      next.add(field);
      return next;
    });
  }

  onSubmit(event?: Event): void {
    event?.preventDefault();
    if (this.isSubmitting()) return;

    this.submitted.set(true);
    this.clearErrors();

    if (!this.isFormValid() || !this.hasChanges()) return;

    const { name, lastname, birthDate } = this.form();
    const payload: UpdateUserRequest = {
      name: name.trim(),
      lastname: lastname.trim(),
      birthDate,
    };

    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.userState.updateProfileData(payload).pipe(
      finalize(() => {
        this.isSubmitting.set(false);
        this.modalService.dismissLoading();
      })
    ).subscribe({
      next: () => {
        this.isEditing.set(false);
        this.modalService.showModal(ModalActions.EDIT);
      },
      error: (err: HttpErrorResponse) => {
        this.handleFormError(err);
      },
    });
  }

  onLogout(): void {
    if (this.isSubmitting()) return;
    this.userState.clearUser();
    this.authService.logout();
  }

  private resetTo(values: Readonly<UpdateUserRequest>): void {
    this.form.set({ ...values });
    this.touched.set(new Set());
    this.submitted.set(false);
    this.clearErrors();
  }

  private shouldShowError(field: DataFormField): boolean {
    return this.submitted() || this.touched().has(field);
  }
}