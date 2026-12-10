import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRouterLink, IonSpinner } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowBackOutline, checkmarkCircleOutline, closeCircleOutline, logInOutline } from 'ionicons/icons';
import { catchError, distinctUntilChanged, from, map, of, switchMap } from 'rxjs';
import { AUTH, PATHS, SPINNERS } from 'src/app/constants/constants';
import { VerifyStatus } from 'src/app/enums/verify.status.enum';
import { AuthService } from 'src/app/services/auth.service';

interface VerifyStatusContent {
  readonly title: string;
  readonly description: string;
  readonly icon?: string;
}

const STATUS_CONTENT: Record<VerifyStatus, VerifyStatusContent> = {
  [VerifyStatus.LOADING]: {
    title: 'Verifying your account',
    description: 'Please wait a moment while we confirm your verification link.',
  },
  [VerifyStatus.SUCCESS]: {
    title: 'Account verified',
    description: 'Your email has been confirmed. Sign in to start tracking your habits.',
    icon: 'checkmark-circle-outline',
  },
  [VerifyStatus.ERROR]: {
    title: 'Verification link expired',
    description: 'This link is invalid or has already expired. Return to sign in or request a new account.',
    icon: 'close-circle-outline',
  },
};

@Component({
  selector: 'app-verify',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonContent, IonIcon, IonRouterLink, IonSpinner, RouterLink],
  templateUrl: './verify.component.html',
  styleUrls: ['./verify.component.scss'],
})
export class VerifyComponent {

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  readonly verifyStatus = VerifyStatus;
  readonly loginPath = PATHS.LOGIN;
  readonly spinnerName = SPINNERS.CRESCENT;

  readonly status = signal<VerifyStatus>(VerifyStatus.LOADING);

  readonly statusContent = computed<VerifyStatusContent>(
    () => STATUS_CONTENT[this.status()]
  );

  constructor() {
    addIcons({ arrowBackOutline, checkmarkCircleOutline, closeCircleOutline, logInOutline });

    this.route.queryParamMap.pipe(
      map(params => params.get(AUTH.TOKEN)?.trim() || null),
      distinctUntilChanged(),
      switchMap(token => {
        if (!token) return of(false);

        this.status.set(VerifyStatus.LOADING);
        return from(this.authService.verifyAccount(token)).pipe(
          catchError(() => of(false))
        );
      }),
      takeUntilDestroyed()
    ).subscribe(isVerified => {
      this.status.set(isVerified ? VerifyStatus.SUCCESS : VerifyStatus.ERROR);
    });
  }

  toLogin(): void {
    this.router.navigateByUrl(this.loginPath, { replaceUrl: true });
  }
}