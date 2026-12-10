import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkCircle, eyeOffOutline, eyeOutline, keyOutline, lockClosedOutline, trashOutline, warningOutline } from 'ionicons/icons';
import { finalize } from 'rxjs';
import { BaseForm } from 'src/app/classes/form/base.form';
import { FORM_USER_MESSAGES } from 'src/app/constants/constants';
import { ModalActions } from 'src/app/enums/modal.actions.enum';
import { DeleteUserRequest } from 'src/app/models/dtos/user.model';
import { AuthService } from 'src/app/services/auth.service';
import { ModalService } from 'src/app/services/modal.service';
import { UserState } from 'src/app/states/user.state';

interface DeleteFormValues extends DeleteUserRequest {
  confirmPassword: string;
}

type DeleteFormField = keyof DeleteFormValues;
type DeleteFieldMap = { readonly [K in DeleteFormField]: K };

const INITIAL_FORM: Readonly<DeleteFormValues> = {
  password: '',
  confirmPassword: '',
};

const INITIAL_VISIBILITY: Readonly<Record<DeleteFormField, boolean>> = {
  password: false,
  confirmPassword: false,
};

const FORM_FIELDS = Object.keys(INITIAL_FORM) as readonly DeleteFormField[];

const DELETE_FIELDS = Object.fromEntries(
  FORM_FIELDS.map(field => [field, field])
) as DeleteFieldMap;

@Component({
  selector: 'app-user-form-delete',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  templateUrl: './user.form.delete.component.html',
  styleUrls: ['./user.form.delete.component.scss'],
})
export class UserFormDeleteComponent extends BaseForm {

  private readonly userState = inject(UserState);
  private readonly authService = inject(AuthService);
  private readonly modalService = inject(ModalService);

  readonly fields = DELETE_FIELDS;

  readonly form = signal<DeleteFormValues>({ ...INITIAL_FORM });
  readonly visibleFields = signal<Record<DeleteFormField, boolean>>({ ...INITIAL_VISIBILITY });
  readonly isSubmitting = signal<boolean>(false);

  private readonly touched = signal<ReadonlySet<DeleteFormField>>(new Set());
  private readonly submitted = signal<boolean>(false);
  private isConfirming = false;

  private readonly validationErrors = computed<Record<DeleteFormField, string | null>>(() => {
    const { password, confirmPassword } = this.form();

    return {
      password: password ? null : FORM_USER_MESSAGES.PASSWORD_REQUIRED,
      confirmPassword: !confirmPassword
        ? FORM_USER_MESSAGES.CONFIRM_PASSWORD_REQUIRED
        : confirmPassword !== password
          ? FORM_USER_MESSAGES.PASSWORDS_MISMATCH
          : null,
    };
  });

  readonly fieldErrors = computed<Record<DeleteFormField, string | null>>(() => {
    const backend = this.errors();
    const validation = this.validationErrors();
    const { password, confirmPassword } = this.form();
    const result = {} as Record<DeleteFormField, string | null>;

    for (const field of FORM_FIELDS) {
      if (field === DELETE_FIELDS.confirmPassword) {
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

  readonly isPasswordConfirmed = computed<boolean>(() => {
    const { password, confirmPassword } = this.form();
    return Boolean(password) && confirmPassword === password;
  });

  private readonly isFormValid = computed<boolean>(() =>
    FORM_FIELDS.every(field => this.validationErrors()[field] === null)
  );

  readonly canSubmit = computed<boolean>(() =>
    this.isFormValid() && !this.isSubmitting()
  );

  constructor() {
    super();
    addIcons({ alertCircleOutline, checkmarkCircle, eyeOffOutline, eyeOutline, keyOutline, 
      lockClosedOutline, trashOutline, warningOutline
    });
  }

  onInput(field: DeleteFormField, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update(current => ({ ...current, [field]: value }));
    this.clearFieldError(field);
  }

  markTouched(field: DeleteFormField): void {
    this.touched.update(current => {
      if (current.has(field)) return current;
      const next = new Set(current);
      next.add(field);
      return next;
    });
  }

  toggleVisibility(field: DeleteFormField): void {
    this.visibleFields.update(current => ({
      ...current,
      [field]: !current[field],
    }));
  }

  async onSubmit(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.isSubmitting() || this.isConfirming) return;

    this.submitted.set(true);
    this.clearErrors();

    if (!this.isFormValid()) return;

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

  private executeDelete(password: string): void {
    this.isSubmitting.set(true);
    this.modalService.showModal(ModalActions.LOADING);

    this.userState.deleteAccount({ password }).pipe(
      finalize(() => this.modalService.dismissLoading())
    ).subscribe({
      next: async () => {
        await this.modalService.showModal(ModalActions.USER_REMOVED);
        this.userState.clearUser();
        this.authService.logout();
      },
      error: (err: HttpErrorResponse) => {
        this.isSubmitting.set(false);
        this.handleFormError(err);
      },
    });
  }


  private shouldShowError(field: DeleteFormField): boolean {
    return this.submitted() || this.touched().has(field);
  }
}