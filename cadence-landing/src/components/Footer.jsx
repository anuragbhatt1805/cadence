import React from 'react';
import { Send, Github, ExternalLink } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';

export default function Footer() {
  return (
    <footer style={{
      borderTop: '1px solid var(--border)',
      padding: '40px 24px 32px',
      background: 'var(--bg-raised)',
      color: 'var(--ink-muted)',
      fontSize: '0.86rem',
      transition: 'background-color 0.3s ease'
    }}>
      <div style={{ maxWidth: '1040px', margin: '0 auto' }}>
        {/* Key Product Metrics Row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '20px',
          paddingBottom: '28px',
          marginBottom: '28px',
          borderBottom: '1px solid var(--border)',
          textAlign: 'center'
        }}>
          <div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800, color: 'var(--ink)', fontFamily: 'var(--font-heading)' }}>100%</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>Offline Self-Hosted AI Option</div>
          </div>
          <div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800, color: 'var(--ink)', fontFamily: 'var(--font-heading)' }}>&lt; 50ms</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>Real-Time SSE Sync Latency</div>
          </div>
          <div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800, color: 'var(--ink)', fontFamily: 'var(--font-heading)' }}>6 Microservices</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>Docker Container Architecture</div>
          </div>
          <div>
            <div style={{ fontSize: '1.7rem', fontWeight: 800, color: 'var(--ink)', fontFamily: 'var(--font-heading)' }}>MIT</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>Open Source License</div>
          </div>
        </div>

        {/* Footer Bottom Row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <img src="/cadence-logo.svg" alt="Cadence Logo" style={{ width: '26px', height: '26px' }} />
            <span style={{ fontWeight: 700, color: 'var(--ink)' }}>{APP_CONFIG.productName}</span>
            <span>— Open source voice-first task management</span>
          </div>

          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <a 
              href={APP_CONFIG.telegramBotUrl} 
              target="_blank" 
              rel="noreferrer" 
              style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--ink-muted)' }}
            >
              <Send size={13} color="#24A1DE" />
              <span>Telegram Bot</span>
            </a>
            <a 
              href={APP_CONFIG.webAppUrl} 
              target="_blank" 
              rel="noreferrer" 
              style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--ink-muted)' }}
            >
              <span>Web Dashboard</span>
              <ExternalLink size={12} />
            </a>
            <a 
              href={APP_CONFIG.githubOrg} 
              target="_blank" 
              rel="noreferrer" 
              style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--ink-muted)' }}
            >
              <Github size={13} />
              <span>GitHub</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
