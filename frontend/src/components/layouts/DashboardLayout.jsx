import React, { useState, useRef, useEffect } from 'react';
import { Link, Outlet, useInRouterContext } from 'react-router-dom';
import { FiMenu } from 'react-icons/fi';
import {
  RiNotification3Line,
  RiCheckDoubleLine,
  RiDashboardLine,
  RiUserLine,
  RiLogoutBoxRLine,
  RiArrowDownSLine,
} from 'react-icons/ri';
import Sidebar from '../common/Sidebar';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const DashboardLayout = ({
  menuItems = [],
  user = null,
  onLogout,
  title = '',
  subtitle = '',
  header = null,
  headerActions = null,
  showTopBar = true,
  unreadCount = 0,
  notifications = [],
  onNotificationClick,
  onMarkAsRead,
  onMarkAllRead,
  activePath = null,
  brandTo = '/',
  profilePath = null,
  dashboardPath = null,
  children,
  className = '',
}) => {
  const inRouter = useInRouterContext();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const role = user?.role?.toLowerCase();
  const resolvedProfilePath =
    profilePath || (role ? `/${role}/profile` : '/profile');
  const resolvedDashboardPath =
    dashboardPath || (role ? `/${role}/dashboard` : '/dashboard');

  const computedUnread =
    typeof unreadCount === 'number'
      ? unreadCount
      : notifications.filter((item) => !item.isRead).length;

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const renderLink = (to, linkClass, linkChildren, onClick) => {
    if (inRouter) {
      return (
        <Link to={to} className={linkClass} onClick={onClick}>
          {linkChildren}
        </Link>
      );
    }
    return (
      <a href={to} className={linkClass} onClick={onClick}>
        {linkChildren}
      </a>
    );
  };

  const mainContent = children ?? (inRouter ? <Outlet /> : null);

  return (
    <div className={`min-h-screen bg-slate-50 flex ${className}`}>
      {/* Persistent Desktop / Collapsible Mobile Sidebar */}
      <Sidebar
        menuItems={menuItems}
        user={user}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        activePath={activePath}
        onLogout={onLogout}
        brandTo={brandTo}
      />

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {showTopBar && (
          <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            {/* Left: Mobile Sidebar Toggle + Compact Title */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation sidebar"
                className="lg:hidden p-2 -ml-2 rounded-xl text-slate-600 hover:text-teal-600 hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
              >
                <FiMenu className="w-5 h-5" />
              </button>

              {title && (
                <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {title}
                </h1>
              )}
            </div>

            {/* Right: Notification Bell & User Quick Menu */}
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    if (onNotificationClick && notifications.length === 0) {
                      onNotificationClick();
                      return;
                    }
                    setNotifOpen((prev) => !prev);
                    setProfileOpen(false);
                    onNotificationClick?.();
                  }}
                  aria-label={`Notifications${computedUnread > 0 ? ` (${computedUnread} unread)` : ''}`}
                  className="relative p-2 rounded-xl text-slate-600 hover:text-teal-600 hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
                >
                  <RiNotification3Line className="w-5 h-5" />
                  {computedUnread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                      {computedUnread > 99 ? '99+' : computedUnread}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                      <span className="text-sm font-semibold text-slate-900">
                        Notifications
                      </span>
                      {onMarkAllRead && computedUnread > 0 && (
                        <button
                          type="button"
                          onClick={onMarkAllRead}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700"
                        >
                          <RiCheckDoubleLine className="w-3.5 h-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-slate-500">
                          No recent notifications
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
                                {item.title}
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

              {user && (
                <div className="relative" ref={profileRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen((prev) => !prev);
                      setNotifOpen(false);
                    }}
                    className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-full border border-slate-200 hover:border-teal-300 hover:bg-teal-50/40 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all"
                  >
                    {user.profileImage ? (
                      <img
                        src={user.profileImage}
                        alt={user.name || 'User'}
                        className="w-7 h-7 rounded-full object-cover"
                      />
                    ) : (
                      <span className="w-7 h-7 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center">
                        {getInitials(user.name)}
                      </span>
                    )}
                    <span className="hidden sm:inline text-xs font-semibold text-slate-700 max-w-[120px] truncate">
                      {user.name || 'Account'}
                    </span>
                    <RiArrowDownSLine className="w-4 h-4 text-slate-400" />
                  </button>

                  {profileOpen && (
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 z-50">
                      {renderLink(
                        resolvedDashboardPath,
                        'flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-teal-50 hover:text-teal-700',
                        <>
                          <RiDashboardLine className="w-4 h-4 text-slate-400" />
                          Dashboard
                        </>,
                        () => setProfileOpen(false)
                      )}
                      {renderLink(
                        resolvedProfilePath,
                        'flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-teal-50 hover:text-teal-700',
                        <>
                          <RiUserLine className="w-4 h-4 text-slate-400" />
                          Profile
                        </>,
                        () => setProfileOpen(false)
                      )}
                      {onLogout && (
                        <div className="border-t border-slate-100 mt-1 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setProfileOpen(false);
                              onLogout();
                            }}
                            className="w-full flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
                          >
                            <RiLogoutBoxRLine className="w-4 h-4" />
                            Sign out
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>
        )}

        {/* Main Content Container */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Optional Custom or Structured Page Header */}
          {header ? (
            <div className="mb-6">{header}</div>
          ) : (
            (subtitle || headerActions) && (
              <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="min-w-0">
                  {title && !showTopBar && (
                    <h1 className="text-2xl font-bold text-slate-900 truncate">
                      {title}
                    </h1>
                  )}
                  {subtitle && (
                    <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>
                  )}
                </div>
                {headerActions && (
                  <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
                    {headerActions}
                  </div>
                )}
              </div>
            )
          )}

          {mainContent}
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
