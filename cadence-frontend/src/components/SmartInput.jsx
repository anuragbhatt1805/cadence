import React, { useRef, useState } from 'react';
import axios from 'axios';
import { Check, Mic, Square, X } from 'lucide-react';

export default function SmartInput({ onClose, onSubmitted }) {
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [audio, setAudio] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const recorder = useRef(null);
  const chunks = useRef([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      chunks.current = [];
      mediaRecorder.ondataavailable = (event) => event.data.size && chunks.current.push(event.data);
      mediaRecorder.onstop = () => {
        setAudio(new Blob(chunks.current, { type: mediaRecorder.mimeType || 'audio/webm' }));
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.current = mediaRecorder;
      mediaRecorder.start();
      setRecording(true);
    } catch { setError('Microphone permission is required for voice input.'); }
  };

  const stopRecording = () => { recorder.current?.stop(); setRecording(false); };

  const submit = async (event) => {
    event.preventDefault();
    if (!text.trim() && !audio) return;
    setLoading(true); setError('');
    try {
      let body = { text: text.trim() || undefined };
      if (audio) {
        const buffer = await audio.arrayBuffer();
        let binary = ''; const bytes = new Uint8Array(buffer);
        for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
        body = { audio_b64: btoa(binary) };
      }
      await axios.post('/api/input/process', body);
      onSubmitted?.();
      onClose();
    } catch (requestError) { setError(requestError.response?.data?.error || 'Could not process input'); }
    finally { setLoading(false); }
  };

  return <div className="drawer-backdrop" onClick={onClose}><section className="input-modal" onClick={(event) => event.stopPropagation()}>
    <div className="drawer-heading"><div><span className="eyebrow">Smart input</span><h2>Tell Cadence what happened</h2></div><button className="icon-button" onClick={onClose}><X size={18} /></button></div>
    <p className="muted">Cadence will decide whether this is a task, time entry, update, or a combination.</p>
    {error && <div className="approval-question">{error}</div>}
    <form onSubmit={submit} className="smart-input-form">
      <textarea className="input-field" rows="5" value={text} onChange={(event) => setText(event.target.value)} placeholder="e.g. Worked three hours on the API migration and got blocked by authentication issues..." />
      <div className="voice-control">{audio ? <span><Check size={16} /> Voice note ready</span> : <span className="muted">{recording ? 'Recording...' : 'Add a voice note instead'}</span>}<button type="button" className={`btn ${recording ? 'btn-danger' : 'btn-secondary'}`} onClick={recording ? stopRecording : startRecording}>{recording ? <><Square size={15} /> Stop</> : <><Mic size={15} /> Record</>}</button></div>
      <button className="btn btn-primary" disabled={loading || (!text.trim() && !audio)}>{loading ? 'Understanding...' : 'Review changes'}</button>
    </form>
  </section></div>;
}
