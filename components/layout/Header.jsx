'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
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
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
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
      </header>

      {mobileDrawer}
    </>
  );
}