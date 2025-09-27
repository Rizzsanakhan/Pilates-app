import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import './Layout.css';

const Layout: React.FC = () => {
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="layout">
      <nav className="sidebar">
        <div className="logo">
          <h2>Pilates Studio</h2>
        </div>
        <ul className="nav-links">
          <li>
            <Link 
              to="/" 
              className={isActive('/') ? 'active' : ''}
            >
              📊 Dashboard
            </Link>
          </li>
          <li>
            <Link 
              to="/clients" 
              className={isActive('/clients') ? 'active' : ''}
            >
              👥 Client Management
            </Link>
          </li>
          <li>
            <Link 
              to="/classes" 
              className={isActive('/classes') ? 'active' : ''}
            >
              🏃‍♀️ Class Management
            </Link>
          </li>
          <li>
            <Link 
              to="/trainers" 
              className={isActive('/trainers') ? 'active' : ''}
            >
              🧘‍♂️ Trainers
            </Link>
          </li>
        </ul>
      </nav>
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;