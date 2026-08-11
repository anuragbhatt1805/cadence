import React, { useState, useEffect, useRef } from 'react';
import { Mic, Square, Sparkles, CheckCircle2, RefreshCw, Send, Play } from 'lucide-react';

export default function VoiceSimulator() {
  const [isRecording, setIsRecording] = useState(false);
  const [step, setStep] = useState('idle'); // 'idle' | 'recording' | 'transcribing' | 'extracting' | 'done'
  const [transcript, setTranscript] = useState('');
  const [task, setTask] = useState(null);
  const [useRealMic, setUseRealMic] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const sampleMemos = [
    {
      text: "Remind me to publish Cadence release notes and push code to GitHub tomorrow 5pm high priority",
      title: "Publish Cadence release notes",
      details: "Push code to GitHub and announce on Telegram",
      priority: "HIGH",
      due: "Tomorrow at 5:00 PM"
    },
    {
      text: "Prepare slides for product architecture demo on Friday 3pm medium priority",
      title: "Prepare slides for architecture demo",
      details: "Include system sequence flow diagram and offline LLM benchmarks",
      priority: "MEDIUM",
      due: "Friday at 3:00 PM"
    },
    {
      text: "Deploy database migrations and SSL certificates to production today 6pm high priority",
      title: "Deploy database migrations & SSL",
      details: "Execute database migration scripts and verify service health checks",
      priority: "HIGH",
      due: "Today at 6:00 PM"
    }
  ];

  const handleStartSimulatedNote = (memoObj) => {
    setIsRecording(true);
    setStep('recording');
    setTranscript('');
    setTask(null);

    setTimeout(() => {
      setIsRecording(false);
      setStep('transcribing');
      setTranscript(memoObj.text);

      setTimeout(() => {
        setStep('extracting');
        setTimeout(() => {
          setTask({
            title: memoObj.title,
            details: memoObj.details,
            priority: memoObj.priority,
            due_date: memoObj.due,
            status: "PENDING"
          });
          setStep('done');
        }, 1200);
      }, 1200);
    }, 1800);
  };

  const handleToggleRecord = async () => {
    if (step === 'recording') {
      setIsRecording(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      } else {
        processTranscript(transcript || sampleMemos[0].text);
      }
    } else {
      setTranscript('');
      setTask(null);
      
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorderRef.current = new MediaRecorder(stream);
        audioChunksRef.current = [];

        mediaRecorderRef.current.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };

        mediaRecorderRef.current.onstop = () => {
          stream.getTracks().forEach(track => track.stop());
          const randomMemo = sampleMemos[Math.floor(Math.random() * sampleMemos.length)];
          processTranscript(randomMemo.text);
        };

        mediaRecorderRef.current.start();
        setIsRecording(true);
        setUseRealMic(true);
        setStep('recording');
      } catch (err) {
        // Fallback to simulation if microphone permission denied
        setUseRealMic(false);
        const randomMemo = sampleMemos[Math.floor(Math.random() * sampleMemos.length)];
        handleStartSimulatedNote(randomMemo);
      }
    }
  };

  const processTranscript = (rawText) => {
    setStep('transcribing');
    setTranscript(rawText);

    setTimeout(() => {
      setStep('extracting');
      
      const lower = rawText.toLowerCase();
      let title = "Task from Voice Note";
      let details = rawText;
      let priority = lower.includes("high") ? "HIGH" : (lower.includes("low") ? "LOW" : "MEDIUM");
      let due_date = lower.includes("tomorrow") ? "Tomorrow at 5:00 PM" : (lower.includes("friday") ? "Friday at 3:00 PM" : "Today at 6:00 PM");

      if (lower.includes("publish cadence") || lower.includes("release notes")) {
        title = "Publish Cadence release notes";
        details = "Push code to GitHub and announce release on Telegram";
      } else if (lower.includes("slides") || lower.includes("demo")) {
        title = "Prepare slides for team demo";
        details = "Review architecture flow and benchmark results";
      } else if (lower.includes("deploy") || lower.includes("database")) {
        title = "Deploy database migrations & SSL";
        details = "Execute database migration scripts and verify status";
      }

      setTimeout(() => {
        setTask({
          title,
          details,
          priority,
          due_date,
          status: "PENDING"
        });
        setStep('done');
      }, 1200);
    }, 1200);
  };

  return (
    <section id="voice-simulator" style={{ padding: '60px 24px', maxWidth: '1040px', margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: '36px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
          <span className="badge-pill" style={{ fontSize: '0.78rem' }}>Interactive Demo</span>
        </div>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '8px', color: 'var(--ink)' }}>
          Voice Task Playground
        </h2>
        <p style={{ color: 'var(--ink-muted)', fontSize: '0.96rem', maxWidth: '580px', margin: '0 auto' }}>
          Experience live how Cadence transcribes audio, extracts structured fields, and synchronizes tasks.
        </p>
      </div>

      {/* Preset Suggestion Chips */}
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '24px' }}>
        <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', alignSelf: 'center' }}>Try preset voice note:</span>
        {sampleMemos.map((m, idx) => (
          <button
            key={idx}
            onClick={() => handleStartSimulatedNote(m)}
            disabled={step === 'recording' || step === 'transcribing' || step === 'extracting'}
            className="btn-pill btn-outline-pill"
            style={{ padding: '4px 12px', fontSize: '0.78rem', gap: '4px' }}
          >
            <Play size={12} color="#24A1DE" />
            <span>"{m.title}"</span>
          </button>
        ))}
      </div>

      <div className="card-raised" style={{ padding: '32px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '28px', alignItems: 'center' }}>
          
          {/* Audio Recorder Controls */}
          <div style={{ textAlign: 'center', padding: '24px', background: 'var(--bg)', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <div style={{ marginBottom: '20px' }}>
              <button
                onClick={handleToggleRecord}
                disabled={step === 'transcribing' || step === 'extracting'}
                className="btn-pill btn-telegram"
                style={{
                  width: '80px',
                  height: '80px',
                  borderRadius: '50%',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: isRecording ? '#EF4444' : '#24A1DE',
                  boxShadow: isRecording ? '0 0 24px rgba(239, 68, 68, 0.5)' : '0 4px 20px rgba(36, 161, 222, 0.4)',
                  transition: 'all 0.3s ease'
                }}
              >
                {isRecording ? <Square size={28} /> : <Mic size={32} />}
              </button>
            </div>

            <div style={{ fontWeight: 700, fontSize: '0.98rem', marginBottom: '8px', color: 'var(--ink)' }}>
              {step === 'idle' && "Click Mic to Speak or Simulate"}
              {step === 'recording' && (useRealMic ? "🎙️ Listening to Mic... Click to Stop" : "🎙️ Simulating Voice Recording...")}
              {step === 'transcribing' && "⚡ Transcribing Speech Audio..."}
              {step === 'extracting' && "🧠 AI Parsing Title, Priority & Due Date..."}
              {step === 'done' && "✅ Task Created & Synchronized!"}
            </div>

            {/* Audio Equalizer Soundwave Bars */}
            <div style={{ height: '50px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', margin: '16px 0' }}>
              {isRecording ? (
                [...Array(14)].map((_, i) => (
                  <div
                    key={i}
                    className="equalizer-bar"
                    style={{
                      animationDuration: `${0.5 + (i % 5) * 0.2}s`,
                      background: '#24A1DE'
                    }}
                  ></div>
                ))
              ) : (
                <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', fontStyle: 'italic' }}>
                  {step === 'done' ? "Audio processed cleanly." : "Visualizer idle. Tap mic button to record."}
                </div>
              )}
            </div>

            {step === 'done' && (
              <button 
                onClick={() => { setStep('idle'); setTask(null); setTranscript(''); }} 
                className="btn-pill btn-outline-pill" 
                style={{ padding: '6px 14px', fontSize: '0.8rem' }}
              >
                <RefreshCw size={13} />
                <span>Try Another Voice Note</span>
              </button>
            )}
          </div>

          {/* AI Task Extraction Live Card */}
          <div style={{ minHeight: '250px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            {step === 'idle' && (
              <div style={{ textAlign: 'center', color: 'var(--ink-muted)', padding: '20px' }}>
                <Sparkles size={36} color="#24A1DE" style={{ display: 'block', margin: '0 auto 12px', opacity: 0.7 }} />
                <p style={{ fontSize: '0.9rem' }}>Record or select a sample voice note to see Cadence parse metadata live.</p>
              </div>
            )}

            {(step === 'recording' || step === 'transcribing') && (
              <div style={{ padding: '20px', background: 'var(--bg)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#24A1DE', fontWeight: 600, fontSize: '0.88rem', marginBottom: '10px' }}>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Processing Audio Stream...</span>
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', fontFamily: 'var(--font-mono)' }}>
                  {step === 'recording' ? "[Receiving audio input stream...]" : "[Converting voice audio to text transcript...]"}
                </div>
              </div>
            )}

            {(step === 'extracting' || step === 'done') && (
              <div style={{ padding: '20px', background: 'var(--bg)', borderRadius: '12px', border: '1px solid var(--accent)' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Extracted Speech Transcript
                </div>
                <p style={{ fontSize: '0.9rem', fontStyle: 'italic', marginBottom: '16px', color: 'var(--ink)' }}>
                  "{transcript}"
                </p>

                {task && (
                  <div style={{ background: 'var(--bg-raised)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="badge-pill" style={{ 
                        background: task.priority === 'HIGH' ? 'rgba(239, 68, 68, 0.12)' : 'var(--accent-soft)', 
                        color: task.priority === 'HIGH' ? '#EF4444' : 'var(--accent)', 
                        borderColor: task.priority === 'HIGH' ? 'rgba(239, 68, 68, 0.3)' : 'rgba(36, 161, 222, 0.3)' 
                      }}>
                        {task.priority} PRIORITY
                      </span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>📅 {task.due_date}</span>
                    </div>

                    <div style={{ fontWeight: 700, fontSize: '0.98rem', marginBottom: '4px', color: 'var(--ink)' }}>
                      📌 {task.title}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
                      {task.details}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

        </div>
      </div>
    </section>
  );
}
