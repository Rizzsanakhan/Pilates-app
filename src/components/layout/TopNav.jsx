import React from 'react';
import { useAuth } from '../../hooks/useAuth';

export function TopNav() {
  const { user, logout } = useAuth();
  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center px-4 justify-between shadow-sm">
      <div className="font-medium text-gray-700">{user ? `Welcome, ${user.firstName}` : 'Welcome'}</div>
      <div className="flex items-center gap-3">
        {user && (
          <button
            onClick={logout}
            className="text-sm px-3 py-1.5 rounded bg-gray-800 text-white hover:bg-gray-700"
          >Logout</button>
        )}
      </div>
    </header>
  );
}

export default TopNav;
