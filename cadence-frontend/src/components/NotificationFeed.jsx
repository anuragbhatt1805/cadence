import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, AlertTriangle, RefreshCw, X } from 'lucide-react';

export default function NotificationFeed({ user, onTaskEvent }) {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    if (!user) return;

    const eventSource = new EventSource('/api/sse', { withCredentials: true });

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'connected') return;

        addToast(data);
        if (onTaskEvent) onTaskEvent(data);
      } catch (err) {
        console.error('Error parsing SSE event:', err);
      }
    };

    eventSource.onerror = (err) => {
      if (eventSource.readyState === EventSource.CLOSED) {
        console.warn('[SSE] EventSource closed permanently. User may need to re-authenticate.');
      } else {
        console.error('[SSE] Connection error, retrying...', err);
      }
    };

    return () => {
      eventSource.close();
    };
  }, [user]);

  const addToast = (eventData) => {
    const id = Date.now() + Math.random();
    const toast = { id, data: eventData };
    setToasts((prev) => [toast, ...prev].slice(0, 5)); // Keep max 5 toasts

    // Auto dismiss after 6 seconds
    setTimeout(() => {
      removeToast(id);
    }, 6000);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div style={{
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      zIndex: 2000,
      maxWidth: '380px',
      width: '100%'
    }}>
      {toasts.map(({ id, data }) => (
        <div
          key={id}
          className="glass-card animate-fade-in"
          style={{
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
            borderLeft: data.type === 'due_reminder' 
              ? '4px solid var(--priority-high)' 
              : (data.type === 'priority_changed' ? '4px solid var(--priority-medium)' : '4px solid var(--accent-primary)'),
            boxShadow: '0 8px 24px rgba(0,0,0,0.5)'
          }}
        >
          <div style={{ marginTop: '2px' }}>
            {data.type === 'due_reminder' && <AlertTriangle size={18} color="var(--priority-high)" />}
            {data.type === 'task_completed' && <CheckCircle2 size={18} color="var(--priority-low)" />}
            {data.type === 'priority_changed' && <RefreshCw size={18} color="var(--priority-medium)" />}
            {data.type !== 'due_reminder' && data.type !== 'task_completed' && data.type !== 'priority_changed' && (
              <Bell size={18} color="var(--accent-primary)" />
            )}
          </div>

          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.85rem', fontWeight: '700', textTransform: 'capitalize' }}>
              {data.type.replace('_', ' ')}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {data.payload?.text || data.payload?.task?.title || 'Notification received'}
            </div>
          </div>

          <button
            onClick={() => removeToast(id)}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
