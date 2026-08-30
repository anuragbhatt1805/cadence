import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { ArrowLeft, CheckCircle2, Plus, Save } from 'lucide-react';

export default function AdminPanel({ onBack }) {
  const [profile, setProfile] = useState({ display_name: '', timezone: 'UTC' });
  const [work, setWork] = useState({ hours_per_day: 8, rounding_minutes: 15, working_days: [1, 2, 3, 4, 5] });
  const [llm, setLlm] = useState({ provider: 'ollama', model: 'ornith:9b', base_url: 'http://host.docker.internal:11434' });
  const [categories, setCategories] = useState([]);
  const [jira, setJira] = useState({ site_url: '', email: '', sync_time: '09:00', sync_enabled: false, allow_comment_push: false });
  const [jiraToken, setJiraToken] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    const [profileResponse, workResponse, llmResponse, categoryResponse, jiraResponse] = await Promise.all([
      axios.get('/api/settings/profile'), axios.get('/api/settings/work'), axios.get('/api/settings/llm'), axios.get('/api/categories'), axios.get('/api/jira/connection'),
    ]);
    setProfile(profileResponse.data.profile); setWork(workResponse.data.work); setLlm(llmResponse.data.llm); setCategories(categoryResponse.data.categories); setJira(jiraResponse.data.connection || { site_url: '', email: '', sync_time: '09:00', sync_enabled: false, allow_comment_push: false });
  };
  useEffect(() => { load().catch((error) => console.error('Failed to load settings:', error)); }, []);

  const save = async (event) => {
    event.preventDefault(); setMessage('');
    await Promise.all([axios.put('/api/settings/profile', profile), axios.put('/api/settings/work', work), axios.put('/api/settings/llm', llm)]);
    setMessage('Settings saved.');
  };
  const testLlm = async () => { const response = await axios.post('/api/settings/llm/test', llm); setMessage(response.data.message); };
  const addCategory = async () => { if (!newCategory.trim()) return; await axios.post('/api/categories', { name: newCategory.trim() }); setNewCategory(''); await load(); };
  const testJira = async () => { const response = await axios.post('/api/jira/test', { site_url: jira.site_url, email: jira.email, api_token: jiraToken }); setMessage(response.data.valid ? 'Jira connection verified.' : 'Jira connection failed.'); };
  const saveJira = async () => { await axios.put('/api/jira/connection', { ...jira, api_token: jiraToken, keep_token: !jiraToken }); setJiraToken(''); setMessage('Jira settings saved.'); };

  return <main className="admin-page"><button className="text-button" onClick={onBack}><ArrowLeft size={15} /> Back to dashboard</button><div className="page-heading"><div><span className="eyebrow">Workspace settings</span><h1>Admin panel</h1><p>Shape how Cadence understands and reports your work.</p></div></div>
     {message && <div className="saved-message"><CheckCircle2 size={16} /> {message}</div>}<p className="muted">Jira is optional and under active development; it may fail against live Atlassian setups and does not affect core task management.</p>
    <form onSubmit={save} className="settings-grid">
      <section className="settings-card"><span className="eyebrow">Profile</span><h2>Identity & calendar</h2><label>Name<input className="input-field" value={profile.display_name || ''} onChange={(event) => setProfile({ ...profile, display_name: event.target.value })} /></label><label>Timezone<input className="input-field" value={profile.timezone || ''} onChange={(event) => setProfile({ ...profile, timezone: event.target.value })} /></label></section>
      <section className="settings-card"><span className="eyebrow">Work rhythm</span><h2>Time defaults</h2><label>Hours per day<input className="input-field" type="number" min="1" max="24" step=".25" value={work.hours_per_day} onChange={(event) => setWork({ ...work, hours_per_day: event.target.value })} /></label><label>Round entries to<select className="input-field" value={work.rounding_minutes} onChange={(event) => setWork({ ...work, rounding_minutes: Number(event.target.value) })}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option></select></label></section>
      <section className="settings-card"><span className="eyebrow">Intelligence</span><h2>LLM provider</h2><label>Provider<select className="input-field" value={llm.provider} onChange={(event) => setLlm({ ...llm, provider: event.target.value })}><option value="ollama">Local Ollama</option><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option></select></label><label>Model<input className="input-field" value={llm.model || ''} onChange={(event) => setLlm({ ...llm, model: event.target.value })} /></label><label>Base URL<input className="input-field" value={llm.base_url || ''} onChange={(event) => setLlm({ ...llm, base_url: event.target.value })} /></label><label>API key<input className="input-field" type="password" placeholder={llm.has_api_key ? 'Stored securely' : 'Only required for cloud providers'} onChange={(event) => setLlm({ ...llm, api_key: event.target.value })} /></label><button type="button" className="btn btn-secondary" onClick={() => testLlm().catch((error) => setMessage(error.response?.data?.message || 'Connection failed'))}>Test connection</button></section>
      <section className="settings-card"><span className="eyebrow">Taxonomy</span><h2>Categories</h2><div className="category-list">{categories.map((category) => <span className="category-pill" key={category.id}>{category.name}</span>)}</div><div className="inline-form"><input className="input-field" value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="Add category" /><button type="button" className="icon-button" onClick={addCategory}><Plus size={16} /></button></div></section>
      <section className="settings-card"><span className="eyebrow">Jira Cloud</span><h2>One-way issue import</h2><label>Site URL<input className="input-field" value={jira.site_url || ''} onChange={(event) => setJira({ ...jira, site_url: event.target.value })} placeholder="https://your-domain.atlassian.net" /></label><label>Email<input className="input-field" value={jira.email || ''} onChange={(event) => setJira({ ...jira, email: event.target.value })} placeholder="you@example.com" /></label><label>API token<input className="input-field" type="password" value={jiraToken} onChange={(event) => setJiraToken(event.target.value)} placeholder="Required on first setup" /></label><label>Daily sync time<input className="input-field" type="time" value={jira.sync_time || '09:00'} onChange={(event) => setJira({ ...jira, sync_time: event.target.value })} /></label><label className="checkbox-line"><input type="checkbox" checked={jira.sync_enabled || false} onChange={(event) => setJira({ ...jira, sync_enabled: event.target.checked })} /> Enable scheduled sync</label><label className="checkbox-line"><input type="checkbox" checked={jira.allow_comment_push || false} onChange={(event) => setJira({ ...jira, allow_comment_push: event.target.checked })} /> Allow explicit comment push</label><div className="button-row"><button type="button" className="btn btn-secondary" onClick={() => testJira().catch((error) => setMessage(error.response?.data?.error || 'Jira test failed'))}>Test</button><button type="button" className="btn btn-primary" onClick={() => saveJira().catch((error) => setMessage(error.response?.data?.error || 'Jira save failed'))}>Save Jira</button></div></section>
      <button className="btn btn-primary settings-save"><Save size={16} /> Save settings</button>
    </form>
  </main>;
}
