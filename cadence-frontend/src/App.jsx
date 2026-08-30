import React, { useState, useEffect } from 'react';
import axios from 'axios';
import LoginModal from './components/LoginModal';
import TaskDashboard from './components/TaskDashboard';
import NotificationFeed from './components/NotificationFeed';
import TimesheetView from './components/TimesheetView';
import ApprovalsPanel from './components/ApprovalsPanel';
import AdminPanel from './components/AdminPanel';
import SmartInput from './components/SmartInput';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [taskRefreshKey, setTaskRefreshKey] = useState(0);
  const [view, setView] = useState('tasks');
  const [smartInputOpen, setSmartInputOpen] = useState(false);

  const checkAuth = async () => {
    try {
      const res = await axios.get('/api/auth/me');
      setUser(res.data.user);
    } catch (err) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();
  }, []);

  const handleLogout = async () => {
    try {
      await axios.post('/api/auth/logout');
      setUser(null);
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text-muted)'
      }}>
        <div className="animate-pulse" style={{ fontSize: '1.2rem', fontWeight: '600' }}>
          Initializing Cadence Workspace...
        </div>
      </div>
    );
  }

  return (
    <div>
      {!user ? (
        <LoginModal onLoginSuccess={(u) => setUser(u)} />
      ) : (
        <>
          <nav className="app-nav">
            <button className={view === 'tasks' ? 'active' : ''} onClick={() => setView('tasks')}>Tasks</button>
            <button className={view === 'timesheet' ? 'active' : ''} onClick={() => setView('timesheet')}>Timesheet</button>
            <button className={view === 'approvals' ? 'active' : ''} onClick={() => setView('approvals')}>Approvals</button>
            <button className={view === 'admin' ? 'active' : ''} onClick={() => setView('admin')}>Admin</button>
            <button className="nav-input" onClick={() => setSmartInputOpen(true)}>+ Smart input</button>
          </nav>
          {view === 'tasks' && <TaskDashboard user={user} onLogout={handleLogout} refreshKey={taskRefreshKey} />}
          {view === 'timesheet' && <TimesheetView onBack={() => setView('tasks')} />}
          {view === 'approvals' && <ApprovalsPanel onBack={() => setView('tasks')} onChanged={() => setTaskRefreshKey((key) => key + 1)} />}
          {view === 'admin' && <AdminPanel onBack={() => setView('tasks')} />}
          {smartInputOpen && <SmartInput onClose={() => setSmartInputOpen(false)} onSubmitted={() => setView('approvals')} />}
          <NotificationFeed user={user} onTaskEvent={() => setTaskRefreshKey((k) => k + 1)} />
        </>
      )}
    </div>
  );
}
