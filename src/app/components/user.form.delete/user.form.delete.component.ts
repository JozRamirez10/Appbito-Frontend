import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkCircle, eyeOffOutline, eyeOutline, keyOutline, lockClosedOutline, trashOutline, warningOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm, createPasswordVisibility, FieldErrors, FormField } from 'src/app/classes/form/base.form';
import { FORM_USER_MESSAGES, GENERAL } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { DeleteUserRequest } from 'src/app/models/dtos/user.model';
import { AuthService } from 'src/app/services/auth.service';
import { UserState } from 'src/app/states/user.state';
import { validateConfirmPassword, validateRequired } from 'src/app/utils/form.validators';

interface DeleteFormValues extends DeleteUserRequest {
  confirmPassword: string;
}

const INITIAL_FORM: Readonly<DeleteFormValues> = {
  password: GENERAL.EMPTY_STRING,
  confirmPassword: GENERAL.EMPTY_STRING,
};

@Component({
  selector: 'app-user-form-delete',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  templateUrl: './user.form.delete.component.html',
  styleUrls: ['./user.form.delete.component.scss'],
})
export class UserFormDeleteComponent extends BaseForm<DeleteFormValues> {

  private readonly userState = inject(UserState);
  private readonly authService = inject(AuthService);

  private readonly visibility = createPasswordVisibility(this.fieldKeys);
  readonly visibleFields = this.visibility.state;
  readonly toggleVisibility = this.visibility.toggle;

  private isConfirming = false;

  protected readonly validationErrors = computed<FieldErrors<DeleteFormValues>>(() => {
    const { password, confirmPassword } = this.form();

    return {
      password: validateRequired(password, FORM_USER_MESSAGES.PASSWORD_REQUIRED, false),
      confirmPassword: validateConfirmPassword(password, confirmPassword),
    };
  });

  readonly isPasswordConfirmed = computed<boolean>(() => {
    const { password, confirmPassword } = this.form();
    return Boolean(password) && confirmPassword === password;
  });

  constructor() {
    super(INITIAL_FORM);
    addIcons({ alertCircleOutline, checkmarkCircle, eyeOffOutline, eyeOutline, keyOutline, 
      lockClosedOutline, trashOutline, warningOutline
    });
  }

  async onSubmit(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.isConfirming || !this.prepareSubmit()) return;

    this.isConfirming = true;
    try {
      const isConfirmed = await this.modalService.confirmDelete();
      if (isConfirmed) {
        this.executeDelete(this.form().password);
      }
    } finally {
      this.isConfirming = false;
    }
  }

  protected override resolveFieldError(
    field: FormField<DeleteFormValues>,
    validationError: string | null,
    backendError?: string
  ): string | null {
    if (field === this.fields.confirmPassword) {
      const { password, confirmPassword } = this.form();
      return this.resolveConfirmError(validationError, password, confirmPassword, field);
    }

    return super.resolveFieldError(field, validationError, backendError);
  }

  private executeDelete(password: string): void {
    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.userState.deleteAccount({ password }).pipe(
      finalize(() => this.modalService.dismissLoading())
    ).subscribe({
      next: async () => {
        await this.modalService.showModal(ModalActions.USER_REMOVED);
        this.authService.logout();
      },
      error: (err: HttpErrorResponse) => {
        this.isSubmitting.set(false);
        this.handleFormError(err);
      },
    });
  }
}