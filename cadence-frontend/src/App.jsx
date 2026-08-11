import React, { useState, useEffect } from 'react';
import axios from 'axios';
import LoginModal from './components/LoginModal';
import TaskDashboard from './components/TaskDashboard';
import NotificationFeed from './components/NotificationFeed';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [taskRefreshKey, setTaskRefreshKey] = useState(0);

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
          <TaskDashboard user={user} onLogout={handleLogout} refreshKey={taskRefreshKey} />
          <NotificationFeed user={user} onTaskEvent={() => setTaskRefreshKey((k) => k + 1)} />
        </>
      )}
    </div>
  );
}
