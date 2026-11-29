import React, { forwardRef, useId } from 'react';
import { FiAlertCircle, FiChevronDown } from 'react-icons/fi';

function renderPrefixIcon(icon) {
  if (!icon) return null;
  if (React.isValidElement(icon)) {
    return React.cloneElement(icon, {
      className: `w-4 h-4 ${icon.props.className || ''}`.trim(),
    });
  }
  const IconComp = icon;
  return <IconComp className="w-4 h-4" />;
}

const FormSelect = forwardRef(
  (
    {
      label = '',
      name,
      id,
      value,
      onChange,
      onBlur,
      options = [],
      placeholder = 'Select an option',
      error = '',
      helperText = '',
      icon = null,
      required = false,
      disabled = false,
      className = '',
      selectClassName = '',
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const selectId = id || name || generatedId;
    const errorId = `${selectId}-error`;
    const helperId = `${selectId}-helper`;

    const hasError = Boolean(error);
    const hasLeftIcon = Boolean(icon);

    const normalizedOptions = options.map((opt) => {
      if (typeof opt === 'string' || typeof opt === 'number') {
        return { value: opt, label: String(opt), disabled: false };
      }
      return {
        value: opt.value,
        label: opt.label ?? String(opt.value),
        disabled: Boolean(opt.disabled),
      };
    });

    return (
      <div className={`w-full ${className}`}>
        {label && (
          <label
            htmlFor={selectId}
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            {label}
            {required && (
              <span className="text-rose-500 ml-1" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative">
          {hasLeftIcon && (
            <span
              className={`pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 ${
                hasError ? 'text-rose-400' : 'text-slate-400'
              }`}
            >
              {renderPrefixIcon(icon)}
            </span>
          )}

          <select
            ref={ref}
            id={selectId}
            name={name}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            required={required}
            disabled={disabled}
            aria-invalid={hasError}
            aria-describedby={
              hasError ? errorId : helperText ? helperId : undefined
            }
            className={`w-full appearance-none py-2.5 pr-10 text-sm bg-white border rounded-xl shadow-sm transition-all duration-150 focus:outline-none focus:ring-2 ${
              hasLeftIcon ? 'pl-10' : 'pl-3.5'
            } ${
              value === '' || value === undefined || value === null
                ? 'text-slate-400'
                : 'text-slate-900'
            } ${
              hasError
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-200 hover:border-slate-300 focus:border-teal-500 focus:ring-teal-500/20'
            } disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${selectClassName}`}
            {...rest}
          >
            {placeholder && (
              <option value="" disabled={required}>
                {placeholder}
              </option>
            )}
            {normalizedOptions.map((opt) => (
              <option
                key={String(opt.value)}
                value={opt.value}
                disabled={opt.disabled}
                className="text-slate-900"
              >
                {opt.label}
              </option>
            ))}
          </select>

          <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400">
            <FiChevronDown className="w-4 h-4" />
          </span>
        </div>

        {hasError ? (
          <p
            id={errorId}
            role="alert"
            className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-rose-600"
          >
            <FiAlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{error}</span>
          </p>
        ) : (
          helperText && (
            <p id={helperId} className="mt-1.5 text-xs text-slate-500">
              {helperText}
            </p>
          )
        )}
      </div>
    );
  }
);

FormSelect.displayName = 'FormSelect';

export default FormSelect;
