import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Check, Edit3, FileCheck2, Trash2 } from 'lucide-react';

export default function ApprovalsPanel({ onBack, onChanged }) {
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [edits, setEdits] = useState({});

  const load = async () => {
    setLoading(true);
    try { setPending((await axios.get('/api/pending')).data.pending || []); }
    finally { setLoading(false); }
  };

  useEffect(() => { load().catch((error) => console.error('Failed to load approvals:', error)); }, []);

  const resolve = async (id, action) => {
    setBusy(id);
    try {
      await axios.post(`/api/pending/${id}/${action}`);
      await load();
      onChanged?.();
    } finally { setBusy(null); }
  };

  const editIntent = async (bundle, index) => {
    const intent = bundle.intents?.[index] || {};
    const title = window.prompt('Task or entry title', intent.title || intent.task_ref || '');
    if (title === null) return;
    const minutes = window.prompt('Minutes (leave blank when not applicable)', intent.minutes ?? '');
    if (minutes === null) return;
    setBusy(bundle.id);
    try {
      const response = await axios.patch(`/api/pending/${bundle.id}`, { intent_index: index, updates: { title, task_ref: intent.task_ref ? title : undefined, minutes: minutes === '' ? undefined : Number(minutes) } });
      setEdits((current) => ({ ...current, [bundle.id]: response.data.pending }));
      await load();
    } finally { setBusy(null); }
  };

  const answerQuestion = async (bundle, questionIndex, question) => {
    const answer = window.prompt(question, '');
    if (answer === null) return;
    setBusy(bundle.id);
    try {
      const response = await axios.patch(`/api/pending/${bundle.id}`, { question_index: questionIndex, answer });
      setEdits((current) => ({ ...current, [bundle.id]: response.data.pending }));
      await load();
    } finally { setBusy(null); }
  };

  return (
    <main className="approvals-page">
      <div className="page-heading"><div><button className="text-button" onClick={onBack}>Back to dashboard</button><h1>Approvals</h1><p>Review what Cadence understood before it changes your data.</p></div><FileCheck2 size={28} color="var(--accent-primary)" /></div>
      {loading ? <div className="empty-state">Loading pending changes...</div> : !pending.length ? <div className="empty-state"><Check size={34} /><h2>Everything is clear</h2><p>No pending AI actions need your approval.</p></div> : (
        <div className="approval-list">
          {pending.map((originalBundle) => { const bundle = edits[originalBundle.id] || originalBundle; return <article className="approval-card" key={bundle.id}>
            <div className="approval-card-head"><div><span className="eyebrow">Pending bundle</span><strong>{bundle.id.slice(0, 8)}</strong></div><span className="badge badge-medium">Awaiting approval</span></div>
            {bundle.raw_transcript && <p className="approval-transcript">“{bundle.raw_transcript}”</p>}
            <div className="approval-intents">{(bundle.intents || []).map((intent, index) => <div className="approval-intent" key={`${bundle.id}-${index}`}><span>{intent.type?.replaceAll('_', ' ')}</span><strong>{intent.title || intent.task_ref || intent.description || 'Action'}</strong>{intent.minutes && <small>{intent.minutes} minutes</small>}<button className="icon-button" disabled={busy === bundle.id} onClick={() => editIntent(bundle, index)} aria-label="Edit intent"><Edit3 size={14} /></button></div>)}</div>
            {(bundle.questions || []).map((question, index) => <div className="approval-question" key={`${bundle.id}-question-${index}`}>Question: {question}<button className="text-button" disabled={busy === bundle.id} onClick={() => answerQuestion(bundle, index, question)}>Answer</button></div>)}
            <div className="approval-actions"><button className="btn btn-primary" disabled={busy === bundle.id} onClick={() => resolve(bundle.id, 'approve')}><Check size={16} />Confirm</button><button className="btn btn-danger" disabled={busy === bundle.id} onClick={() => resolve(bundle.id, 'discard')}><Trash2 size={16} />Discard</button></div>
          </article>; })}
        </div>
      )}
    </main>
  );
}
