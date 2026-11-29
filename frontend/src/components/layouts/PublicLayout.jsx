import React from 'react';
import { Outlet, useInRouterContext } from 'react-router-dom';
import Navbar from '../common/Navbar';
import Footer from '../common/Footer';

const PublicLayout = ({
  user = null,
  navLinks = null,
  unreadCount = 0,
  notifications = [],
  onLogout,
  onNotificationClick,
  onMarkAsRead,
  onMarkAllRead,
  footerLinks,
  supportEmail,
  supportPhone,
  showFooter = true,
  contained = false,
  children,
  className = '',
  mainClassName = '',
}) => {
  const inRouter = useInRouterContext();
  const content = children ?? (inRouter ? <Outlet /> : null);

  return (
    <div className={`min-h-screen flex flex-col bg-slate-50 ${className}`}>
      <Navbar
        user={user}
        navLinks={navLinks}
        unreadCount={unreadCount}
        notifications={notifications}
        onLogout={onLogout}
        onNotificationClick={onNotificationClick}
        onMarkAsRead={onMarkAsRead}
        onMarkAllRead={onMarkAllRead}
      />

      <main
        className={`flex-1 w-full ${
          contained ? 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8' : ''
        } ${mainClassName}`}
      >
        {content}
      </main>

      {showFooter && (
        <Footer
          links={footerLinks}
          supportEmail={supportEmail}
          supportPhone={supportPhone}
        />
      )}
    </div>
  );
};

export default PublicLayout;
