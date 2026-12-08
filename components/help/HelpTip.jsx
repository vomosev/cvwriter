'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CloseIcon, HelpIcon } from '../ui/Icons';

export function HelpTip({ label = 'Help', children, content }) {
  const generatedId = useId();
  const popoverId = `help-tip-${generatedId.replace(/:/g, '')}`;
  const titleId = `${popoverId}-title`;
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const wasOpenRef = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const popover = popoverRef.current;

    if (!popover) {
      return undefined;
    }

    const handleToggle = (event) => {
      if (event.newState === 'closed') {
        setOpen(false);
      }
    };

    popover.addEventListener('toggle', handleToggle);

    return () => {
      popover.removeEventListener('toggle', handleToggle);
    };
  }, []);

  useEffect(() => {
    const popover = popoverRef.current;

    if (!popover) {
      return;
    }

    if (open) {
      wasOpenRef.current = true;

      if (
        typeof popover.showPopover === 'function' &&
        !popover.matches(':popover-open')
      ) {
        try {
          popover.showPopover();
        } catch {
          // The visible fallback remains keyboard accessible.
        }
      }

      popover.focus();
      return;
    }

    if (
      typeof popover.hidePopover === 'function' &&
      popover.matches(':popover-open')
    ) {
      try {
        popover.hidePopover();
      } catch {
        // React still applies the closed fallback state.
      }
    }

    if (
      wasOpenRef.current &&
      triggerRef.current &&
      document.contains(triggerRef.current)
    ) {
      wasOpenRef.current = false;
      triggerRef.current.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      const trigger = triggerRef.current;
      const popover = popoverRef.current;

      if (
        trigger?.contains(event.target) ||
        popover?.contains(event.target)
      ) {
        return;
      }

      setOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') {
        return;
      }

      event.preventDefault();
      setOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  return (
    <span className="help-tip">
      <button
        ref={triggerRef}
        className="help-tip__trigger"
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={popoverId}
        onClick={() => setOpen((current) => !current)}
      >
        <HelpIcon />
        <span className="help-tip__label">{label}</span>
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        className={`help-tip__popover${open ? ' is-open' : ''}`}
        role="dialog"
        aria-labelledby={titleId}
        popover="auto"
        tabIndex={-1}
        hidden={!open}
      >
        <div className="help-tip__header">
          <strong id={titleId}>{label}</strong>
          <button
            className="help-tip__close"
            type="button"
            aria-label={`Close ${label.toLowerCase()}`}
            onClick={() => setOpen(false)}
          >
            <CloseIcon />
          </button>
        </div>
        <div className="help-tip__content">{children ?? content}</div>
      </div>
    </span>
  );
}

export default HelpTip;