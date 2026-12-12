import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, model, untracked } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, calendarOutline, checkmarkOutline, createOutline, logOutOutline, personOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm, FieldErrors } from 'src/app/classes/form/base.form';
import { CALENDAR, FORM_USER_MESSAGES, GENERAL } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { UpdateUserRequest } from 'src/app/models/dtos/user.model';
import { AuthService } from 'src/app/services/auth.service';
import { UserState } from 'src/app/states/user.state';
import { validateBirthDate, validateRequired } from 'src/app/utils/form.validators';
import { decodeDateString, todayToString } from 'src/app/utils/helpers';

const DATE_STRING_LENGTH = 10;
const EMPTY_FIELD_FALLBACK = 'Not set';

const INITIAL_FORM: Readonly<UpdateUserRequest> = {
  name: GENERAL.EMPTY_STRING,
  lastname: GENERAL.EMPTY_STRING,
  birthDate: GENERAL.EMPTY_STRING,
};

function normalizeDate(raw?: string | null): string {
  if (!raw) return GENERAL.EMPTY_STRING;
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
export class UserFormDataComponent extends BaseForm<UpdateUserRequest> {

  private readonly userState = inject(UserState);
  private readonly authService = inject(AuthService);

  readonly isEditing = model<boolean>(false);
  readonly emptyFallback = EMPTY_FIELD_FALLBACK;
  readonly maxBirthDate = todayToString();

  readonly persistedForm = computed<UpdateUserRequest>(
    () => {
      const user = this.userState.user();
      return {
        name: user?.name ?? GENERAL.EMPTY_STRING,
        lastname: user?.lastname ?? GENERAL.EMPTY_STRING,
        birthDate: normalizeDate(user?.birthDate),
      };
    },
    { equal: areFormsEqual }
  );

  readonly formattedBirthDate = computed<string>(() =>
    formatBirthDate(this.persistedForm().birthDate)
  );

  protected readonly validationErrors = computed<FieldErrors<UpdateUserRequest>>(() => {
    const { name, lastname, birthDate } = this.form();

    return {
      name: validateRequired(name, FORM_USER_MESSAGES.NAME_REQUIRED),
      lastname: validateRequired(lastname, FORM_USER_MESSAGES.LASTNAME_REQUIRED),
      birthDate: validateBirthDate(birthDate, this.maxBirthDate),
    };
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

  constructor() {
    super(INITIAL_FORM);
    addIcons({ alertCircleOutline, calendarOutline, checkmarkOutline, createOutline, logOutOutline, 
      personOutline
    });

    effect(() => {
      const persisted = this.persistedForm();
      const editing = this.isEditing();
      untracked(() => {
        if (!editing) {
          this.resetForm(persisted);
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

  onSubmit(event?: Event): void {
    if (!this.prepareSubmit(event)) return;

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
    this.authService.logout();
  }

  protected override canSubmitForm(): boolean {
    return super.canSubmitForm() && this.hasChanges();
  }
}