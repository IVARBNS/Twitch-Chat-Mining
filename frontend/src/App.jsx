import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Dashboard from './components/Dashboard';
import LatencyAnalysis from './components/LatencyAnalysis';
import UserAnalytics from './components/UserAnalytics';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/latency" element={<LatencyAnalysis />} />
          <Route path="/users" element={<UserAnalytics />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
