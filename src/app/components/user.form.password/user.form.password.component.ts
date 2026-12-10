import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkCircle, checkmarkOutline, eyeOffOutline, eyeOutline, informationCircleOutline, keyOutline, lockClosedOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm } from 'src/app/classes/form/base.form';
import { FORM_USER_MESSAGES, FORM_VALIDATION } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { UpdatePasswordRequest } from 'src/app/models/dtos/user.model';
import { AuthService } from 'src/app/services/auth.service';
import { ModalService } from 'src/app/services/modal.service';
import { UserState } from 'src/app/states/user.state';

interface PasswordFormValues extends UpdatePasswordRequest {
  confirmPassword: string;
}

type PasswordFormField = keyof PasswordFormValues;
type PasswordFieldMap = { readonly [K in PasswordFormField]: K };

const INITIAL_FORM: Readonly<PasswordFormValues> = {
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
};

const INITIAL_VISIBILITY: Readonly<Record<PasswordFormField, boolean>> = {
  oldPassword: false,
  newPassword: false,
  confirmPassword: false,
};

const FORM_FIELDS = Object.keys(INITIAL_FORM) as readonly PasswordFormField[];

const PASSWORD_FIELDS = Object.fromEntries(
  FORM_FIELDS.map(field => [field, field])
) as PasswordFieldMap;

@Component({
  selector: 'app-user-form-password',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  templateUrl: './user.form.password.component.html',
  styleUrls: ['./user.form.password.component.scss'],
})
export class UserFormPasswordComponent extends BaseForm {

  private readonly userState = inject(UserState);
  private readonly authService = inject(AuthService);
  private readonly modalService = inject(ModalService);

  readonly fields = PASSWORD_FIELDS;
  readonly minPasswordLength = FORM_VALIDATION.MIN_PASSWORD_LENGTH;

  readonly form = signal<PasswordFormValues>({ ...INITIAL_FORM });
  readonly visibleFields = signal<Record<PasswordFormField, boolean>>({ ...INITIAL_VISIBILITY });
  readonly isSubmitting = signal<boolean>(false);

  private readonly touched = signal<ReadonlySet<PasswordFormField>>(new Set());
  private readonly submitted = signal<boolean>(false);

  private readonly validationErrors = computed<Record<PasswordFormField, string | null>>(() => {
    const { oldPassword, newPassword, confirmPassword } = this.form();

    return {
      oldPassword: oldPassword ? null : FORM_USER_MESSAGES.PASSWORD_REQUIRED,
      newPassword: !newPassword
        ? FORM_USER_MESSAGES.PASSWORD_REQUIRED
        : newPassword.length < FORM_VALIDATION.MIN_PASSWORD_LENGTH
          ? FORM_USER_MESSAGES.PASSWORD_MIN_LENGTH
          : oldPassword && newPassword === oldPassword
            ? FORM_USER_MESSAGES.PASSWORD_SAME_AS_CURRENT
            : null,
      confirmPassword: !confirmPassword
        ? FORM_USER_MESSAGES.CONFIRM_PASSWORD_REQUIRED
        : confirmPassword !== newPassword
          ? FORM_USER_MESSAGES.PASSWORDS_MISMATCH
          : null,
    };
  });

  readonly fieldErrors = computed<Record<PasswordFormField, string | null>>(() => {
    const backend = this.errors();
    const validation = this.validationErrors();
    const { newPassword, confirmPassword } = this.form();
    const result = {} as Record<PasswordFormField, string | null>;

    for (const field of FORM_FIELDS) {
      if (field === PASSWORD_FIELDS.confirmPassword) {
        const error = validation[field];
        const show = this.shouldShowError(field);
        result[field] = !error
          ? null
          : !confirmPassword
            ? (show ? error : null)
            : (show || !newPassword.startsWith(confirmPassword) ? error : null);
      } else {
        result[field] = backend[field] || (this.shouldShowError(field) ? validation[field] : null);
      }
    }

    return result;
  });

  readonly isNewPasswordValid = computed<boolean>(
    () => this.validationErrors().newPassword === null
  );

  readonly isPasswordConfirmed = computed<boolean>(() => {
    const { newPassword, confirmPassword } = this.form();
    return this.isNewPasswordValid() && confirmPassword === newPassword;
  });

  private readonly isFormValid = computed<boolean>(() =>
    FORM_FIELDS.every(field => this.validationErrors()[field] === null)
  );

  readonly canSubmit = computed<boolean>(() =>
    this.isFormValid() && !this.isSubmitting()
  );

  constructor() {
    super();
    addIcons({ alertCircleOutline, checkmarkCircle, checkmarkOutline, eyeOffOutline, eyeOutline, 
      informationCircleOutline, keyOutline, lockClosedOutline
    });
  }

  onInput(field: PasswordFormField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update(current => ({ ...current, [field]: value }));
    this.clearFieldError(field);
  }

  markTouched(field: PasswordFormField): void {
    this.touched.update(current => {
      if (current.has(field)) return current;
      const next = new Set(current);
      next.add(field);
      return next;
    });
  }

  toggleVisibility(field: PasswordFormField): void {
    this.visibleFields.update(current => ({
      ...current,
      [field]: !current[field],
    }));
  }

  onSubmit(event?: Event): void {
    event?.preventDefault();
    if (this.isSubmitting()) return;

    this.submitted.set(true);
    this.clearErrors();

    if (!this.isFormValid()) return;

    const { oldPassword, newPassword } = this.form();
    const payload: UpdatePasswordRequest = {
      oldPassword,
      newPassword,
    };

    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.userState.updatePassword(payload).pipe(
      finalize(() => this.modalService.dismissLoading())
    ).subscribe({
      next: async () => {
        await this.modalService.showModal(ModalActions.EDIT_PASSWORD);
        this.userState.clearUser();
        this.authService.logout();
      },
      error: (err: HttpErrorResponse) => {
        this.isSubmitting.set(false);
        this.handleFormError(err);
      },
    });
  }

  private shouldShowError(field: PasswordFormField): boolean {
    return this.submitted() || this.touched().has(field);
  }
}