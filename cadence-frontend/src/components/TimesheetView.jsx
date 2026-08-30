import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { ChevronLeft, ChevronRight, Clock3, Plus, Trash2, X } from 'lucide-react';

function monthValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatMinutes(minutes) {
  const value = Number(minutes) || 0;
  return `${Math.floor(value / 60)}h ${String(value % 60).padStart(2, '0')}m`;
}

function daysInMonth(month) {
  const [year, monthNumber] = month.split('-').map(Number);
  const total = new Date(year, monthNumber, 0).getDate();
  return Array.from({ length: total }, (_, index) => new Date(year, monthNumber - 1, index + 1));
}

export default function TimesheetView({ onBack }) {
  const [month, setMonth] = useState(monthValue(new Date()));
  const [entries, setEntries] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [summary, setSummary] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [form, setForm] = useState({ title: '', description: '', entry_date: '', category_id: '', minutes: 60 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [entryResponse, categoryResponse, summaryResponse] = await Promise.all([
        axios.get('/api/timesheet/entries', { params: { month } }),
        axios.get('/api/categories'),
        axios.get('/api/timesheet/summary', { params: { month } }),
      ]);
      setEntries(entryResponse.data.entries || []);
      setCategories(categoryResponse.data.categories || []);
      setSelectedCategories((current) => current.length ? current.filter((id) => categoryResponse.data.categories?.some((category) => category.id === id)) : (categoryResponse.data.categories || []).map((category) => category.id));
      setSummary(summaryResponse.data);
      setForm((current) => ({ ...current, category_id: current.category_id || categoryResponse.data.categories?.[0]?.id || '' }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load().catch((error) => console.error('Failed to load timesheet:', error)); }, [month]);

  const entriesByDate = useMemo(() => entries.reduce((result, entry) => {
    const key = String(entry.entry_date).slice(0, 10);
    result[key] = [...(result[key] || []), entry];
    return result;
  }, {}), [entries]);

  const dayTotals = useMemo(() => (summary?.by_day || []).reduce((result, item) => {
    result[String(item.entry_date).slice(0, 10)] = Number(item.minutes);
    return result;
  }, {}), [summary]);

  const monthTotal = (summary?.by_day || []).reduce((total, item) => total + Number(item.minutes), 0);
  const moveMonth = (offset) => {
    const [year, monthNumber] = month.split('-').map(Number);
    setMonth(monthValue(new Date(year, monthNumber - 1 + offset, 1)));
  };

  const openDay = (date) => {
    const key = date.toISOString().slice(0, 10);
    setSelectedDate(key);
    setForm((current) => ({ ...current, entry_date: key }));
  };

  const saveEntry = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await axios.post('/api/timesheet/entries', { ...form, minutes: Number(form.minutes) });
      await load();
      setForm((current) => ({ ...current, title: '', description: '', minutes: 60 }));
    } finally { setSaving(false); }
  };

  const deleteEntry = async (id) => {
    await axios.delete(`/api/timesheet/entries/${id}`);
    await load();
  };

  const exportMonth = async () => {
    const response = await axios.post('/api/timesheet/export', { month, categories: selectedCategories }, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a'); link.href = url; link.download = `cadence-timesheet-${month}.xlsx`; link.click(); URL.revokeObjectURL(url);
  };

  return (
    <main className="timesheet-page">
      <div className="page-heading">
        <div>
          <button className="text-button" onClick={onBack}>Back to dashboard</button>
          <h1>Timesheet</h1>
          <p>Build your month from task work, meetings, and everything in between.</p>
        </div>
        <div className="month-controls">
          <label className="checkbox-line"><input type="checkbox" checked={selectedCategories.length === categories.length && categories.length > 0} onChange={(event) => setSelectedCategories(event.target.checked ? categories.map((category) => category.id) : [])} /> All categories</label>
          <button className="btn btn-secondary" onClick={() => exportMonth().catch((error) => console.error('Export failed:', error))}>Export XLSX</button>
          <button className="icon-button" onClick={() => moveMonth(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
          <strong>{new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
          <button className="icon-button" onClick={() => moveMonth(1)} aria-label="Next month"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="category-filter">{categories.map((category) => <label className="checkbox-line" key={category.id}><input type="checkbox" checked={selectedCategories.includes(category.id)} onChange={(event) => setSelectedCategories((current) => event.target.checked ? [...current, category.id] : current.filter((id) => id !== category.id))} /> {category.name}</label>)}</div>

      <section className="timesheet-stats">
        <div className="stat-card"><span>Month total</span><strong>{formatMinutes(monthTotal)}</strong></div>
        <div className="stat-card"><span>Equivalent days</span><strong>{(monthTotal / 480).toFixed(1)}</strong></div>
        <div className="stat-card"><span>Equivalent weeks</span><strong>{(monthTotal / 2400).toFixed(1)}</strong></div>
      </section>

      {loading ? <div className="empty-state">Loading your month...</div> : (
        <section className="calendar-grid">
          {daysInMonth(month).map((date) => {
            const key = date.toISOString().slice(0, 10);
            const dayEntries = entriesByDate[key] || [];
            const total = dayTotals[key] || 0;
            const weekend = [0, 6].includes(date.getDay());
            return (
              <button key={key} className={`calendar-day ${weekend ? 'weekend' : ''} ${selectedDate === key ? 'selected' : ''}`} onClick={() => openDay(date)}>
                <div className="calendar-day-head"><strong>{date.getDate()}</strong><span>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span></div>
                <div className="calendar-day-total">{formatMinutes(total)}</div>
                <div className="calendar-day-entries">
                  {dayEntries.slice(0, 3).map((entry) => <span key={entry.id}>{entry.title}</span>)}
                  {dayEntries.length > 3 && <small>+{dayEntries.length - 3} more</small>}
                </div>
              </button>
            );
          })}
        </section>
      )}

      <section className="timesheet-rollups">
        <div className="section-title"><div><span className="eyebrow">Breakdown</span><h2>Where the month went</h2></div><Clock3 size={20} /></div>
        <div className="rollup-list">
          {(summary?.by_category || []).map((item) => <div className="rollup-row" key={item.category_id}><span>{item.category_name}</span><strong>{formatMinutes(item.minutes)}</strong></div>)}
          {!summary?.by_category?.length && <span className="muted">No logged time this month.</span>}
        </div>
      </section>

      {selectedDate && (
        <div className="drawer-backdrop" onClick={() => setSelectedDate(null)}>
          <aside className="day-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="drawer-heading"><div><span className="eyebrow">Day editor</span><h2>{selectedDate}</h2></div><button className="icon-button" onClick={() => setSelectedDate(null)}><X size={18} /></button></div>
            <div className="drawer-entries">
              {(entriesByDate[selectedDate] || []).map((entry) => <div className="entry-row" key={entry.id}><div><strong>{entry.title}</strong><small>{entry.project_name || entry.category_name} · {formatMinutes(entry.minutes)}</small></div><button className="icon-button danger" onClick={() => deleteEntry(entry.id)}><Trash2 size={15} /></button></div>)}
              {!(entriesByDate[selectedDate] || []).length && <span className="muted">No entries yet.</span>}
            </div>
            <form onSubmit={saveEntry} className="entry-form">
              <label>Title<input className="input-field" required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Client meeting" /></label>
              <label>Category<select className="input-field" required value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              <label>Minutes<input className="input-field" type="number" min="15" step="15" required value={form.minutes} onChange={(event) => setForm({ ...form, minutes: event.target.value })} /></label>
              <label>Description<textarea className="input-field" rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What did you work on?" /></label>
              <button className="btn btn-primary" disabled={saving}><Plus size={16} />{saving ? 'Adding...' : 'Add entry'}</button>
            </form>
          </aside>
        </div>
      )}
    </main>
  );
}
