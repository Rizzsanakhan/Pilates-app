import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Dashboard from './components/pages/Dashboard';
import ClientManagement from './components/pages/ClientManagement';
import ClassManagement from './components/pages/ClassManagement';
import TrainerPage from './components/pages/TrainerPage';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="clients" element={<ClientManagement />} />
            <Route path="classes" element={<ClassManagement />} />
            <Route path="trainers" element={<TrainerPage />} />
          </Route>
        </Routes>
      </div>
    </Router>
  );
}

export default App;
