/**
 * Inline validation for Seniors sign-in forms (BUG-09): explain *why* a form
 * cannot be submitted instead of silently disabling the button.
 */
export type LoginFieldErrors = {
  email?: string;
  password?: string;
  schoolCode?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const SENIORS_MIN_PASSWORD = 6;

export function validateLoginFields(input: {
  email: string;
  password: string;
  schoolCode?: string;
  needsSchoolCode?: boolean;
}): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  const email = input.email.trim();
  if (!email) errors.email = "Enter the email your school registered for you.";
  else if (!EMAIL_RE.test(email)) errors.email = "Enter a valid email address, e.g. name@school.edu.";
  if (!input.password) errors.password = "Enter your password.";
  else if (input.password.length < SENIORS_MIN_PASSWORD) {
    errors.password = `Passwords are at least ${SENIORS_MIN_PASSWORD} characters.`;
  }
  if (input.needsSchoolCode && !input.schoolCode?.trim()) {
    errors.schoolCode = "Enter your school code (ask your school if you are unsure).";
  }
  return errors;
}

export function hasLoginErrors(errors: LoginFieldErrors) {
  return Boolean(errors.email || errors.password || errors.schoolCode);
}
