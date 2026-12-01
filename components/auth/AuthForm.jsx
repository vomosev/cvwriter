'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './AuthProvider';
import { Alert, Button, Field, Input } from '../ui/Primitives';
import { ErrorIcon } from '../ui/Icons';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getErrorMessage(error, fallback) {
  if (typeof error === 'string' && error.trim()) {
    return error.trim();
  }

  if (error && typeof error.message === 'string' && error.message.trim()) {
    return error.message.trim();
  }

  return fallback;
}

export default function AuthForm({
  mode = 'login',
  redirectTo = '/dashboard',
}) {
  const isSignup = mode === 'signup';
  const router = useRouter();
  const { login, signup, loading: authLoading, error: authError } = useAuth();

  const formId = useId();
  const emailId = `${formId}-email`;
  const passwordId = `${formId}-password`;
  const fullNameId = `${formId}-full-name`;

  const [values, setValues] = useState({
    email: '',
    password: '',
    fullName: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  const actionLabel = isSignup ? 'Create account' : 'Sign in';
  const busyLabel = isSignup ? 'Creating your account…' : 'Signing you in…';

  function updateField(event) {
    const { name, value } = event.target;

    setValues((current) => ({
      ...current,
      [name]: value,
    }));

    setFieldErrors((current) => {
      if (!current[name]) {
        return current;
      }

      const next = { ...current };
      delete next[name];
      return next;
    });

    if (submitError) {
      setSubmitError('');
    }
  }

  function validate() {
    const errors = {};
    const email = values.email.trim();
    const fullName = values.fullName.trim();

    if (!email) {
      errors.email = 'Enter your email address.';
    } else if (!EMAIL_PATTERN.test(email)) {
      errors.email = 'Enter a valid email address, such as name@example.com.';
    }

    if (isSignup) {
      if (!fullName) {
        errors.fullName = 'Enter your full name.';
      } else if (fullName.length < 2) {
        errors.fullName = 'Your full name must contain at least 2 characters.';
      } else if (fullName.length > 200) {
        errors.fullName = 'Your full name must contain no more than 200 characters.';
      }
    }

    if (!values.password) {
      errors.password = 'Enter your password.';
    } else if (isSignup) {
      if (values.password.length < 12) {
        errors.password = 'Use at least 12 characters.';
      } else if (
        !/[a-z]/.test(values.password) ||
        !/[A-Z]/.test(values.password) ||
        !/[0-9]/.test(values.password) ||
        !/[^A-Za-z0-9]/.test(values.password)
      ) {
        errors.password =
          'Include an uppercase letter, a lowercase letter, a number, and a symbol.';
      }
    }

    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting || authLoading) {
      return;
    }

    const errors = validate();
    setFieldErrors(errors);
    setSubmitError('');

    if (Object.keys(errors).length > 0) {
      const firstInvalidField = isSignup && errors.fullName
        ? fullNameId
        : errors.email
          ? emailId
          : passwordId;

      document.getElementById(firstInvalidField)?.focus();
      return;
    }

    setSubmitting(true);

    try {
      const credentials = {
        email: values.email.trim().toLowerCase(),
        password: values.password,
      };

      const result = isSignup
        ? await signup({
            ...credentials,
            fullName: values.fullName.trim(),
          })
        : await login(credentials);

      const resultDestination =
        result && typeof result.redirectTo === 'string'
          ? result.redirectTo
          : '';
      const safeDestination = resultDestination.startsWith('/')
        ? resultDestination
        : redirectTo.startsWith('/')
          ? redirectTo
          : '/dashboard';

      router.replace(safeDestination);
      router.refresh();
    } catch (error) {
      setSubmitError(
        getErrorMessage(
          error,
          isSignup
            ? 'We could not create your account. Please check your details and try again.'
            : 'We could not sign you in. Check your email and password, then try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const visibleError = submitError || (!submitting ? authError : '');
  const errorMessage = visibleError
    ? getErrorMessage(
        visibleError,
        'The account service is temporarily unavailable. Your draft remains safe in this browser.',
      )
    : '';

  return (
    <form
      className="auth-form"
      onSubmit={handleSubmit}
      noValidate
      aria-busy={submitting || authLoading}
    >
      {errorMessage ? (
        <Alert variant="danger" role="alert">
          <span className="alert-icon" aria-hidden="true">
            <ErrorIcon />
          </span>
          <span className="user-content">{errorMessage}</span>
        </Alert>
      ) : null}

      <div className="form-stack">
        {isSignup ? (
          <Field label="Full name" htmlFor={fullNameId} required>
            <Input
              id={fullNameId}
              name="fullName"
              type="text"
              value={values.fullName}
              onChange={updateField}
              autoComplete="name"
              autoCapitalize="words"
              maxLength={200}
              disabled={submitting || authLoading}
              aria-invalid={Boolean(fieldErrors.fullName)}
              aria-describedby={`${fullNameId}-hint${
                fieldErrors.fullName ? ` ${fullNameId}-error` : ''
              }`}
            />
            <p id={`${fullNameId}-hint`} className="field-hint">
              Use the name you want employers to see on your CV.
            </p>
            {fieldErrors.fullName ? (
              <p
                id={`${fullNameId}-error`}
                className="field-error"
                role="alert"
              >
                {fieldErrors.fullName}
              </p>
            ) : null}
          </Field>
        ) : null}

        <Field label="Email address" htmlFor={emailId} required>
          <Input
            id={emailId}
            name="email"
            type="email"
            inputMode="email"
            value={values.email}
            onChange={updateField}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={200}
            disabled={submitting || authLoading}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={`${emailId}-hint${
              fieldErrors.email ? ` ${emailId}-error` : ''
            }`}
          />
          <p id={`${emailId}-hint`} className="field-hint">
            {isSignup
              ? 'We use this address to secure your CVs and downloads.'
              : 'Use the email address connected to your CV Writer account.'}
          </p>
          {fieldErrors.email ? (
            <p id={`${emailId}-error`} className="field-error" role="alert">
              {fieldErrors.email}
            </p>
          ) : null}
        </Field>

        <Field label="Password" htmlFor={passwordId} required>
          <div className="password-field">
            <Input
              id={passwordId}
              name="password"
              type={passwordVisible ? 'text' : 'password'}
              value={values.password}
              onChange={updateField}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              disabled={submitting || authLoading}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={`${passwordId}-hint${
                fieldErrors.password ? ` ${passwordId}-error` : ''
              }`}
            />
            <Button
              type="button"
              variant="ghost"
              size="small"
              className="password-toggle"
              onClick={() => setPasswordVisible((visible) => !visible)}
              disabled={submitting || authLoading}
              aria-controls={passwordId}
              aria-pressed={passwordVisible}
              aria-label={passwordVisible ? 'Hide password' : 'Show password'}
            >
              {passwordVisible ? 'Hide' : 'Show'}
            </Button>
          </div>
          <p id={`${passwordId}-hint`} className="field-hint">
            {isSignup
              ? 'Use at least 12 characters with uppercase, lowercase, a number, and a symbol.'
              : 'Passwords are case-sensitive.'}
          </p>
          {fieldErrors.password ? (
            <p id={`${passwordId}-error`} className="field-error" role="alert">
              {fieldErrors.password}
            </p>
          ) : null}
        </Field>
      </div>

      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          loading={submitting || authLoading}
          disabled={submitting || authLoading}
        >
          {submitting || authLoading ? busyLabel : actionLabel}
        </Button>
      </div>

      <p className="form-status" aria-live="polite" aria-atomic="true">
        {submitting || authLoading ? busyLabel : ''}
      </p>
    </form>
  );
}