'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../ui/Primitives';
import { MenuIcon, CloseIcon } from '../ui/Icons';

const primaryLinks = [
  { href: '/', label: 'Create CV' },
  { href: '/dashboard', label: 'My CVs' },
  { href: '/help', label: 'Help' },
];

function isCurrentPath(pathname, href) {
  if (href === '/') {
    return pathname === '/';
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const drawerRef = useRef(null);
  const previouslyFocusedRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) {
      return undefined;
    }

    previouslyFocusedRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const drawer = drawerRef.current;
    const focusableSelector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');

    const focusFirstControl = () => {
      const focusable = drawer
        ? Array.from(drawer.querySelectorAll(focusableSelector))
        : [];
      const firstControl = focusable[0];

      if (firstControl) {
        firstControl.focus();
      } else {
        drawer?.focus();
      }
    };

    const animationFrame = window.requestAnimationFrame(focusFirstControl);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setDrawerOpen(false);
        return;
      }

      if (event.key !== 'Tab' || !drawer) {
        return;
      }

      const focusable = Array.from(
        drawer.querySelectorAll(focusableSelector),
      ).filter((element) => {
        const styles = window.getComputedStyle(element);
        return styles.visibility !== 'hidden' && styles.display !== 'none';
      });

      if (focusable.length === 0) {
        event.preventDefault();
        drawer.focus();
        return;
      }

      const firstControl = focusable[0];
      const lastControl = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === firstControl) {
        event.preventDefault();
        lastControl.focus();
      } else if (!event.shiftKey && document.activeElement === lastControl) {
        event.preventDefault();
        firstControl.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;

      const previousElement = previouslyFocusedRef.current;
      if (previousElement && typeof previousElement.focus === 'function') {
        previousElement.focus();
      }
    };
  }, [drawerOpen]);

  const openDrawer = () => {
    setLogoutError('');
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
  };

  const handleLogout = async () => {
    setLogoutError('');

    try {
      await logout();
      setDrawerOpen(false);
      router.push('/');
      router.refresh();
    } catch {
      setLogoutError(
        'We could not sign you out. Check your connection and try again.',
      );
    }
  };

  const renderPrimaryLinks = (className) => (
    <nav className={className} aria-label="Primary navigation">
      {primaryLinks.map((link) => {
        const current = isCurrentPath(pathname, link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            className={current ? 'nav-link nav-link--active' : 'nav-link'}
            aria-current={current ? 'page' : undefined}
            onClick={closeDrawer}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );

  const renderAuthActions = (className) => (
    <div className={className} aria-label="Account actions">
      {loading ? (
        <span className="header-auth-status" role="status" aria-live="polite">
          Checking account
        </span>
      ) : user ? (
        <>
          <Link
            href="/dashboard"
            className="button button--secondary header-action-link"
            onClick={closeDrawer}
          >
            Account
          </Link>
          <Button type="button" variant="ghost" onClick={handleLogout}>
            Sign out
          </Button>
        </>
      ) : (
        <>
          <Link
            href="/login"
            className="button button--secondary header-action-link"
            onClick={closeDrawer}
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="button button--primary header-action-link"
            onClick={closeDrawer}
          >
            Create account
          </Link>
        </>
      )}
    </div>
  );

  const mobileDrawer =
    mounted && drawerOpen
      ? createPortal(
          <div className="mobile-drawer-layer">
            <button
              type="button"
              className="mobile-drawer-backdrop"
              aria-label="Close navigation menu"
              onClick={closeDrawer}
            />
            <aside
              ref={drawerRef}
              className="mobile-drawer"
              role="dialog"
              aria-modal="true"
              aria-labelledby="mobile-navigation-title"
              tabIndex={-1}
            >
              <div className="mobile-drawer-header">
                <div>
                  <p className="mobile-drawer-eyebrow">CV Writer</p>
                  <h2 id="mobile-navigation-title">Navigation</h2>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  className="icon-button"
                  aria-label="Close navigation menu"
                  onClick={closeDrawer}
                >
                  <CloseIcon />
                </Button>
              </div>

              {renderPrimaryLinks('mobile-nav')}

              <div className="mobile-drawer-account">
                {user?.email ? (
                  <p className="user-string">
                    Signed in as <strong>{user.email}</strong>
                  </p>
                ) : (
                  <p>
                    Sign in to download your CV and keep every saved version.
                  </p>
                )}
                {renderAuthActions('mobile-auth-actions')}
              </div>

              {logoutError ? (
                <p className="form-error" role="alert">
                  {logoutError}
                </p>
              ) : null}
            </aside>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <header className="site-header">
        <div className="header-container">
          <Link
            href="/"
            className="brand-link"
            aria-label="CV Writer home"
          >
            <img
              className="brand-mark"
              src="/brand-mark.svg"
              alt=""
              width="32"
              height="32"
            />
            <span className="brand-wordmark">CV Writer</span>
          </Link>

          {renderPrimaryLinks('desktop-nav')}

          {renderAuthActions('desktop-header-actions')}

          <Button
            type="button"
            variant="ghost"
            className="mobile-menu-toggle"
            aria-label="Open navigation menu"
            aria-haspopup="dialog"
            aria-expanded={drawerOpen}
            onClick={openDrawer}
          >
            <MenuIcon />
            <span className="mobile-menu-label">Menu</span>
          </Button>
        </div>

        {logoutError && !drawerOpen ? (
          <div className="header-message-container">
            <p className="form-error" role="alert">
              {logoutError}
            </p>
          </div>
        ) : null}
      </header>

      {mobileDrawer}
    </>
  );
}