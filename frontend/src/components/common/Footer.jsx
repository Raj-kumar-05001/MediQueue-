import React from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { RiAddFill, RiHeartPulseFill } from 'react-icons/ri';
import { FiMail, FiPhone } from 'react-icons/fi';

const DEFAULT_LINKS = [
  { label: 'Home', path: '/' },
  { label: 'Find Doctors', path: '/doctors' },
  { label: 'Book Appointment', path: '/doctors' },
  { label: 'Sign In', path: '/login' },
  { label: 'Register', path: '/register' },
];

const Footer = ({
  links = null,
  brandTo = '/',
  supportEmail = 'support@mediqueue.health',
  supportPhone = '+91 1800-202-4500',
  description = 'Smart hospital appointment scheduling and live token queue management for faster, calmer clinic visits.',
  className = '',
}) => {
  const inRouter = useInRouterContext();
  const resolvedLinks =
    Array.isArray(links) && links.length > 0 ? links : DEFAULT_LINKS;
  const currentYear = new Date().getFullYear();

  const renderLink = (to, label, linkClass) => {
    const isExternal = /^https?:\/\/|^mailto:|^tel:/i.test(to);
    if (inRouter && !isExternal) {
      return (
        <Link to={to} className={linkClass}>
          {label}
        </Link>
      );
    }
    return (
      <a href={to} className={linkClass}>
        {label}
      </a>
    );
  };

  return (
    <footer
      className={`bg-white border-t border-slate-200/80 text-slate-600 ${className}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-8">
          {/* Brand Summary */}
          <div className="max-w-sm space-y-3">
            {inRouter ? (
              <Link
                to={brandTo}
                className="inline-flex items-center gap-2.5 group rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white flex items-center justify-center shadow-sm shadow-teal-600/20">
                  <RiAddFill className="w-5 h-5" />
                </span>
                <span className="text-lg font-bold tracking-tight text-slate-900">
                  Medi<span className="text-teal-600">Queue</span>
                </span>
              </Link>
            ) : (
              <a
                href={brandTo}
                className="inline-flex items-center gap-2.5 group rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white flex items-center justify-center shadow-sm shadow-teal-600/20">
                  <RiAddFill className="w-5 h-5" />
                </span>
                <span className="text-lg font-bold tracking-tight text-slate-900">
                  Medi<span className="text-teal-600">Queue</span>
                </span>
              </a>
            )}
            <p className="text-sm text-slate-500 leading-relaxed">
              {description}
            </p>
          </div>

          {/* Quick Links & Support */}
          <div className="flex flex-col sm:flex-row gap-8 sm:gap-12">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 mb-3">
                Quick Links
              </h3>
              <ul className="space-y-2 text-sm">
                {resolvedLinks.map((link, idx) => (
                  <li key={`${link.label}-${idx}`}>
                    {renderLink(
                      link.path || link.to || '/',
                      link.label,
                      'text-slate-600 hover:text-teal-600 transition-colors focus:outline-none focus:underline'
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {(supportEmail || supportPhone) && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900 mb-3">
                  Patient Helpdesk
                </h3>
                <ul className="space-y-2.5 text-sm text-slate-500">
                  {supportPhone && (
                    <li className="flex items-center gap-2">
                      <FiPhone className="w-4 h-4 text-teal-600 flex-shrink-0" />
                      <span>{supportPhone}</span>
                    </li>
                  )}
                  {supportEmail && (
                    <li className="flex items-center gap-2">
                      <FiMail className="w-4 h-4 text-teal-600 flex-shrink-0" />
                      <a
                        href={`mailto:${supportEmail}`}
                        className="hover:text-teal-600 transition-colors focus:outline-none focus:underline"
                      >
                        {supportEmail}
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Copyright Bottom Bar */}
        <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>&copy; {currentYear} MediQueue Clinic Systems. All rights reserved.</p>
          <p className="inline-flex items-center gap-1.5 text-slate-400">
            <RiHeartPulseFill className="w-3.5 h-3.5 text-teal-600" />
            <span>Seamless outpatient scheduling &amp; live queue care</span>
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
