import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkCircle, checkmarkOutline, eyeOffOutline, eyeOutline, informationCircleOutline, keyOutline, lockClosedOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm, createPasswordVisibility, FieldErrors, FormField } from 'src/app/classes/form/base.form';
import { FORM_USER_MESSAGES, FORM_VALIDATION, GENERAL } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { UpdatePasswordRequest } from 'src/app/models/dtos/user.model';
import { AuthService } from 'src/app/services/auth.service';
import { UserState } from 'src/app/states/user.state';
import { validateConfirmPassword, validateNewPassword, validateRequired } from 'src/app/utils/form.validators';

interface PasswordFormValues extends UpdatePasswordRequest {
  confirmPassword: string;
}

const INITIAL_FORM: Readonly<PasswordFormValues> = {
  oldPassword: GENERAL.EMPTY_STRING,
  newPassword: GENERAL.EMPTY_STRING,
  confirmPassword: GENERAL.EMPTY_STRING,
};

@Component({
  selector: 'app-user-form-password',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  templateUrl: './user.form.password.component.html',
  styleUrls: ['./user.form.password.component.scss'],
})
export class UserFormPasswordComponent extends BaseForm<PasswordFormValues> {

  private readonly userState = inject(UserState);
  private readonly authService = inject(AuthService);

  readonly minPasswordLength = FORM_VALIDATION.MIN_PASSWORD_LENGTH;

  private readonly visibility = createPasswordVisibility(this.fieldKeys);
  readonly visibleFields = this.visibility.state;
  readonly toggleVisibility = this.visibility.toggle;

  protected readonly validationErrors = computed<FieldErrors<PasswordFormValues>>(() => {
    const { oldPassword, newPassword, confirmPassword } = this.form();

    return {
      oldPassword: validateRequired(oldPassword, FORM_USER_MESSAGES.PASSWORD_REQUIRED, false),
      newPassword: validateNewPassword(newPassword, oldPassword),
      confirmPassword: validateConfirmPassword(newPassword, confirmPassword),
    };
  });

  readonly isNewPasswordValid = computed<boolean>(
    () => this.validationErrors().newPassword === null
  );

  readonly isPasswordConfirmed = computed<boolean>(() => {
    const { newPassword, confirmPassword } = this.form();
    return this.isNewPasswordValid() && confirmPassword === newPassword;
  });

  constructor() {
    super(INITIAL_FORM);
    addIcons({ alertCircleOutline, checkmarkCircle, checkmarkOutline, eyeOffOutline, eyeOutline, 
      informationCircleOutline, keyOutline, lockClosedOutline
    });
  }

  onSubmit(event?: Event): void {
    if (!this.prepareSubmit(event)) return;

    const { oldPassword, newPassword } = this.form();
    const payload: UpdatePasswordRequest = { oldPassword, newPassword };

    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.userState.updatePassword(payload).pipe(
      finalize(() => this.modalService.dismissLoading())
    ).subscribe({
      next: async () => {
        await this.modalService.showModal(ModalActions.EDIT_PASSWORD);
        this.authService.logout();
      },
      error: (err: HttpErrorResponse) => {
        this.isSubmitting.set(false);
        this.handleFormError(err);
      },
    });
  }

  protected override resolveFieldError(
    field: FormField<PasswordFormValues>,
    validationError: string | null,
    backendError?: string
  ): string | null {
    if (field === this.fields.confirmPassword) {
      const { newPassword, confirmPassword } = this.form();
      return this.resolveConfirmError(validationError, newPassword, confirmPassword, field);
    }

    return super.resolveFieldError(field, validationError, backendError);
  }
}