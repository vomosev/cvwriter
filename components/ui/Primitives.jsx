"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  CloseIcon,
  ErrorIcon,
  SuccessIcon,
  WarningIcon,
} from "./Icons";

function joinClasses(...classes) {
  return classes.filter(Boolean).join(" ");
}

/**
 * Accessible action control.
 *
 * Props:
 * - variant: "primary" | "secondary" | "ghost" | "danger"
 * - size: "small" | "medium" | "large"
 * - loading: displays a spinner and prevents interaction
 * - loadingLabel: accessible and visible loading text
 * - fullWidth: expands the control to its container width
 * - as: optional element or component type
 */
export const Button = forwardRef(function Button(
  {
    as: Component = "button",
    children,
    className = "",
    variant = "primary",
    size = "medium",
    loading = false,
    loadingLabel = "Working…",
    disabled = false,
    fullWidth = false,
    type = "button",
    ...props
  },
  ref,
) {
  const isDisabled = disabled || loading;
  const isNativeButton = Component === "button";

  return (
    <Component
      ref={ref}
      className={joinClasses(
        "button",
        `button--${variant}`,
        `button--${size}`,
        fullWidth && "button--full",
        loading && "button--loading",
        className,
      )}
      type={isNativeButton ? type : undefined}
      disabled={isNativeButton ? isDisabled : undefined}
      aria-disabled={!isNativeButton && isDisabled ? "true" : undefined}
      aria-busy={loading || undefined}
      tabIndex={!isNativeButton && isDisabled ? -1 : props.tabIndex}
      {...props}
    >
      {loading ? (
        <>
          <Spinner size="small" label="" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        children
      )}
    </Component>
  );
});

/**
 * Token-styled text input. Supply an accessible label through Field or
 * aria-label when using Input independently.
 */
export const Input = forwardRef(function Input(
  {
    as: Component = "input",
    className = "",
    error = false,
    disabled = false,
    type = "text",
    ...props
  },
  ref,
) {
  return (
    <Component
      ref={ref}
      type={Component === "textarea" ? undefined : type}
      className={joinClasses(
        "input",
        error && "input--error",
        className,
      )}
      disabled={disabled}
      aria-invalid={error || undefined}
      {...props}
    />
  );
});

/**
 * Labeled form field with optional hint and validation feedback.
 *
 * Pass children to render a custom control, or omit children to render Input.
 * Remaining props are forwarded to the generated Input.
 */
export function Field({
  id: suppliedId,
  label,
  hint,
  error,
  required = false,
  children,
  className = "",
  ...inputProps
}) {
  const generatedId = useId();
  const id = suppliedId || `field-${generatedId}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  let control = children;

  if (typeof children === "function") {
    control = children({
      id,
      required,
      error: Boolean(error),
      "aria-describedby": describedBy,
      "aria-invalid": Boolean(error) || undefined,
    });
  } else if (!children) {
    control = (
      <Input
        id={id}
        required={required}
        error={Boolean(error)}
        aria-describedby={describedBy}
        {...inputProps}
      />
    );
  }

  return (
    <div
      className={joinClasses(
        "field",
        error && "field--error",
        className,
      )}
    >
      <label className="field__label" htmlFor={id}>
        <span>{label}</span>
        {required ? (
          <span className="field__required" aria-hidden="true">
            Required
          </span>
        ) : null}
      </label>
      {control}
      {hint ? (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="field__error" id={errorId} role="alert">
          <ErrorIcon />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

/**
 * Surface container.
 *
 * Props:
 * - as: semantic element or component type
 * - elevated: applies the raised surface treatment
 * - interactive: enables interactive surface states
 */
export const Card = forwardRef(function Card(
  {
    as: Component = "section",
    children,
    className = "",
    elevated = false,
    interactive = false,
    ...props
  },
  ref,
) {
  return (
    <Component
      ref={ref}
      className={joinClasses(
        "card",
        elevated && "card--elevated",
        interactive && "card--interactive",
        className,
      )}
      {...props}
    >
      {children}
    </Component>
  );
});

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[contenteditable='true']",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/**
 * Accessible modal dialog with focus trapping, Escape handling, focus return,
 * backdrop dismissal, and body-scroll locking.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  closeLabel = "Close dialog",
  dismissible = true,
  initialFocusRef,
  className = "",
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef(null);
  const returnFocusRef = useRef(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !mounted) {
      return undefined;
    }

    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.classList.add("modal-open");

    const frame = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;

      const requestedFocus = initialFocusRef?.current;
      const firstFocusable = dialog.querySelector(FOCUSABLE_SELECTOR);
      const target =
        requestedFocus instanceof HTMLElement
          ? requestedFocus
          : firstFocusable || dialog;

      target.focus();
    });

    function handleKeyDown(event) {
      const dialog = dialogRef.current;
      if (!dialog) return;

      if (event.key === "Escape" && dismissible) {
        event.preventDefault();
        onClose?.();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = Array.from(
        dialog.querySelectorAll(FOCUSABLE_SELECTOR),
      ).filter(
        (element) =>
          element instanceof HTMLElement &&
          !element.hidden &&
          element.getAttribute("aria-hidden") !== "true",
      );

      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.classList.remove("modal-open");

      if (
        returnFocusRef.current &&
        document.contains(returnFocusRef.current)
      ) {
        returnFocusRef.current.focus();
      }
    };
  }, [dismissible, initialFocusRef, mounted, onClose, open]);

  if (!mounted || !open) return null;

  function handleBackdropPointerDown(event) {
    if (
      dismissible &&
      event.target === event.currentTarget
    ) {
      onClose?.();
    }
  }

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={handleBackdropPointerDown}
      role="presentation"
    >
      <div
        ref={dialogRef}
        className={joinClasses("modal", className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
      >
        <div className="modal__header">
          <div className="modal__heading">
            <h2 id={titleId}>{title}</h2>
            {description ? (
              <p id={descriptionId}>{description}</p>
            ) : null}
          </div>
          {dismissible ? (
            <button
              className="icon-button modal__close"
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
            >
              <CloseIcon />
            </button>
          ) : null}
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Responsive data table. At narrow widths, data cells use their data-label
 * values as card-style labels.
 *
 * Supply either semantic table children or columns and rows:
 * columns: [{ key, header, render?, className? }]
 */
export function Table({
  caption,
  columns,
  rows,
  data,
  rowKey = "id",
  children,
  loading = false,
  loadingLabel = "Loading table data…",
  error = "",
  emptyMessage = "No records are available.",
  className = "",
}) {
  const records = rows || data || [];

  if (loading) {
    return (
      <div
        className={joinClasses("table-state", className)}
        aria-live="polite"
        aria-busy="true"
      >
        <Spinner label={loadingLabel} />
      </div>
    );
  }

  if (error) {
    return (
      <div className={joinClasses("table-state", className)}>
        <Alert variant="danger" title="Unable to load data">
          {error}
        </Alert>
      </div>
    );
  }

  if (!children && columns && records.length === 0) {
    return (
      <div className={joinClasses("table-state", className)}>
        <EmptyState title="Nothing here yet" description={emptyMessage} />
      </div>
    );
  }

  return (
    <div className={joinClasses("table-wrapper", className)}>
      <table className="table">
        {caption ? <caption>{caption}</caption> : null}
        {children || (
          <>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={column.className}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.map((row, rowIndex) => {
                const key =
                  typeof rowKey === "function"
                    ? rowKey(row, rowIndex)
                    : row[rowKey] ?? rowIndex;

                return (
                  <tr key={key}>
                    {columns.map((column) => {
                      const value = column.render
                        ? column.render(row, rowIndex)
                        : row[column.key];

                      return (
                        <td
                          key={column.key}
                          data-label={column.header}
                          className={column.className}
                        >
                          {value}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </>
        )}
      </table>
    </div>
  );
}

/**
 * Compact status label.
 *
 * Variants: neutral, accent, success, warning, danger.
 */
export function Badge({
  children,
  variant = "neutral",
  className = "",
  ...props
}) {
  return (
    <span
      className={joinClasses(
        "badge",
        `badge--${variant}`,
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

/**
 * Accessible indeterminate progress indicator.
 */
export function Spinner({
  label = "Loading…",
  size = "medium",
  className = "",
}) {
  return (
    <span
      className={joinClasses(
        "spinner-group",
        `spinner-group--${size}`,
        className,
      )}
      role={label ? "status" : undefined}
      aria-live={label ? "polite" : undefined}
      aria-label={!label ? "Loading" : undefined}
    >
      <span className="spinner" aria-hidden="true" />
      {label ? <span className="spinner__label">{label}</span> : null}
      {!label ? <span className="sr-only">Loading</span> : null}
    </span>
  );
}

/**
 * Empty result or first-use state with optional icon and actions.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  children,
  className = "",
}) {
  return (
    <div className={joinClasses("empty-state", className)}>
      {icon ? (
        <div className="empty-state__icon" aria-hidden="true">
          {icon}
        </div>
      ) : null}
      <div className="empty-state__content">
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
        {children}
      </div>
      {action ? <div className="empty-state__actions">{action}</div> : null}
    </div>
  );
}

const alertIcons = {
  success: SuccessIcon,
  warning: WarningIcon,
  danger: ErrorIcon,
};

/**
 * Inline feedback message.
 *
 * Variants: info, success, warning, danger.
 */
export function Alert({
  variant = "info",
  title,
  children,
  actions,
  className = "",
  role,
}) {
  const Icon = alertIcons[variant];

  return (
    <div
      className={joinClasses(
        "alert",
        `alert--${variant}`,
        className,
      )}
      role={role || (variant === "danger" ? "alert" : "status")}
    >
      {Icon ? (
        <span className="alert__icon" aria-hidden="true">
          <Icon />
        </span>
      ) : null}
      <div className="alert__content">
        {title ? <strong className="alert__title">{title}</strong> : null}
        {children ? <div className="alert__message">{children}</div> : null}
      </div>
      {actions ? <div className="alert__action">{actions}</div> : null}
    </div>
  );
}

/**
 * Floating notification with an optional dismiss control and action.
 *
 * Variants: info, success, warning, danger.
 */
export function Toast({
  open = true,
  variant = "info",
  title,
  message,
  children,
  action,
  onDismiss,
  dismissLabel = "Dismiss notification",
  className = "",
}) {
  if (!open) return null;

  const Icon = alertIcons[variant];

  return (
    <div
      className={joinClasses(
        "toast",
        `toast--${variant}`,
        className,
      )}
      role={variant === "danger" ? "alert" : "status"}
      aria-live={variant === "danger" ? "assertive" : "polite"}
      aria-atomic="true"
    >
      {Icon ? (
        <span className="toast__icon" aria-hidden="true">
          <Icon />
        </span>
      ) : null}
      <div className="toast__content">
        {title ? <strong className="toast__title">{title}</strong> : null}
        {message ? <p className="toast__message">{message}</p> : null}
        {children}
      </div>
      {action ? <div className="toast__action">{action}</div> : null}
      {onDismiss ? (
        <button
          className="icon-button toast__close"
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
        >
          <CloseIcon />
        </button>
      ) : null}
    </div>
  );
}