import React, { forwardRef, useId, useState } from 'react';
import { FiAlertCircle, FiEye, FiEyeOff } from 'react-icons/fi';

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

const FormInput = forwardRef(
  (
    {
      label = '',
      name,
      id,
      type = 'text',
      value,
      onChange,
      onBlur,
      placeholder = '',
      error = '',
      helperText = '',
      icon = null,
      suffix = null,
      showPasswordToggle = true,
      required = false,
      disabled = false,
      readOnly = false,
      className = '',
      inputClassName = '',
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id || name || generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    const [showPassword, setShowPassword] = useState(false);
    const isPasswordField = type === 'password' && showPasswordToggle;
    const resolvedType = isPasswordField && showPassword ? 'text' : type;

    const hasError = Boolean(error);
    const hasLeftIcon = Boolean(icon);
    const hasRightAdornment = isPasswordField || Boolean(suffix);

    return (
      <div className={`w-full ${className}`}>
        {label && (
          <label
            htmlFor={inputId}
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

          <input
            ref={ref}
            id={inputId}
            name={name}
            type={resolvedType}
            value={value}
            onChange={onChange}
            onBlur={onBlur}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            readOnly={readOnly}
            aria-invalid={hasError}
            aria-describedby={
              hasError ? errorId : helperText ? helperId : undefined
            }
            className={`w-full py-2.5 text-sm text-slate-900 placeholder-slate-400 bg-white border rounded-xl shadow-sm transition-all duration-150 focus:outline-none focus:ring-2 ${
              hasLeftIcon ? 'pl-10' : 'pl-3.5'
            } ${hasRightAdornment ? 'pr-10' : 'pr-3.5'} ${
              hasError
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-200 hover:border-slate-300 focus:border-teal-500 focus:ring-teal-500/20'
            } disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed read-only:bg-slate-50 ${inputClassName}`}
            {...rest}
          />

          {isPasswordField ? (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 focus:outline-none focus:text-teal-600"
            >
              {showPassword ? (
                <FiEyeOff className="w-4 h-4" />
              ) : (
                <FiEye className="w-4 h-4" />
              )}
            </button>
          ) : (
            suffix && (
              <span className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400">
                {suffix}
              </span>
            )
          )}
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

FormInput.displayName = 'FormInput';

export default FormInput;
