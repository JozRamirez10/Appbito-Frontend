import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent, IonRouterLink } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowBackOutline, calendarOutline, checkmarkCircle, checkmarkOutline, eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personAddOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { AuthForm } from 'src/app/classes/form/auth.form';
import { FieldErrors, FormField } from 'src/app/classes/form/base.form';
import { FORM_USER_MESSAGES, FORM_VALIDATION, GENERAL, PATHS } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { CreateUserRequest } from 'src/app/models/dtos/user.model';
import { UserService } from 'src/app/services/user.service';
import { validateBirthDate, validateConfirmPassword, validateEmail, validateNewPassword, validateRequired } from 'src/app/utils/form.validators';
import { todayToString } from 'src/app/utils/helpers';

interface UserFormValues extends CreateUserRequest {
  confirmPassword: string;
}

const INITIAL_FORM: Readonly<UserFormValues> = {
  name: GENERAL.EMPTY_STRING,
  lastname: GENERAL.EMPTY_STRING,
  birthDate: GENERAL.EMPTY_STRING,
  email: GENERAL.EMPTY_STRING,
  password: GENERAL.EMPTY_STRING,
  confirmPassword: GENERAL.EMPTY_STRING,
};

@Component({
  selector: 'app-form-user',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonContent,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonRouterLink,
    RouterLink,
  ],
  templateUrl: './form.user.component.html',
  styleUrls: ['./form.user.component.scss'],
})
export class FormUserComponent extends AuthForm<UserFormValues> {

  private readonly userService = inject(UserService);
  private readonly router = inject(Router);

  readonly loginPath = PATHS.LOGIN;
  readonly maxBirthDate = todayToString();
  readonly minPasswordLength = FORM_VALIDATION.MIN_PASSWORD_LENGTH;

  readonly showPassword = signal<boolean>(false);
  readonly showConfirmPassword = signal<boolean>(false);

  protected readonly validationErrors = computed<FieldErrors<UserFormValues>>(() => {
    const { name, lastname, birthDate, email, password, confirmPassword } = this.form();

    return {
      name: validateRequired(name, FORM_USER_MESSAGES.NAME_REQUIRED),
      lastname: validateRequired(lastname, FORM_USER_MESSAGES.LASTNAME_REQUIRED),
      birthDate: validateBirthDate(birthDate, this.maxBirthDate),
      email: validateEmail(email),
      password: validateNewPassword(password),
      confirmPassword: validateConfirmPassword(password, confirmPassword),
    };
  });

  readonly isPasswordValidLength = computed<boolean>(
    () => this.form().password.length >= FORM_VALIDATION.MIN_PASSWORD_LENGTH
  );

  readonly isPasswordConfirmed = computed<boolean>(() => {
    const { password, confirmPassword } = this.form();
    return this.isPasswordValidLength() && confirmPassword === password;
  });

  constructor() {
    super(INITIAL_FORM);
    addIcons({ alertCircleOutline, arrowBackOutline, calendarOutline, checkmarkCircle, 
      checkmarkOutline, eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personAddOutline
    });
  }

  togglePasswordVisibility(): void {
    this.showPassword.update(visible => !visible);
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword.update(visible => !visible);
  }

  onSubmit(event?: Event): void {
    if (!this.prepareSubmit(event)) return;

    const { name, lastname, birthDate, email, password } = this.form();
    const payload: CreateUserRequest = {
      name: name.trim(),
      lastname: lastname.trim(),
      birthDate,
      email: email.trim(),
      password,
    };

    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.CREATING_USER);

    this.userService.createUser(payload).pipe(
      finalize(() => this.modalService.dismissLoading())
    ).subscribe({
      next: async () => {
        await this.modalService.showModal(ModalActions.USER_CREATED);
        this.router.navigateByUrl(this.loginPath, { replaceUrl: true });
      },
      error: (err: HttpErrorResponse) => {
        this.isSubmitting.set(false);
        this.handleFormError(err);
      },
    });
  }

  protected override resetForm(values?: Readonly<UserFormValues>): void {
    super.resetForm(values);
    this.showPassword.set(false);
    this.showConfirmPassword.set(false);
  }

  protected override resolveFieldError(
    field: FormField<UserFormValues>,
    validationError: string | null,
    backendError?: string
  ): string | null {
    if (field === this.fields.confirmPassword) {
      const { password, confirmPassword } = this.form();
      return this.resolveConfirmError(validationError, password, confirmPassword, field);
    }

    return super.resolveFieldError(field, validationError, backendError);
  }
}