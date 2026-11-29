import React, { useEffect, useId } from 'react';
import { FiX } from 'react-icons/fi';

const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-6xl',
};

const ACTION_VARIANTS = {
  primary:
    'bg-teal-600 text-white hover:bg-teal-700 focus:ring-teal-500 shadow-sm shadow-teal-600/20',
  secondary:
    'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 focus:ring-slate-400',
  danger:
    'bg-rose-600 text-white hover:bg-rose-700 focus:ring-rose-500 shadow-sm shadow-rose-600/20',
  ghost: 'text-slate-600 hover:bg-slate-100 focus:ring-slate-400',
};

const Modal = ({
  isOpen,
  onClose,
  title,
  subtitle = '',
  children,
  actions = null,
  footer = null,
  size = 'md',
  closeOnBackdrop = true,
  closeOnEsc = true,
  showCloseButton = true,
  className = '',
}) => {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (closeOnEsc && event.key === 'Escape') {
        onClose?.();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closeOnEsc, onClose]);

  if (!isOpen) return null;

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const resolvedFooter = footer ?? actions;

  const renderFooterContent = () => {
    if (!resolvedFooter) return null;
    if (Array.isArray(resolvedFooter)) {
      return (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {resolvedFooter.map((btn, index) => {
            const variantStyle =
              ACTION_VARIANTS[btn.variant || 'secondary'] ||
              ACTION_VARIANTS.secondary;
            return (
              <button
                key={btn.key || btn.label || index}
                type={btn.type || 'button'}
                onClick={btn.onClick}
                disabled={btn.disabled || btn.loading}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed ${variantStyle} ${
                  btn.className || ''
                }`}
              >
                {btn.loading && (
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                )}
                {btn.label}
              </button>
            );
          })}
        </div>
      );
    }
    return resolvedFooter;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={closeOnBackdrop ? onClose : undefined}
        className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm transition-opacity"
      />

      {/* Dialog Panel */}
      <div
        className={`relative z-10 w-full ${sizeClass} bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden transition-all ${className}`}
      >
        {/* Header */}
        {(title || showCloseButton) && (
          <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/50">
            <div className="min-w-0">
              {title && (
                <h2
                  id={titleId}
                  className="text-lg font-bold text-slate-900 leading-snug"
                >
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
              )}
            </div>

            {showCloseButton && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors flex-shrink-0"
              >
                <FiX className="w-5 h-5" />
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div className="px-5 sm:px-6 py-5 max-h-[calc(100vh-13rem)] overflow-y-auto text-slate-700">
          {children}
        </div>

        {/* Footer / Action Buttons */}
        {resolvedFooter && (
          <div className="px-5 sm:px-6 py-4 border-t border-slate-100 bg-slate-50/70">
            {renderFooterContent()}
          </div>
        )}
      </div>
    </div>
  );
};

export default Modal;
