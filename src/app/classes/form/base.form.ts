import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, Directive, signal } from '@angular/core';
import { ERRORS } from '../../constants/constants';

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
export abstract class BaseForm {

  readonly errors = signal<Record<string, string>>({});

  readonly generalError = computed<string | null>(
    () => this.errors()[ERRORS.ERROR_KEY]?.trim() || null
  );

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

  protected clearFieldError(field: string): void {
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