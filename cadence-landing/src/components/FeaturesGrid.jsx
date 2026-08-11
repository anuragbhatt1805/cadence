import React from 'react';
import { Mic, Cpu, RefreshCw, Clock, ShieldCheck, Key } from 'lucide-react';

export default function FeaturesGrid() {
  const features = [
    {
      icon: <Mic size={24} color="#24A1DE" />,
      title: "Voice-to-Task Recognition",
      desc: "Speak naturally on Telegram or the web. Cadence transcribes audio and extracts task title, details, priority, and due date automatically."
    },
    {
      icon: <Cpu size={24} color="#24A1DE" />,
      title: "100% Offline Local AI",
      desc: "Run completely offline with zero third-party cloud dependencies using local Faster-Whisper and Ollama (llama3, qwen2.5) models."
    },
    {
      icon: <RefreshCw size={24} color="#24A1DE" />,
      title: "Dynamic Priority Cascade",
      desc: "Automatically prevents high-priority overload by rebalancing lower-urgency tasks when your high-priority quota is exceeded."
    },
    {
      icon: <Clock size={24} color="#24A1DE" />,
      title: "Smart Milestone Reminders",
      desc: "Automated due-date reminders dispatched to Telegram at key intervals (-24h, -12h, -4h, -1h, and overdue alerts)."
    },
    {
      icon: <ShieldCheck size={24} color="#24A1DE" />,
      title: "Real-Time 2-Way Sync",
      desc: "Changes made on your web dashboard immediately push to Telegram and vice-versa via high-speed Server-Sent Events (SSE)."
    },
    {
      icon: <Key size={24} color="#24A1DE" />,
      title: "Passwordless OTP Auth",
      desc: "Log into your web dashboard securely without passwords by receiving a single-use 6-digit OTP code directly in Telegram."
    }
  ];

  return (
    <section id="features" style={{ padding: '60px 24px', maxWidth: '1040px', margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: '40px' }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '8px', color: 'var(--ink)' }}>
          Core Capabilities
        </h2>
        <p style={{ color: 'var(--ink-muted)', fontSize: '0.96rem', maxWidth: '560px', margin: '0 auto' }}>
          Everything designed for effortless voice task capture and real-time synchronization.
        </p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '20px'
      }}>
        {features.map((f, idx) => (
          <div key={idx} className="card-raised" style={{ padding: '26px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '10px',
              background: 'var(--accent-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '16px'
            }}>
              {f.icon}
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '8px', color: 'var(--ink)' }}>{f.title}</h3>
            <p style={{ color: 'var(--ink-muted)', fontSize: '0.88rem', lineHeight: '1.55' }}>{f.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
