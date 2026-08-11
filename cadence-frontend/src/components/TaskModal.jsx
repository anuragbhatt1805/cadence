import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Sparkles, Plus, Edit2 } from 'lucide-react';

export default function TaskModal({ taskToEdit, onClose, onSaved }) {
  const [mode, setMode] = useState(taskToEdit ? 'manual' : 'ai'); // 'ai' | 'manual'
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState('medium');
  const [aiPrompt, setAiPrompt] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (taskToEdit) {
      setTitle(taskToEdit.title || '');
      setContent(taskToEdit.content || '');
      setDueDate(taskToEdit.due_date ? new Date(taskToEdit.due_date).toISOString().slice(0, 16) : '');
      setPriority(taskToEdit.priority || 'medium');
    }
  }, [taskToEdit]);

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    setLoading(true);
    setError('');

    try {
      if (taskToEdit) {
        await axios.put(`/api/tasks/${taskToEdit.id}`, {
          title,
          content: content || null,
          due_date: dueDate ? new Date(dueDate).toISOString() : null,
          priority,
        });
      } else {
        await axios.post('/api/tasks', {
          title,
          content: content || null,
          due_date: dueDate ? new Date(dueDate).toISOString() : null,
          priority,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save task');
    } finally {
      setLoading(false);
    }
  };

  const handleAiSubmit = async (e) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;

    setLoading(true);
    setError('');

    try {
      await axios.post('/api/tasks/ai', { text: aiPrompt });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'AI Task extraction failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(5, 7, 10, 0.8)',
      backdropFilter: 'blur(10px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '20px'
    }}>
      <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '520px', padding: '28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {taskToEdit ? <Edit2 size={20} color="var(--accent-primary)" /> : <Plus size={20} color="var(--accent-primary)" />}
            {taskToEdit ? 'Edit Task' : 'Create Task'}
          </h3>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        {!taskToEdit && (
          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', background: 'rgba(255,255,255,0.03)', padding: '4px', borderRadius: 'var(--radius-sm)' }}>
            <button
              type="button"
              className={`btn ${mode === 'ai' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1, padding: '8px 12px', fontSize: '0.85rem' }}
              onClick={() => setMode('ai')}
            >
              <Sparkles size={16} />
              <span>AI Freeform</span>
            </button>
            <button
              type="button"
              className={`btn ${mode === 'manual' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1, padding: '8px 12px', fontSize: '0.85rem' }}
              onClick={() => setMode('manual')}
            >
              <span>Manual Form</span>
            </button>
          </div>
        )}

        {error && (
          <div style={{
            background: 'rgba(244, 63, 94, 0.1)',
            border: '1px solid rgba(244, 63, 94, 0.3)',
            color: 'var(--priority-high)',
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.85rem',
            marginBottom: '16px'
          }}>
            {error}
          </div>
        )}

        {mode === 'ai' && !taskToEdit ? (
          <form onSubmit={handleAiSubmit}>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Describe your task naturally
              </label>
              <textarea
                className="input-field"
                rows={4}
                placeholder="e.g. Prepare quarterly report due next Friday 5pm with high priority..."
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                required
                autoFocus
                style={{ resize: 'vertical' }}
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'Processing with AI...' : (
                <>
                  <Sparkles size={16} />
                  <span>Extract & Create Task</span>
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleManualSubmit}>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Title *
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="Task title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Content / Details
              </label>
              <textarea
                className="input-field"
                rows={3}
                placeholder="Additional notes..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                style={{ resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Due Date
                </label>
                <input
                  type="datetime-local"
                  className="input-field"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Priority
                </label>
                <select
                  className="input-field"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'Saving...' : (taskToEdit ? 'Update Task' : 'Create Task')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
