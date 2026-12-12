import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent, IonRouterLink } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowForwardOutline, eyeOffOutline, eyeOutline, lockClosedOutline, logInOutline, mailOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { AuthForm } from 'src/app/classes/form/auth.form';
import { FieldErrors } from 'src/app/classes/form/base.form';
import { FORM_LOGIN_MESSAGES, FORM_USER_MESSAGES, GENERAL, PATHS } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { LoginRequest } from 'src/app/models/dtos/auth.model';
import { AuthService } from 'src/app/services/auth.service';
import { HabitState } from 'src/app/states/habit.state';
import { UserState } from 'src/app/states/user.state';
import { validateEmail, validateRequired } from 'src/app/utils/form.validators';

const INITIAL_FORM: Readonly<LoginRequest> = {
  email: GENERAL.EMPTY_STRING,
  password: GENERAL.EMPTY_STRING,
};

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
export class LoginComponent extends AuthForm<LoginRequest> {

  private readonly authService = inject(AuthService);
  private readonly userState = inject(UserState);
  private readonly habitState = inject(HabitState);
  private readonly router = inject(Router);


  readonly signInPath = PATHS.SIGN_IN;
  readonly showPassword = signal<boolean>(false);

  protected readonly validationErrors = computed<FieldErrors<LoginRequest>>(() => {
    const { email, password } = this.form();

    return {
      email: validateEmail(email),
      password: validateRequired(password, FORM_USER_MESSAGES.PASSWORD_REQUIRED, false),
    };
  });

  constructor() {
    super(INITIAL_FORM);
    addIcons({ alertCircleOutline, arrowForwardOutline, eyeOffOutline, eyeOutline, 
      lockClosedOutline, logInOutline, mailOutline
    });
  }

  togglePasswordVisibility(): void {
    this.showPassword.update(visible => !visible);
  }

  onSubmit(event?: Event): void {
    if (!this.prepareSubmit(event)) return;

    const { email, password } = this.form();
    const payload: LoginRequest = {
      email: email.trim(),
      password,
    };

    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.authService.loginUser(payload).pipe(
      finalize(() => this.modalService.dismissLoading())
    ).subscribe({
      next: () => {
        this.router.navigateByUrl(PATHS.DAILY_HABITS, { replaceUrl: true });
      },
      error: (err: HttpErrorResponse) => {
        this.isSubmitting.set(false);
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

  protected override enterOnView(): void {
    super.enterOnView();
    this.userState.clearUser();
    this.habitState.clearHabits();
    this.authService.removeSession();
  }

  protected override resetForm(values?: Readonly<LoginRequest>): void {
    super.resetForm(values);
    this.showPassword.set(false);
  }
}