import React, { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useInRouterContext } from 'react-router-dom';
import { FiMenu, FiX, FiChevronDown } from 'react-icons/fi';
import {
  RiAddFill,
  RiNotification3Line,
  RiDashboardLine,
  RiUserLine,
  RiLogoutBoxRLine,
  RiCheckDoubleLine,
  RiCalendarCheckLine,
} from 'react-icons/ri';

const PUBLIC_LINKS = [
  { label: 'Home', path: '/', exact: true },
  { label: 'Find Doctors', path: '/doctors' },
  { label: 'About', path: '/#how-it-works' },
];

const ROLE_LINKS = {
  patient: [
    { label: 'Dashboard', path: '/patient/dashboard' },
    { label: 'Find Doctors', path: '/doctors' },
    { label: 'Appointments', path: '/patient/appointments' },
    { label: 'Live Queue', path: '/patient/queue-status' },
    { label: 'Payments', path: '/patient/payments' },
  ],
  doctor: [
    { label: 'Dashboard', path: '/doctor/dashboard' },
    { label: 'Appointments', path: '/doctor/appointments' },
    { label: 'Live Queue', path: '/doctor/queue' },
    { label: 'Schedule', path: '/doctor/schedule' },
  ],
  receptionist: [
    { label: 'Dashboard', path: '/receptionist/dashboard' },
    { label: 'Appointments', path: '/receptionist/appointments' },
    { label: 'Check-In', path: '/receptionist/check-in' },
    { label: 'Queue', path: '/receptionist/queue' },
    { label: 'Walk-In', path: '/receptionist/walk-in' },
  ],
  admin: [
    { label: 'Dashboard', path: '/admin/dashboard' },
    { label: 'Doctors', path: '/admin/doctors' },
    { label: 'Patients', path: '/admin/patients' },
    { label: 'Appointments', path: '/admin/appointments' },
    { label: 'Reports', path: '/admin/reports' },
  ],
};

const ROLE_DASHBOARD_PATH = {
  patient: '/patient/dashboard',
  doctor: '/doctor/dashboard',
  receptionist: '/receptionist/dashboard',
  admin: '/admin/dashboard',
};

const ROLE_PROFILE_PATH = {
  patient: '/patient/profile',
  doctor: '/doctor/profile',
  receptionist: '/receptionist/dashboard',
  admin: '/admin/settings',
};

const ROLE_BADGE_COLORS = {
  admin: 'bg-purple-50 text-purple-700 border-purple-200',
  doctor: 'bg-teal-50 text-teal-700 border-teal-200',
  receptionist: 'bg-blue-50 text-blue-700 border-blue-200',
  patient: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function RouterAwareLink({
  to,
  className,
  activeClassName = '',
  end = false,
  onClick,
  children,
}) {
  const inRouter = useInRouterContext();
  const isAnchorOnly = typeof to === 'string' && to.includes('#');

  if (inRouter && !isAnchorOnly) {
    if (activeClassName) {
      return (
        <NavLink
          to={to}
          end={end}
          onClick={onClick}
          className={({ isActive }) =>
            `${className} ${isActive ? activeClassName : ''}`.trim()
          }
        >
          {children}
        </NavLink>
      );
    }
    return (
      <Link to={to} onClick={onClick} className={className}>
        {children}
      </Link>
    );
  }

  return (
    <a href={to} onClick={onClick} className={className}>
      {children}
    </a>
  );
}

const Navbar = ({
  user = null,
  navLinks = null,
  unreadCount,
  notifications = [],
  onLogout,
  onNotificationClick,
  onMarkAsRead,
  onMarkAllRead,
  brandTo = '/',
  dashboardPath = null,
  profilePath = null,
  loginPath = '/login',
  registerPath = '/register',
  className = '',
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const userMenuRef = useRef(null);
  const notifRef = useRef(null);

  const role = user?.role?.toLowerCase() || '';
  const resolvedLinks =
    Array.isArray(navLinks) && navLinks.length > 0
      ? navLinks
      : role && ROLE_LINKS[role]
      ? ROLE_LINKS[role]
      : PUBLIC_LINKS;

  const resolvedDashboardPath =
    dashboardPath || ROLE_DASHBOARD_PATH[role] || '/dashboard';
  const resolvedProfilePath =
    profilePath || ROLE_PROFILE_PATH[role] || '/profile';

  const resolvedUnreadCount =
    typeof unreadCount === 'number'
      ? Math.max(0, unreadCount)
      : notifications.filter((item) => !item.isRead).length;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setUserMenuOpen(false);
        setNotifOpen(false);
        setMobileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleLogoutClick = () => {
    setUserMenuOpen(false);
    setMobileOpen(false);
    onLogout?.();
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full bg-white shadow-sm border-b border-slate-200/80 ${className}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: MediQueue Logo with Medical Cross Icon */}
          <RouterAwareLink
            to={brandTo}
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 group flex-shrink-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
          >
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white flex items-center justify-center shadow-sm shadow-teal-600/25 group-hover:scale-105 transition-transform duration-200">
              <RiAddFill className="w-6 h-6" />
            </span>
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-tight text-slate-900 leading-none">
                Medi<span className="text-teal-600">Queue</span>
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mt-0.5">
                Clinic &amp; Queue
              </span>
            </div>
          </RouterAwareLink>

          {/* Center: Desktop Role-Based / Public Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1"
          >
            {resolvedLinks.map((link) => (
              <RouterAwareLink
                key={link.path || link.label}
                to={link.path}
                end={Boolean(link.exact)}
                className="px-3.5 py-2 rounded-xl text-sm font-medium text-slate-600 hover:text-teal-700 hover:bg-teal-50/70 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                activeClassName="bg-teal-50 text-teal-700 font-semibold"
              >
                {link.label}
              </RouterAwareLink>
            ))}
          </nav>

          {/* Right: Notifications, User Menu / Auth Actions & Mobile Hamburger */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notification Bell with Unread Count Badge */}
            {(user ||
              resolvedUnreadCount > 0 ||
              notifications.length > 0 ||
              onNotificationClick) && (
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((prev) => !prev);
                    setUserMenuOpen(false);
                    onNotificationClick?.();
                  }}
                  aria-label={`Notifications${
                    resolvedUnreadCount > 0
                      ? ` (${resolvedUnreadCount} unread)`
                      : ''
                  }`}
                  aria-expanded={notifOpen}
                  className="relative p-2 rounded-xl text-slate-600 hover:text-teal-600 hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
                >
                  <RiNotification3Line className="w-5 h-5" />
                  {resolvedUnreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
                      {resolvedUnreadCount > 99 ? '99+' : resolvedUnreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
                      <span className="text-sm font-semibold text-slate-900">
                        Notifications
                      </span>
                      {onMarkAllRead && resolvedUnreadCount > 0 && (
                        <button
                          type="button"
                          onClick={onMarkAllRead}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700 focus:outline-none focus:underline"
                        >
                          <RiCheckDoubleLine className="w-3.5 h-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-slate-500">
                          You&apos;re all caught up! No notifications yet.
                        </div>
                      ) : (
                        notifications.slice(0, 6).map((item, idx) => (
                          <button
                            key={item._id || item.id || idx}
                            type="button"
                            onClick={() => {
                              if (!item.isRead) {
                                onMarkAsRead?.(item._id || item.id);
                              }
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-2.5 ${
                              !item.isRead ? 'bg-teal-50/40' : ''
                            }`}
                          >
                            <span
                              className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${
                                !item.isRead ? 'bg-teal-500' : 'bg-slate-200'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-800 truncate">
                                {item.title || 'Clinic Update'}
                              </p>
                              <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                                {item.message}
                              </p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* User Menu Dropdown OR Guest Sign In / Get Started */}
            {user ? (
              <div className="relative hidden md:block" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen((prev) => !prev);
                    setNotifOpen(false);
                  }}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full border border-slate-200 hover:border-teal-300 hover:bg-teal-50/40 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all"
                >
                  {user.profileImage ? (
                    <img
                      src={user.profileImage}
                      alt={user.name || 'User'}
                      className="w-7 h-7 rounded-full object-cover ring-1 ring-teal-100"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center">
                      {getInitials(user.name)}
                    </span>
                  )}

                  <span className="text-sm font-semibold text-slate-700 max-w-[130px] truncate">
                    {user.name || 'Account'}
                  </span>

                  <FiChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                      userMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {userMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50"
                  >
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {user.name || 'User'}
                      </p>
                      {user.email && (
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {user.email}
                        </p>
                      )}
                      {role && (
                        <span
                          className={`inline-block mt-1.5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full border ${
                            ROLE_BADGE_COLORS[role] ||
                            'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {role}
                        </span>
                      )}
                    </div>

                    <div className="py-1">
                      <RouterAwareLink
                        to={resolvedDashboardPath}
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-teal-50 hover:text-teal-700 transition-colors"
                      >
                        <RiDashboardLine className="w-4 h-4 text-slate-400" />
                        <span>Dashboard</span>
                      </RouterAwareLink>

                      <RouterAwareLink
                        to={resolvedProfilePath}
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-teal-50 hover:text-teal-700 transition-colors"
                      >
                        <RiUserLine className="w-4 h-4 text-slate-400" />
                        <span>Profile</span>
                      </RouterAwareLink>
                    </div>

                    {onLogout && (
                      <div className="pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={handleLogoutClick}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors text-left"
                        >
                          <RiLogoutBoxRLine className="w-4 h-4" />
                          <span>Logout</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <RouterAwareLink
                  to={loginPath}
                  className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:text-teal-700 hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                >
                  Sign In
                </RouterAwareLink>
                <RouterAwareLink
                  to={registerPath}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 shadow-sm shadow-teal-600/20 transition-all focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1"
                >
                  <RiCalendarCheckLine className="w-4 h-4" />
                  <span>Book Visit</span>
                </RouterAwareLink>
              </div>
            )}

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              className="md:hidden inline-flex items-center justify-center p-2 rounded-xl text-slate-600 hover:text-teal-700 hover:bg-teal-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
            >
              {mobileOpen ? (
                <FiX className="w-5 h-5" />
              ) : (
                <FiMenu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-slate-100 px-4 py-4 space-y-2 shadow-lg">
          <nav aria-label="Mobile navigation" className="space-y-1">
            {resolvedLinks.map((link) => (
              <RouterAwareLink
                key={link.path || link.label}
                to={link.path}
                end={Boolean(link.exact)}
                onClick={() => setMobileOpen(false)}
                className="block px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 hover:text-teal-700 hover:bg-teal-50/70 transition-colors"
                activeClassName="bg-teal-50 text-teal-700 font-semibold"
              >
                {link.label}
              </RouterAwareLink>
            ))}
          </nav>

          <div className="pt-3 border-t border-slate-100">
            {user ? (
              <div className="space-y-2">
                <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-50">
                  {user.profileImage ? (
                    <img
                      src={user.profileImage}
                      alt={user.name || 'User'}
                      className="w-9 h-9 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-9 h-9 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center">
                      {getInitials(user.name)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {user.name || 'Account'}
                    </p>
                    {role && (
                      <p className="text-xs text-teal-600 font-medium capitalize">
                        {role}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <RouterAwareLink
                    to={resolvedDashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 transition-colors"
                  >
                    <RiDashboardLine className="w-4 h-4" />
                    <span>Dashboard</span>
                  </RouterAwareLink>

                  <RouterAwareLink
                    to={resolvedProfilePath}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                  >
                    <RiUserLine className="w-4 h-4" />
                    <span>Profile</span>
                  </RouterAwareLink>
                </div>

                {onLogout && (
                  <button
                    type="button"
                    onClick={handleLogoutClick}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-rose-600 border border-rose-200 hover:bg-rose-50 transition-colors"
                  >
                    <RiLogoutBoxRLine className="w-4 h-4" />
                    <span>Logout</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <RouterAwareLink
                  to={loginPath}
                  onClick={() => setMobileOpen(false)}
                  className="text-center px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 transition-colors"
                >
                  Sign In
                </RouterAwareLink>
                <RouterAwareLink
                  to={registerPath}
                  onClick={() => setMobileOpen(false)}
                  className="text-center px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 shadow-sm transition-colors"
                >
                  Register
                </RouterAwareLink>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
