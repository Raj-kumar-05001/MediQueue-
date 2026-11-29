import React from 'react';
import { FiAlertTriangle, FiInfo } from 'react-icons/fi';
import Modal from './Modal';

const VARIANT_STYLES = {
  danger: {
    iconWrap: 'bg-rose-50 text-rose-600 ring-8 ring-rose-50/60',
    button:
      'bg-rose-600 hover:bg-rose-700 focus:ring-rose-500 shadow-sm shadow-rose-600/20',
  },
  warning: {
    iconWrap: 'bg-amber-50 text-amber-600 ring-8 ring-amber-50/60',
    button:
      'bg-amber-600 hover:bg-amber-700 focus:ring-amber-500 shadow-sm shadow-amber-600/20',
  },
  info: {
    iconWrap: 'bg-teal-50 text-teal-600 ring-8 ring-teal-50/60',
    button:
      'bg-teal-600 hover:bg-teal-700 focus:ring-teal-500 shadow-sm shadow-teal-600/20',
  },
  primary: {
    iconWrap: 'bg-teal-50 text-teal-600 ring-8 ring-teal-50/60',
    button:
      'bg-teal-600 hover:bg-teal-700 focus:ring-teal-500 shadow-sm shadow-teal-600/20',
  },
};

const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to continue? This action cannot be undone.',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  loading = false,
  icon = null,
  children = null,
}) => {
  const styles = VARIANT_STYLES[variant] || VARIANT_STYLES.danger;

  const renderIcon = () => {
    if (icon) {
      if (React.isValidElement(icon)) return icon;
      const IconComp = icon;
      return <IconComp className="w-6 h-6" />;
    }
    if (variant === 'info' || variant === 'primary') {
      return <FiInfo className="w-6 h-6" />;
    }
    return <FiAlertTriangle className="w-6 h-6" />;
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={loading ? undefined : onClose}
      size="sm"
      closeOnBackdrop={!loading}
      closeOnEsc={!loading}
      showCloseButton={false}
    >
      <div className="flex flex-col items-center text-center pt-2">
        <div
          className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${styles.iconWrap}`}
        >
          {renderIcon()}
        </div>

        <h3 className="text-lg font-bold text-slate-900">{title}</h3>

        {message && (
          <p className="mt-2 text-sm text-slate-500 leading-relaxed">
            {message}
          </p>
        )}

        {children && <div className="mt-4 w-full text-left">{children}</div>}

        <div className="mt-6 w-full flex flex-col-reverse sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto min-w-[110px] px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {cancelText}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`w-full sm:w-auto min-w-[110px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-60 disabled:cursor-not-allowed transition-all ${styles.button}`}
          >
            {loading && (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            )}
            <span>{loading ? 'Processing...' : confirmText}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default ConfirmDialog;
