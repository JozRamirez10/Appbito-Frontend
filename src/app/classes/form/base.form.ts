import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, Directive, signal } from '@angular/core';
import { ERRORS } from '../../constants/constants';

function isErrorMap(value: unknown): value is Record<string, string> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Directive()
export abstract class BaseForm {

  readonly errors = signal<Record<string, string>>({});

  readonly generalError = computed<string | null>(
    () => this.errors()[ERRORS.ERROR_KEY]?.trim() || null
  );

  protected handleFormError(err: HttpErrorResponse): void {
    if (err.status !== HttpStatusCode.BadRequest || !err.error) return;

    if (typeof err.error === 'string') {
      const message = err.error.trim();
      if (message) this.errors.set({ [ERRORS.ERROR_KEY]: message });
      return;
    }

    if (isErrorMap(err.error)) {
      this.errors.set(err.error);
    }
  }

  protected clearFieldError(field: string): void {
    const current = this.errors();
    if (!(field in current) && !(ERRORS.ERROR_KEY in current)) return;

    const next = { ...current };
    delete next[field];
    delete next[ERRORS.ERROR_KEY];
    this.errors.set(next);
  }

  protected clearErrors(): void {
    this.errors.set({});
  }
}