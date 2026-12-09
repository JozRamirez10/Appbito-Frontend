import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent, IonRouterLink } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowForwardOutline, eyeOffOutline, eyeOutline, lockClosedOutline, logInOutline, mailOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { AuthForm } from 'src/app/classes/form/auth.form';
import { FORM_LOGIN_MESSAGES, FORM_USER_MESSAGES, FORM_VALIDATION, VIEWS } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { LoginRequest } from 'src/app/models/dtos/auth.model';
import { AuthService } from 'src/app/services/auth.service';

type LoginFormField = keyof LoginRequest;
type LoginFieldMap = { readonly [K in LoginFormField]: K };

const INITIAL_FORM: Readonly<LoginRequest> = {
  email: '',
  password: '',
};

const FORM_FIELDS = Object.keys(INITIAL_FORM) as readonly LoginFormField[];

const LOGIN_FIELDS = Object.fromEntries(
  FORM_FIELDS.map(field => [field, field])
) as LoginFieldMap;

@Component({
  selector: 'app-login',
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
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent extends AuthForm {

  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly fields = LOGIN_FIELDS;
  readonly signInPath = `/${VIEWS.SIGN_IN}`;

  readonly form = signal<LoginRequest>({ ...INITIAL_FORM });
  readonly showPassword = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);

  private readonly touched = signal<ReadonlySet<LoginFormField>>(new Set());
  private readonly submitted = signal<boolean>(false);

  private readonly validationErrors = computed<Record<LoginFormField, string | null>>(() => {
    const { email, password } = this.form();
    const trimmedEmail = email.trim();

    return {
      email: !trimmedEmail
        ? FORM_USER_MESSAGES.EMAIL_REQUIRED
        : !FORM_VALIDATION.EMAIL_REGEX.test(trimmedEmail)
          ? FORM_USER_MESSAGES.EMAIL_INVALID
          : null,
      password: password ? null : FORM_USER_MESSAGES.PASSWORD_REQUIRED,
    };
  });

  readonly fieldErrors = computed<Record<LoginFormField, string | null>>(() => {
    const backend = this.errors();
    const validation = this.validationErrors();
    const result = {} as Record<LoginFormField, string | null>;

    for (const field of FORM_FIELDS) {
      result[field] = backend[field] || (this.shouldShowError(field) ? validation[field] : null);
    }

    return result;
  });

  private readonly isFormValid = computed<boolean>(() =>
    FORM_FIELDS.every(field => this.validationErrors()[field] === null)
  );

  readonly canSubmit = computed<boolean>(() =>
    this.isFormValid() && !this.isSubmitting()
  );

  constructor() {
    super();
    addIcons({ alertCircleOutline, arrowForwardOutline, eyeOffOutline, eyeOutline, 
      lockClosedOutline, logInOutline, mailOutline 
    });
  }

  protected override enterOnView(): void {
    super.enterOnView();
    this.authService.removeSession();
  }

  protected override resetForm(): void {
    super.resetForm();
    this.form.set({ ...INITIAL_FORM });
    this.showPassword.set(false);
    this.touched.set(new Set());
    this.submitted.set(false);
  }

  onInput(field: LoginFormField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update(current => ({ ...current, [field]: value }));
    this.clearFieldError(field);
  }

  markTouched(field: LoginFormField): void {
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

  onSubmit(event?: Event): void {
    event?.preventDefault();
    if (this.isSubmitting()) return;

    this.submitted.set(true);
    this.clearErrors();

    if (!this.isFormValid()) return;

    const { email, password } = this.form();
    const payload: LoginRequest = {
      email: email.trim(),
      password,
    };

    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.authService.loginUser(payload).pipe(
      finalize(() => {
        this.isSubmitting.set(false);
        this.modalService.dismissLoading();
      })
    ).subscribe({
      next: () => {
        this.router.navigateByUrl(`/${VIEWS.DAILY_HABITS}`, { replaceUrl: true });
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === HttpStatusCode.BadRequest) {
          this.handleFormError(err);
        } else if (
          err.status === HttpStatusCode.Unauthorized ||
          err.status === HttpStatusCode.Forbidden
        ) {
          this.handleGeneralError(err, FORM_LOGIN_MESSAGES.INVALID_CREDENTIALS);
        }
      },
    });
  }

  private shouldShowError(field: LoginFormField): boolean {
    return this.submitted() || this.touched().has(field);
  }
}