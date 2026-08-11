import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  Plus, 
  CheckCircle, 
  Circle, 
  Trash2, 
  Edit3, 
  Clock, 
  Mic, 
  MessageSquare, 
  Calendar,
  LogOut,
  Sparkles,
  Filter
} from 'lucide-react';
import TaskModal from './TaskModal';

export default function TaskDashboard({ user, onLogout, refreshKey }) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState(null);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;

      const res = await axios.get('/api/tasks', { params });
      setTasks(res.data.tasks || []);
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [statusFilter, priorityFilter, refreshKey]);

  const handleToggleComplete = async (taskId, currentStatus) => {
    try {
      if (currentStatus === 'done') {
        await axios.put(`/api/tasks/${taskId}`, { status: 'pending' });
      } else {
        await axios.patch(`/api/tasks/${taskId}/complete`);
      }
      fetchTasks();
    } catch (err) {
      console.error('Failed to toggle task completion:', err);
    }
  };

  const handleDelete = async (taskId) => {
    if (!window.confirm('Are you sure you want to delete this task?')) return;
    try {
      await axios.delete(`/api/tasks/${taskId}`);
      fetchTasks();
    } catch (err) {
      console.error('Failed to delete task:', err);
    }
  };

  const openCreateModal = () => {
    setTaskToEdit(null);
    setIsModalOpen(true);
  };

  const openEditModal = (task) => {
    setTaskToEdit(task);
    setIsModalOpen(true);
  };

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 20px' }}>
      {/* Header Bar */}
      <header style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '36px',
        paddingBottom: '20px',
        borderBottom: '1px solid var(--border-color)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <img 
            src="/cadence-logo.svg" 
            alt="Cadence Logo" 
            style={{ width: '48px', height: '48px', borderRadius: '12px', filter: 'drop-shadow(0 4px 16px var(--accent-glow))' }} 
          />
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: '800' }}>Cadence</h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Logged in as <strong style={{ color: 'var(--text-primary)' }}>@{user.telegram_username}</strong>
            </p>
          </div>
        </div>

        <button onClick={onLogout} className="btn btn-secondary" style={{ fontSize: '0.85rem' }}>
          <LogOut size={16} />
          <span>Logout</span>
        </button>
      </header>

      {/* Control Action Bar */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '16px',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '28px'
      }}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.85rem', marginRight: '4px' }}>
            <Filter size={16} />
            <span>Filter:</span>
          </div>

          <select
            className="input-field"
            style={{ width: 'auto', padding: '8px 14px', fontSize: '0.85rem' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="pending">Pending Tasks</option>
            <option value="done">Completed Tasks</option>
            <option value="all">All Tasks</option>
          </select>

          <select
            className="input-field"
            style={{ width: 'auto', padding: '8px 14px', fontSize: '0.85rem' }}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>
        </div>

        <button onClick={openCreateModal} className="btn btn-primary">
          <Plus size={18} />
          <span>New Task</span>
        </button>
      </div>

      {/* Tasks List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
          <div className="animate-pulse" style={{ fontSize: '1.1rem', fontWeight: '600' }}>Loading your cadence...</div>
        </div>
      ) : tasks.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '60px 20px' }}>
          <Clock size={48} color="var(--text-muted)" style={{ marginBottom: '16px', opacity: 0.5 }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: '600', marginBottom: '6px' }}>No tasks found</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '20px' }}>
            {statusFilter === 'pending' 
              ? 'You have cleared all pending tasks! Voice note Echo on Telegram or add one above.'
              : 'No tasks matching the selected filters.'}
          </p>
          <button onClick={openCreateModal} className="btn btn-primary">
            <Plus size={16} />
            <span>Create your first task</span>
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
          {tasks.map((task) => {
            const isDone = task.status === 'done';
            const priorityClass = `badge-${task.priority || 'medium'}`;

            return (
              <div
                key={task.id}
                className="glass-card animate-fade-in"
                style={{
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  opacity: isDone ? 0.65 : 1,
                  borderLeft: isDone 
                    ? '4px solid var(--text-muted)' 
                    : `4px solid var(--priority-${task.priority || 'medium'})`,
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                      <button
                        onClick={() => handleToggleComplete(task.id, task.status)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                      >
                        {isDone ? (
                          <CheckCircle size={22} color="var(--priority-low)" />
                        ) : (
                          <Circle size={22} color="var(--text-muted)" />
                        )}
                      </button>
                      <h3 style={{
                        fontSize: '1.05rem',
                        fontWeight: '600',
                        textDecoration: isDone ? 'line-through' : 'none',
                        color: isDone ? 'var(--text-muted)' : 'var(--text-primary)',
                        lineHeight: '1.3'
                      }}>
                        {task.title}
                      </h3>
                    </div>

                    <span className={`badge ${priorityClass}`}>
                      {task.priority || 'medium'}
                    </span>
                  </div>

                  {task.content && (
                    <p style={{
                      fontSize: '0.88rem',
                      color: 'var(--text-secondary)',
                      marginBottom: '16px',
                      whiteSpace: 'pre-line',
                      paddingLeft: '32px'
                    }}>
                      {task.content}
                    </p>
                  )}
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: '14px',
                  marginTop: '10px',
                  borderTop: '1px solid var(--border-color)',
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {task.due_date && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar size={14} />
                        <span>{new Date(task.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title={`Source: ${task.source}`}>
                      {task.source === 'voice' ? <Mic size={14} color="var(--accent-secondary)" /> : <MessageSquare size={14} />}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      onClick={() => openEditModal(task)}
                      style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      onClick={() => handleDelete(task.id)}
                      style={{ background: 'none', border: 'none', color: 'var(--priority-high)', cursor: 'pointer', padding: '4px' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Creation & Edit Modal */}
      {isModalOpen && (
        <TaskModal
          taskToEdit={taskToEdit}
          onClose={() => setIsModalOpen(false)}
          onSaved={fetchTasks}
        />
      )}
    </div>
  );
}
