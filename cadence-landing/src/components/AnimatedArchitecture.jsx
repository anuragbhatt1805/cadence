import React, { useState } from 'react';
import { Send, Server, Cpu, Database, Globe, ShieldCheck, Check } from 'lucide-react';

export default function AnimatedArchitecture() {
  const [activeStep, setActiveStep] = useState(0);

  const steps = [
    {
      num: "01",
      title: "Input Channels",
      subtitle: "Telegram / Web / Agent",
      icon: <Send size={20} color="#24A1DE" />,
      desc: "Captures voice memo or form payload"
    },
    {
      num: "02",
      title: "Message Queue",
      subtitle: "RabbitMQ Inbound Queue",
      icon: <Server size={20} color="#24A1DE" />,
      desc: "Buffers events to ensure zero data loss"
    },
    {
      num: "03",
      title: "AI Gateway",
      subtitle: "FastAPI + Faster-Whisper",
      icon: <Cpu size={20} color="#24A1DE" />,
      desc: "Transcribes audio & formats payload"
    },
    {
      num: "04",
      title: "LLM Extraction",
      subtitle: "Local Ollama / Cloud API",
      icon: <ShieldCheck size={20} color="#24A1DE" />,
      desc: "Parses title, priority, & due date"
    },
    {
      num: "05",
      title: "Database & Sync",
      subtitle: "PostgreSQL 16 + Redis SSE",
      icon: <Database size={20} color="#24A1DE" />,
      desc: "Saves task & triggers SSE live stream"
    },
    {
      num: "06",
      title: "2-Way Notification",
      subtitle: "Telegram + Web Dashboard",
      icon: <Globe size={20} color="#24A1DE" />,
      desc: "Real-time updates across platforms"
    }
  ];

  return (
    <section id="architecture" style={{ padding: '60px 24px', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
      <div style={{ maxWidth: '1040px', margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '44px' }}>
          <h2 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '8px', color: 'var(--ink)' }}>
            System Architecture & Flow
          </h2>
          <p style={{ color: 'var(--ink-muted)', fontSize: '0.96rem', maxWidth: '640px', margin: '0 auto' }}>
            Follow how a task moves seamlessly from audio input to local AI processing and real-time cross-platform synchronization.
          </p>
        </div>

        {/* Animated Flow Packet & Nodes Grid */}
        <div className="card-raised" style={{ padding: '32px', marginBottom: '28px', position: 'relative', overflow: 'hidden' }}>
          {/* Moving Data Packet Line */}
          <div style={{
            position: 'relative',
            height: '4px',
            background: 'var(--border)',
            borderRadius: '2px',
            marginBottom: '32px'
          }}>
            <div className="data-packet"></div>
          </div>

          {/* 6 Step Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: '12px'
          }}>
            {steps.map((s, idx) => (
              <div 
                key={idx} 
                onClick={() => setActiveStep(idx)}
                style={{
                  background: activeStep === idx ? 'var(--accent-soft)' : 'var(--bg)',
                  padding: '16px 12px',
                  borderRadius: '10px',
                  border: `1px solid ${activeStep === idx ? 'var(--accent)' : 'var(--border)'}`,
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--accent)', marginBottom: '4px' }}>
                  {s.num}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '8px' }}>
                  {s.icon}
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '2px', color: 'var(--ink)' }}>
                  {s.title}
                </div>
                <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--accent)', marginBottom: '6px' }}>
                  {s.subtitle}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', lineHeight: '1.35' }}>
                  {s.desc}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* LLM Hosting Clarification Card */}
        <div className="card-raised" style={{ padding: '24px', background: 'var(--accent-soft)', border: '1px solid rgba(36, 161, 222, 0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <Cpu size={28} color="#24A1DE" />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--ink)', marginBottom: '2px' }}>
                Where are LLMs hosted?
              </div>
              <div style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', lineHeight: '1.5' }}>
                Cadence supports <strong>100% offline self-hosted AI</strong> running directly on your machine via <strong>Ollama</strong> (llama3, qwen2.5) with zero data leaving your device, as well as optional cloud endpoints (OpenAI GPT-4o, Anthropic Claude 3.5 Sonnet).
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
