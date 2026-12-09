import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent, IonRouterLink } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowBackOutline, calendarOutline, checkmarkCircle, checkmarkOutline, eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personAddOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { AuthForm } from 'src/app/classes/form/auth.form';
import { FORM_USER_MESSAGES, FORM_VALIDATION, PATHS } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { CreateUserRequest } from 'src/app/models/dtos/user.model';
import { UserService } from 'src/app/services/user.service';
import { todayToString } from 'src/app/utils/helpers';

interface UserFormValues extends CreateUserRequest {
  confirmPassword: string;
}

type UserFormField = keyof UserFormValues;
type UserFieldMap = { readonly [K in UserFormField]: K };

const INITIAL_FORM: Readonly<UserFormValues> = {
  name: '',
  lastname: '',
  birthDate: '',
  email: '',
  password: '',
  confirmPassword: '',
};

const FORM_FIELDS = Object.keys(INITIAL_FORM) as readonly UserFormField[];

const USER_FIELDS = Object.fromEntries(
  FORM_FIELDS.map(field => [field, field])
) as UserFieldMap;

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
export class FormUserComponent extends AuthForm {

  private readonly userService = inject(UserService);
  private readonly router = inject(Router);

  readonly fields = USER_FIELDS;
  readonly loginPath = PATHS.LOGIN;
  readonly maxBirthDate = todayToString();
  readonly minPasswordLength = FORM_VALIDATION.MIN_PASSWORD_LENGTH;

  readonly form = signal<UserFormValues>({ ...INITIAL_FORM });
  readonly showPassword = signal<boolean>(false);
  readonly showConfirmPassword = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);

  private readonly touched = signal<ReadonlySet<UserFormField>>(new Set());
  private readonly submitted = signal<boolean>(false);

  private readonly validationErrors = computed<Record<UserFormField, string | null>>(() => {
    const { name, lastname, birthDate, email, password, confirmPassword } = this.form();
    const trimmedEmail = email.trim();

    return {
      name: name.trim() ? null : FORM_USER_MESSAGES.NAME_REQUIRED,
      lastname: lastname.trim() ? null : FORM_USER_MESSAGES.LASTNAME_REQUIRED,
      birthDate: !birthDate
        ? FORM_USER_MESSAGES.BIRTHDATE_REQUIRED
        : birthDate > this.maxBirthDate
          ? FORM_USER_MESSAGES.BIRTHDATE_FUTURE
          : null,
      email: !trimmedEmail
        ? FORM_USER_MESSAGES.EMAIL_REQUIRED
        : !FORM_VALIDATION.EMAIL_REGEX.test(trimmedEmail)
          ? FORM_USER_MESSAGES.EMAIL_INVALID
          : null,
      password: !password
        ? FORM_USER_MESSAGES.PASSWORD_REQUIRED
        : password.length < FORM_VALIDATION.MIN_PASSWORD_LENGTH
          ? FORM_USER_MESSAGES.PASSWORD_MIN_LENGTH
          : null,
      confirmPassword: !confirmPassword
        ? FORM_USER_MESSAGES.CONFIRM_PASSWORD_REQUIRED
        : confirmPassword !== password
          ? FORM_USER_MESSAGES.PASSWORDS_MISMATCH
          : null,
    };
  });

  readonly fieldErrors = computed<Record<UserFormField, string | null>>(() => {
    const backend = this.errors();
    const validation = this.validationErrors();
    const { password, confirmPassword } = this.form();
    const result = {} as Record<UserFormField, string | null>;

    for (const field of FORM_FIELDS) {
      if (field === USER_FIELDS.confirmPassword) {
        const error = validation[field];
        const show = this.shouldShowError(field);
        result[field] = !error
          ? null
          : !confirmPassword
            ? (show ? error : null)
            : (show || !password.startsWith(confirmPassword) ? error : null);
      } else {
        result[field] = backend[field] || (this.shouldShowError(field) ? validation[field] : null);
      }
    }

    return result;
  });

  readonly isPasswordValidLength = computed<boolean>(
    () => this.form().password.length >= FORM_VALIDATION.MIN_PASSWORD_LENGTH
  );

  readonly isPasswordConfirmed = computed<boolean>(() => {
    const { password, confirmPassword } = this.form();
    return this.isPasswordValidLength() && confirmPassword === password;
  });

  private readonly isFormValid = computed<boolean>(() =>
    FORM_FIELDS.every(field => this.validationErrors()[field] === null)
  );

  readonly canSubmit = computed<boolean>(() =>
    this.isFormValid() && !this.isSubmitting()
  );

  constructor() {
    super();
    addIcons({ alertCircleOutline, arrowBackOutline, calendarOutline, checkmarkCircle, 
      checkmarkOutline, eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personAddOutline
    });
  }

  protected override resetForm(): void {
    super.resetForm();
    this.form.set({ ...INITIAL_FORM });
    this.showPassword.set(false);
    this.showConfirmPassword.set(false);
    this.touched.set(new Set());
    this.submitted.set(false);
  }

  onInput(field: UserFormField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update(current => ({ ...current, [field]: value }));
    this.clearFieldError(field);
  }

  markTouched(field: UserFormField): void {
    this.touched.update(current => {
      if (current.has(field)) return current;
      const next = new Set(current);
      next.add(field);
      return next;
    });
  }

  togglePasswordVisibility(): void {
    this.showPassword.update(visible => !visible);
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword.update(visible => !visible);
  }

  onSubmit(event?: Event): void {
    event?.preventDefault();
    if (this.isSubmitting()) return;

    this.submitted.set(true);
    this.clearErrors();

    if (!this.isFormValid()) return;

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
      finalize(() => {
        this.isSubmitting.set(false);
        this.modalService.dismissLoading();
      })
    ).subscribe({
      next: async () => {
        await this.modalService.showModal(ModalActions.USER_CREATED);
        this.router.navigateByUrl(PATHS.LOGIN, { replaceUrl: true });
      },
      error: (err: HttpErrorResponse) => {
        this.handleFormError(err);
      },
    });
  }

  private shouldShowError(field: UserFormField): boolean {
    return this.submitted() || this.touched().has(field);
  }
}