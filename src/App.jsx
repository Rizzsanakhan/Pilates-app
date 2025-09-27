import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import LoginPage from './pages/Login/LoginPage';
import MainLayout from './components/layout/MainLayout';
import DashboardPage from './pages/Dashboard';
import ClientManagementPage from './pages/ClientManagement';
import ClassManagementPage from './pages/ClassManagement';
import TrainerPage from './pages/TrainerPage';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-6 text-sm text-gray-500">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

// Placeholder 404 component could be extracted later if needed

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/*"
            element={
              <Protected>
                <MainLayout>
                  <Routes>
                    <Route path="dashboard" element={<DashboardPage />} />
                    <Route path="clients" element={<ClientManagementPage />} />
                    <Route path="classes" element={<ClassManagementPage />} />
                    <Route path="trainer" element={<TrainerPage />} />
                    <Route path="" element={<Navigate to="dashboard" replace />} />
                    <Route path="*" element={<div>Not Found</div>} />
                  </Routes>
                </MainLayout>
              </Protected>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
