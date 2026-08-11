import React from 'react';
import { Mic, Laptop, Bot } from 'lucide-react';

export default function CreationModes() {
  const modes = [
    {
      icon: <Mic size={24} color="#24A1DE" />,
      title: "Telegram Voice Audio",
      subtitle: "On-The-Go Voice Messaging",
      desc: "Record a quick voice note in Telegram while walking or commuting. Audio is instantly transcribed and converted into a structured task."
    },
    {
      icon: <Laptop size={24} color="#24A1DE" />,
      title: "Web Portal Form",
      subtitle: "Structured Dashboard Inputs",
      desc: "Manage tasks with date pickers, priority tags, and status filters on your web dashboard, with immediate 2-way sync to Telegram."
    },
    {
      icon: <Bot size={24} color="#24A1DE" />,
      title: "Agent-Based Interaction",
      subtitle: "Conversational AI Assistant",
      desc: "Talk to an intelligent task agent in natural language to schedule reminders, query pending workloads, or adjust task priorities."
    }
  ];

  return (
    <section id="creation-modes" style={{ padding: '50px 24px', maxWidth: '1040px', margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: '40px' }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '8px', color: 'var(--ink)' }}>
          Multi-Channel Task Creation
        </h2>
        <p style={{ color: 'var(--ink-muted)', fontSize: '0.96rem', maxWidth: '600px', margin: '0 auto' }}>
          Create and manage tasks using the tools that fit your current environment.
        </p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '20px'
      }}>
        {modes.map((m, idx) => (
          <div key={idx} className="card-raised" style={{ padding: '28px' }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: 'var(--accent-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '18px'
            }}>
              {m.icon}
            </div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '4px', color: 'var(--ink)' }}>{m.title}</h3>
            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent)', marginBottom: '12px' }}>
              {m.subtitle}
            </div>
            <p style={{ color: 'var(--ink-muted)', fontSize: '0.88rem', lineHeight: '1.6' }}>
              {m.desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
