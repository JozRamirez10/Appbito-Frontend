import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, Directive, inject, Signal, signal, WritableSignal } from '@angular/core';
import { ERRORS } from '../../constants/constants';
import { ModalService } from '../../services/modal.service';

export type FormField<TForm extends object> = keyof TForm & string;
export type FieldMap<TForm extends object> = { readonly [K in FormField<TForm>]: K };
export type FieldErrors<TForm extends object> = Record<FormField<TForm>, string | null>;
export type StringFormField<TForm extends object> = {
  [K in FormField<TForm>]: TForm[K] extends string ? K : never;
}[FormField<TForm>];

export interface PasswordVisibility<TField extends string> {
  readonly state: Signal<Record<TField, boolean>>;
  readonly toggle: (field: TField) => void;
  readonly reset: () => void;
}

export function createPasswordVisibility<TField extends string>(
  fields: readonly TField[]
): PasswordVisibility<TField> {
  const initial = Object.fromEntries(
    fields.map(field => [field, false])
  ) as Record<TField, boolean>;

  const visibility = signal<Record<TField, boolean>>({ ...initial });

  return {
    state: visibility.asReadonly(),
    toggle: (field: TField) => {
      visibility.update(current => ({ ...current, [field]: !current[field] }));
    },
    reset: () => visibility.set({ ...initial }),
  };
}

function isErrorMap(value: unknown): value is Record<string, string> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractErrorMessage(body: unknown): string | null {
  if (typeof body === 'string') return body.trim() || null;

  if (isErrorMap(body)) {
    const value: unknown = body[ERRORS.ERROR_KEY];
    return typeof value === 'string' ? value.trim() || null : null;
  }

  return null;
}

@Directive()
export abstract class BaseForm<TForm extends object> {

  protected readonly modalService = inject(ModalService);

  private readonly initialValues: Readonly<TForm>;

  protected readonly fieldKeys: readonly FormField<TForm>[];
  readonly fields: FieldMap<TForm>;
  readonly form: WritableSignal<TForm>;
  readonly isSubmitting = signal<boolean>(false);

  protected readonly touched = signal<ReadonlySet<FormField<TForm>>>(new Set());
  protected readonly submitted = signal<boolean>(false);

  readonly errors = signal<Record<string, string>>({});

  readonly generalError = computed<string | null>(
    () => this.errors()[ERRORS.ERROR_KEY]?.trim() || null
  );

  protected abstract readonly validationErrors: Signal<FieldErrors<TForm>>;

  readonly fieldErrors = computed<FieldErrors<TForm>>(() => {
    const backend = this.errors();
    const validation = this.validationErrors();
    const result = {} as FieldErrors<TForm>;

    for (const field of this.fieldKeys) {
      result[field] = this.resolveFieldError(field, validation[field], backend[field]);
    }

    return result;
  });

  protected readonly isFormValid = computed<boolean>(() =>
    this.fieldKeys.every(field => this.validationErrors()[field] === null) &&
    this.areExtraRulesValid()
  );

  readonly canSubmit = computed<boolean>(() =>
    this.canSubmitForm() && !this.isSubmitting()
  );

  constructor(initialForm: Readonly<TForm>) {
    this.initialValues = initialForm;
    this.fieldKeys = Object.keys(initialForm) as FormField<TForm>[];
    this.fields = Object.fromEntries(
      this.fieldKeys.map(field => [field, field])
    ) as FieldMap<TForm>;
    this.form = signal<TForm>({ ...initialForm });
  }

  onInput<K extends StringFormField<TForm>>(field: K, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.form.update(current => ({ ...current, [field]: value }));
    this.clearFieldError(field);
  }

  markTouched(field: FormField<TForm>): void {
    this.touched.update(current => {
      if (current.has(field)) return current;
      const next = new Set(current);
      next.add(field);
      return next;
    });
  }

  protected setFieldValue<K extends FormField<TForm>>(field: K, value: TForm[K]): void {
    this.form.update(current => ({ ...current, [field]: value }));
    this.clearFieldError(field);
  }

  protected prepareSubmit(event?: Event): boolean {
    event?.preventDefault();
    if (this.isSubmitting()) return false;

    this.submitted.set(true);
    this.clearErrors();

    return this.canSubmitForm();
  }

  protected areExtraRulesValid(): boolean {
    return true;
  }

  protected canSubmitForm(): boolean {
    return this.isFormValid();
  }

  protected shouldShowError(field: FormField<TForm>): boolean {
    return this.submitted() || this.touched().has(field);
  }

  protected resolveFieldError(
    field: FormField<TForm>,
    validationError: string | null,
    backendError?: string
  ): string | null {
    return backendError || (this.shouldShowError(field) ? validationError : null);
  }

  protected resolveConfirmError(
    error: string | null,
    target: string,
    confirm: string,
    field: FormField<TForm>
  ): string | null {
    if (!error) return null;
    const show = this.shouldShowError(field);
    if (!confirm) return show ? error : null;
    return show || !target.startsWith(confirm) ? error : null;
  }

  protected resetForm(values: Readonly<TForm> = this.initialValues): void {
    this.form.set({ ...values });
    this.touched.set(new Set());
    this.submitted.set(false);
    this.isSubmitting.set(false);
    this.clearErrors();
  }

  protected handleFormError(err: HttpErrorResponse): void {
    if (err.status !== HttpStatusCode.BadRequest || !err.error) return;

    if (typeof err.error === 'string') {
      this.setGeneralError(err.error);
      return;
    }

    if (isErrorMap(err.error)) {
      this.errors.set(err.error);
    }
  }

  protected handleGeneralError(err: HttpErrorResponse, fallback?: string): void {
    const message = extractErrorMessage(err.error) ?? fallback;
    if (message) this.setGeneralError(message);
  }

  protected setGeneralError(message: string): void {
    const trimmed = message.trim();
    if (trimmed) {
      this.errors.set({ [ERRORS.ERROR_KEY]: trimmed });
    }
  }

  protected clearFieldError(field: FormField<TForm>): void {
    const current = this.errors();
    if (!(field in current) && !(ERRORS.ERROR_KEY in current)) return;

    const next = { ...current };
    delete next[field];
    delete next[ERRORS.ERROR_KEY];
    this.errors.set(next);
  }

  protected clearErrors(): void {
    if (Object.keys(this.errors()).length === 0) return;
    this.errors.set({});
  }
}