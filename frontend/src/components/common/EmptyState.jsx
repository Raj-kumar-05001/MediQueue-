import React from 'react';
import { FiInbox } from 'react-icons/fi';

const ALIGN_CLASS = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const EmptyState = ({
  title = 'No records found',
  message = 'There are no items to display at the moment.',
  description,
  icon = null,
  actionLabel = '',
  onAction = null,
  action = null,
  secondaryActionLabel = '',
  onSecondaryAction = null,
  align = 'center',
  className = '',
}) => {
  const displayMessage = description || message;
  const alignClass = ALIGN_CLASS[align] || ALIGN_CLASS.center;

  const renderIcon = () => {
    if (icon) {
      if (React.isValidElement(icon)) {
        return React.cloneElement(icon, {
          className: `w-8 h-8 text-teal-600 ${icon.props.className || ''}`.trim(),
        });
      }
      const IconComp = icon;
      return <IconComp className="w-8 h-8 text-teal-600" />;
    }
    return <FiInbox className="w-8 h-8 text-teal-600" />;
  };

  return (
    <div
      className={`flex flex-col items-center justify-center px-6 py-12 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 ${alignClass} ${className}`}
    >
      {/* Layered Medical Illustration */}
      <div className="relative flex items-center justify-center w-20 h-20 mb-4">
        <span className="absolute inset-0 rounded-full bg-teal-100/60" />
        <span className="absolute inset-2 rounded-full bg-teal-50 border border-teal-200/70" />
        <span className="relative flex items-center justify-center w-12 h-12 rounded-2xl bg-white shadow-sm border border-teal-100">
          {renderIcon()}
        </span>
      </div>

      {title && (
        <h3 className="text-base sm:text-lg font-semibold text-slate-900">
          {title}
        </h3>
      )}

      {displayMessage && (
        <p className="mt-1.5 text-sm text-slate-500 max-w-md leading-relaxed">
          {displayMessage}
        </p>
      )}

      {(action || (actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction)) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {action}
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 shadow-sm shadow-teal-600/20 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 transition-all"
            >
              {actionLabel}
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400 transition-all"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default EmptyState;
