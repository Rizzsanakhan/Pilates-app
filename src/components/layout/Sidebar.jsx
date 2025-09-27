import React from 'react';
import { NavLink } from 'react-router-dom';

const navItems = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/clients', label: 'Clients' },
  { to: '/classes', label: 'Classes' },
  { to: '/trainer', label: 'Trainer' }
];

export function Sidebar() {
  return (
    <aside className="w-56 bg-gray-900 text-gray-100 flex flex-col h-screen sticky top-0">
      <div className="px-4 py-5 text-lg font-semibold tracking-wide border-b border-gray-800">Pilates Studio</div>
      <nav className="flex-1 overflow-y-auto py-4">
        <ul className="space-y-1">
          {navItems.map(item => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) => `block px-4 py-2 text-sm rounded-r-full transition-colors ${isActive ? 'bg-gray-800 text-white' : 'text-gray-300 hover:bg-gray-800 hover:text-white'}`}
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="p-4 border-t border-gray-800 text-xs text-gray-500">© {new Date().getFullYear()} Studio</div>
    </aside>
  );
}

export default Sidebar;
