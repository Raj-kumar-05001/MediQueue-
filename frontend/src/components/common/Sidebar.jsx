import React, { useEffect } from 'react';
import { Link, NavLink, useInRouterContext } from 'react-router-dom';
import {
  RiAddFill,
  RiCloseLine,
  RiLogoutBoxRLine,
} from 'react-icons/ri';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';

const ROLE_BADGE_STYLES = {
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

function renderIcon(icon, className) {
  if (!icon) return null;
  if (React.isValidElement(icon)) {
    return React.cloneElement(icon, {
      className: `${className} ${icon.props.className || ''}`.trim(),
    });
  }
  const IconComp = icon;
  return <IconComp className={className} />;
}

function SidebarLink({
  item,
  activePath,
  collapsed,
  onClick,
}) {
  const inRouter = useInRouterContext();
  const baseClass =
    'group relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-teal-500/40';

  const content = (isActive) => (
    <>
      {renderIcon(
        item.icon,
        `w-5 h-5 flex-shrink-0 transition-colors duration-200 ${
          isActive
            ? 'text-white'
            : 'text-slate-400 group-hover:text-teal-600'
        }`
      )}

      {!collapsed && (
        <span className="flex-1 truncate">{item.label}</span>
      )}

      {!collapsed &&
        item.badge !== undefined &&
        item.badge !== null &&
        item.badge !== false && (
          <span
            className={`px-2 py-0.5 text-xs font-semibold rounded-full transition-colors ${
              isActive
                ? 'bg-white/20 text-white'
                : 'bg-teal-50 text-teal-700 border border-teal-100'
            }`}
          >
            {item.badge}
          </span>
        )}

      {collapsed &&
        item.badge !== undefined &&
        item.badge !== null &&
        Number(item.badge) > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
        )}
    </>
  );

  if (inRouter && !activePath) {
    return (
      <NavLink
        to={item.path}
        end={item.exact}
        title={collapsed ? item.label : undefined}
        onClick={() => onClick?.(item)}
        className={({ isActive }) =>
          `${baseClass} ${collapsed ? 'justify-center px-2.5' : ''} ${
            isActive
              ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/25'
              : 'text-slate-600 hover:bg-teal-50/70 hover:text-teal-700'
          }`
        }
      >
        {({ isActive }) => content(isActive)}
      </NavLink>
    );
  }

  const resolvedPathname =
    activePath ||
    (typeof window !== 'undefined' ? window.location?.pathname : '');
  const isActive = resolvedPathname === item.path;

  if (inRouter) {
    return (
      <Link
        to={item.path}
        title={collapsed ? item.label : undefined}
        onClick={() => onClick?.(item)}
        className={`${baseClass} ${collapsed ? 'justify-center px-2.5' : ''} ${
          isActive
            ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/25'
            : 'text-slate-600 hover:bg-teal-50/70 hover:text-teal-700'
        }`}
      >
        {content(isActive)}
      </Link>
    );
  }

  return (
    <a
      href={item.path}
      title={collapsed ? item.label : undefined}
      onClick={() => onClick?.(item)}
      className={`${baseClass} ${collapsed ? 'justify-center px-2.5' : ''} ${
        isActive
          ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/25'
          : 'text-slate-600 hover:bg-teal-50/70 hover:text-teal-700'
      }`}
    >
      {content(isActive)}
    </a>
  );
}

const Sidebar = ({
  menuItems = [],
  user = null,
  isOpen = false,
  onClose,
  collapsed = false,
  onToggleCollapse,
  activePath = null,
  onItemClick,
  onLogout,
  brandTo = '/',
  className = '',
}) => {
  const inRouter = useInRouterContext();

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const role = user?.role?.toLowerCase() || 'patient';
  const roleBadgeClass =
    ROLE_BADGE_STYLES[role] || 'bg-slate-100 text-slate-700 border-slate-200';

  const handleLinkClick = (item) => {
    onItemClick?.(item);
    onClose?.();
  };

  const brandNode = (
    <div
      className={`flex items-center ${
        collapsed ? 'justify-center' : 'justify-between'
      } h-16 px-4 border-b border-slate-100 flex-shrink-0`}
    >
      {inRouter ? (
        <Link
          to={brandTo}
          className="flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-teal-500 rounded-lg"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white flex items-center justify-center shadow-sm shadow-teal-600/20 flex-shrink-0">
            <RiAddFill className="w-5 h-5" />
          </span>
          {!collapsed && (
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Medi<span className="text-teal-600">Queue</span>
            </span>
          )}
        </Link>
      ) : (
        <a
          href={brandTo}
          className="flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-teal-500 rounded-lg"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white flex items-center justify-center shadow-sm shadow-teal-600/20 flex-shrink-0">
            <RiAddFill className="w-5 h-5" />
          </span>
          {!collapsed && (
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Medi<span className="text-teal-600">Queue</span>
            </span>
          )}
        </a>
      )}

      {/* Mobile close button */}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
        >
          <RiCloseLine className="w-5 h-5" />
        </button>
      )}

      {/* Optional desktop collapse toggle */}
      {onToggleCollapse && !collapsed && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar"
          className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
        >
          <FiChevronLeft className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
          isOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Sidebar Drawer / Panel */}
      <aside
        aria-label="Dashboard sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-white border-r border-slate-200/80 shadow-xl lg:shadow-none lg:static transition-all duration-300 ease-in-out ${
          collapsed ? 'w-20' : 'w-64 sm:w-72 lg:w-64'
        } ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${className}`}
      >
        {brandNode}

        {collapsed && onToggleCollapse && (
          <div className="hidden lg:flex justify-center py-2 border-b border-slate-100">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
            >
              <FiChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* User Info Card at Top */}
        {user && (
          <div
            className={`px-4 py-4 border-b border-slate-100 bg-slate-50/50 transition-all ${
              collapsed ? 'flex justify-center px-2' : ''
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {user.profileImage ? (
                <img
                  src={user.profileImage}
                  alt={user.name || 'User'}
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-teal-100 flex-shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-500 to-teal-700 text-white font-bold text-sm flex items-center justify-center flex-shrink-0 shadow-sm">
                  {getInitials(user.name)}
                </div>
              )}

              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {user.name || 'Staff Member'}
                  </p>
                  {user.email && (
                    <p className="text-xs text-slate-500 truncate">
                      {user.email}
                    </p>
                  )}
                  <span
                    className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded-full border capitalize ${roleBadgeClass}`}
                  >
                    {role}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Navigation Menu Items */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {menuItems.map((item, idx) => (
            <SidebarLink
              key={item.path || item.label || idx}
              item={item}
              activePath={activePath}
              collapsed={collapsed}
              onClick={handleLinkClick}
            />
          ))}
        </nav>

        {/* Optional Logout Action Footer */}
        {onLogout && (
          <div className="p-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onLogout}
              title={collapsed ? 'Sign out' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-500/30 transition-colors ${
                collapsed ? 'justify-center px-2.5' : ''
              }`}
            >
              <RiLogoutBoxRLine className="w-5 h-5 flex-shrink-0" />
              {!collapsed && <span>Sign Out</span>}
            </button>
          </div>
        )}
      </aside>
    </>
  );
};

export default Sidebar;
