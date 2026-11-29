import React from 'react';
import { Link, Outlet, useInRouterContext } from 'react-router-dom';
import { RiAddFill, RiArrowLeftLine } from 'react-icons/ri';

const WIDTH_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
};

const AuthLayout = ({
  title = '',
  subtitle = '',
  footer = null,
  brandTo = '/',
  showBackLink = true,
  maxWidth = 'md',
  children,
  className = '',
}) => {
  const inRouter = useInRouterContext();
  const widthClass = WIDTH_CLASSES[maxWidth] || WIDTH_CLASSES.md;
  const content = children ?? (inRouter ? <Outlet /> : null);

  const renderBrandLink = (contentNode, linkClass) => {
    if (inRouter) {
      return (
        <Link to={brandTo} className={linkClass}>
          {contentNode}
        </Link>
      );
    }
    return (
      <a href={brandTo} className={linkClass}>
        {contentNode}
      </a>
    );
  };

  return (
    <div
      className={`relative min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-teal-50 via-slate-50 to-cyan-50 px-4 py-8 sm:px-6 lg:px-8 overflow-hidden ${className}`}
    >
      {/* Subtle decorative ambient background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-teal-200/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-cyan-200/30 blur-3xl"
      />

      <div className={`relative z-10 w-full ${widthClass}`}>
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          {renderBrandLink(
            <>
              <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-500 to-teal-700 text-white flex items-center justify-center shadow-md shadow-teal-600/25 group-hover:scale-105 transition-transform">
                <RiAddFill className="w-7 h-7" />
              </span>
              <span className="text-2xl font-bold tracking-tight text-slate-900">
                Medi<span className="text-teal-600">Queue</span>
              </span>
            </>,
            'group inline-flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-teal-500 rounded-xl p-1'
          )}
        </div>

        {/* Centered Auth Card */}
        <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/70 border border-slate-100 p-6 sm:p-8">
          {(title || subtitle) && (
            <div className="text-center mb-6">
              {title && (
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>
              )}
            </div>
          )}

          {content}

          {footer && (
            <div className="mt-6 pt-5 border-t border-slate-100 text-center text-sm text-slate-600">
              {footer}
            </div>
          )}
        </div>

        {/* Bottom Back Link & Copyright */}
        <div className="mt-6 flex flex-col items-center gap-2 text-xs text-slate-500">
          {showBackLink &&
            renderBrandLink(
              <>
                <RiArrowLeftLine className="w-3.5 h-3.5" />
                <span>Back to MediQueue Home</span>
              </>,
              'inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-teal-600 transition-colors focus:outline-none focus:underline'
            )}
          <p className="text-slate-400">
            &copy; {new Date().getFullYear()} MediQueue Clinic Systems
          </p>
        </div>
      </div>
    </div>
  );
};

export default AuthLayout;
