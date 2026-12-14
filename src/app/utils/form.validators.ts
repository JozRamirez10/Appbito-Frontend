import { FORM_USER_MESSAGES, FORM_VALIDATION } from '../constants/constants';

export function validateRequired(value: string, message: string, trim = true): string | null {
  const normalized = trim ? value.trim() : value;
  return normalized ? null : message;
}

export function validateBirthDate(birthDate: string, maxBirthDate: string): string | null {
  if (!birthDate) return FORM_USER_MESSAGES.BIRTHDATE_REQUIRED;
  if (birthDate > maxBirthDate) return FORM_USER_MESSAGES.BIRTHDATE_FUTURE;
  return null;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return FORM_USER_MESSAGES.EMAIL_REQUIRED;
  if (!FORM_VALIDATION.EMAIL_REGEX.test(trimmed)) return FORM_USER_MESSAGES.EMAIL_INVALID;
  return null;
}

export function validateNewPassword(password: string, currentPassword?: string): string | null {
  if (!password) return FORM_USER_MESSAGES.PASSWORD_REQUIRED;
  if (password.length < FORM_VALIDATION.MIN_PASSWORD_LENGTH) {
    return FORM_USER_MESSAGES.PASSWORD_MIN_LENGTH;
  }
  if (currentPassword && password === currentPassword) {
    return FORM_USER_MESSAGES.PASSWORD_SAME_AS_CURRENT;
  }
  return null;
}

export function validateConfirmPassword(password: string, confirmPassword: string): string | null {
  if (!confirmPassword) return FORM_USER_MESSAGES.CONFIRM_PASSWORD_REQUIRED;
  if (confirmPassword !== password) return FORM_USER_MESSAGES.PASSWORDS_MISMATCH;
  return null;
}