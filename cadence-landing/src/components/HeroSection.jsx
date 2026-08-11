import React from 'react';
import { Send, ArrowRight, BookOpen, CheckCircle2, Mic, Zap, Shield, Sparkles } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';

export default function HeroSection({ onOpenDocs }) {
  return (
    <section id="hero" style={{ position: 'relative', padding: '60px 24px 40px', textAlign: 'center', overflow: 'hidden' }}>
      {/* Aceternity AI Ambient Glow Pulse */}
      <div className="aceternity-glow"></div>

      <div style={{ maxWidth: '880px', margin: '0 auto', position: 'relative', zIndex: 1 }}>
        {/* Capability Badge */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '24px' }}>
          <span className="badge-pill" style={{ padding: '6px 16px', fontSize: '0.85rem' }}>
            <Sparkles size={14} color="#24A1DE" />
            <span>Voice-First Task Orchestration Engine</span>
          </span>
        </div>

        {/* High-Impact Headline */}
        <h1 style={{ 
          fontSize: 'clamp(2.5rem, 5.5vw, 4.2rem)', 
          fontWeight: 900, 
          letterSpacing: '-0.03em', 
          marginBottom: '20px',
          color: 'var(--ink)'
        }}>
          Your Voice is Your <br />
          <span className="telegram-accent-text">Workflow.</span>
        </h1>

        {/* Clear Subtitle */}
        <p style={{ fontSize: '1.15rem', color: 'var(--ink-muted)', maxWidth: '680px', margin: '0 auto 36px', lineHeight: '1.65' }}>
          Turn spoken voice notes, structured web forms, or conversational AI inputs into actionable tasks synchronized in real-time across Telegram and your Web Dashboard.
        </p>

        {/* Action Call-to-Action Buttons */}
        <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '48px' }}>
          <a 
            href={APP_CONFIG.webAppUrl} 
            target="_blank" 
            rel="noreferrer" 
            className="btn-pill btn-telegram" 
            style={{ padding: '13px 30px', fontSize: '1rem' }}
          >
            <Send size={16} />
            <span>Launch Web App</span>
            <ArrowRight size={16} />
          </a>

          <button 
            onClick={onOpenDocs} 
            className="btn-pill btn-outline-pill" 
            style={{ padding: '13px 30px', fontSize: '1rem' }}
          >
            <BookOpen size={16} />
            <span>Explore Documentation</span>
          </button>
        </div>

        {/* Feature Capability Strip */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '20px',
          flexWrap: 'wrap',
          fontSize: '0.88rem',
          color: 'var(--ink-muted)',
          paddingTop: '24px',
          borderTop: '1px solid var(--border)'
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={16} color="#24A1DE" /> Instant Speech Recognition
          </span>
          <span>•</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Shield size={16} color="#24A1DE" /> 100% Offline AI Option
          </span>
          <span>•</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Zap size={16} color="#24A1DE" /> Real-Time Cross-Platform Sync
          </span>
        </div>
      </div>
    </section>
  );
}
