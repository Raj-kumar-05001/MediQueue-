import React, { useState, useEffect, useRef } from 'react';
import { FiSearch, FiX } from 'react-icons/fi';

const SearchBar = ({
  value,
  onChange,
  onImmediateChange,
  onClear,
  placeholder = 'Search...',
  delay,
  debounceMs = 350,
  autoFocus = false,
  disabled = false,
  ariaLabel = 'Search',
  className = '',
}) => {
  const resolvedDelay = typeof delay === 'number' ? delay : debounceMs;
  const [internalValue, setInternalValue] = useState(value ?? '');
  const timerRef = useRef(null);

  // Sync external controlled updates into internal input state
  useEffect(() => {
    if (value !== undefined) {
      setInternalValue(value ?? '');
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleInputChange = (event) => {
    const nextValue = event.target.value;
    setInternalValue(nextValue);
    onImmediateChange?.(nextValue);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    if (resolvedDelay <= 0) {
      onChange?.(nextValue);
      return;
    }

    timerRef.current = setTimeout(() => {
      onChange?.(nextValue);
    }, resolvedDelay);
  };

  const handleClearClick = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    setInternalValue('');
    onImmediateChange?.('');
    onChange?.('');
    onClear?.();
  };

  return (
    <div className={`relative w-full ${className}`}>
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
        <FiSearch className="w-4 h-4" />
      </span>

      <input
        type="text"
        value={internalValue}
        onChange={handleInputChange}
        placeholder={placeholder}
        autoFocus={autoFocus}
        disabled={disabled}
        aria-label={ariaLabel}
        className="w-full pl-10 pr-10 py-2.5 text-sm text-slate-800 placeholder-slate-400 bg-white border border-slate-200 rounded-xl shadow-sm transition-all focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
      />

      {internalValue && !disabled && (
        <button
          type="button"
          onClick={handleClearClick}
          aria-label="Clear search"
          className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 focus:outline-none focus:text-teal-600 transition-colors"
        >
          <span className="p-1 rounded-lg hover:bg-slate-100">
            <FiX className="w-4 h-4" />
          </span>
        </button>
      )}
    </div>
  );
};

export default SearchBar;
