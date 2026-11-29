import React from 'react';
import { RiHeartPulseFill } from 'react-icons/ri';

const SIZE_CONFIG = {
  sm: {
    container: 'w-8 h-8',
    icon: 'w-4 h-4',
    ring: 'border-2',
    text: 'text-xs',
  },
  md: {
    container: 'w-12 h-12',
    icon: 'w-5 h-5',
    ring: 'border-[3px]',
    text: 'text-sm',
  },
  lg: {
    container: 'w-16 h-16',
    icon: 'w-7 h-7',
    ring: 'border-4',
    text: 'text-base',
  },
  xl: {
    container: 'w-20 h-20',
    icon: 'w-9 h-9',
    ring: 'border-4',
    text: 'text-base',
  },
};

const LoadingSpinner = ({
  variant = 'inline',
  fullPage = false,
  size = 'md',
  text = '',
  className = '',
}) => {
  const isFullPage = fullPage || variant === 'fullPage';
  const isOverlay = variant === 'overlay';
  const resolvedSize = SIZE_CONFIG[size] || SIZE_CONFIG[isFullPage ? 'lg' : 'md'];

  const spinnerGraphic = (
    <div className="flex flex-col items-center justify-center gap-3">
      <div
        role="status"
        aria-label={text || 'Loading'}
        className={`relative flex items-center justify-center ${resolvedSize.container}`}
      >
        {/* Outer medical pulse halo */}
        <span className="absolute inset-0 rounded-full bg-teal-400/30 animate-ping" />
        {/* Soft static track */}
        <span
          className={`absolute inset-0 rounded-full border-teal-100 ${resolvedSize.ring}`}
        />
        {/* Rotating medical arc */}
        <span
          className={`absolute inset-0 rounded-full border-transparent border-t-teal-600 border-r-teal-500 animate-spin ${resolvedSize.ring}`}
        />
        {/* Center medical pulse icon */}
        <span className="relative flex items-center justify-center rounded-full bg-teal-50 p-1.5 text-teal-600 animate-pulse">
          <RiHeartPulseFill className={resolvedSize.icon} />
        </span>
      </div>

      {text && (
        <p className={`font-medium text-slate-600 animate-pulse ${resolvedSize.text}`}>
          {text}
        </p>
      )}
    </div>
  );

  if (isFullPage) {
    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/85 backdrop-blur-sm ${className}`}
      >
        {spinnerGraphic}
        {!text && (
          <p className="mt-3 text-sm font-medium text-slate-500">
            Loading MediQueue...
          </p>
        )}
      </div>
    );
  }

  if (isOverlay) {
    return (
      <div
        className={`absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-white/75 backdrop-blur-sm ${className}`}
      >
        {spinnerGraphic}
      </div>
    );
  }

  return (
    <div
      className={`inline-flex flex-col items-center justify-center py-4 ${className}`}
    >
      {spinnerGraphic}
    </div>
  );
};

export default LoadingSpinner;
