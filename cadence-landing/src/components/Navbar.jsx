import React, { useState } from 'react';
import { Send, BookOpen, Github, ExternalLink, Cpu, Mic, Sun, Moon, Monitor, Menu, X } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';

export default function Navbar({ activeTab, onNavigate, themeMode, onCycleTheme }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const getThemeIcon = () => {
    if (themeMode === 'dark') return <Moon size={14} color="#24A1DE" />;
    if (themeMode === 'light') return <Sun size={14} color="#EAB308" />;
    return <Monitor size={14} color="var(--ink-muted)" />;
  };

  const getThemeLabel = () => {
    if (themeMode === 'dark') return 'Dark';
    if (themeMode === 'light') return 'Light';
    return 'System';
  };

  return (
    <header style={{
      position: 'sticky',
      top: '16px',
      zIndex: 100,
      padding: '0 16px',
      marginBottom: '16px'
    }}>
      <div className="pill-nav-container" style={{
        maxWidth: '1040px',
        margin: '0 auto',
        padding: '10px 20px',
        display: 'flex',
        justify: 'space-between',
        alignItems: 'center'
      }}>
        {/* Logo & Brand Wordmark */}
        <a 
          href="/#hero" 
          onClick={(e) => {
            e.preventDefault();
            onNavigate('landing', 'hero');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }} 
          style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
        >
          <img src="/cadence-logo.svg" alt="Cadence Logo" style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
          <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1.2rem', fontWeight: 800, color: 'var(--ink)' }}>
            {APP_CONFIG.productName}
          </span>
          <span className="badge-pill" style={{ padding: '2px 8px', fontSize: '0.7rem' }}>
            {APP_CONFIG.version}
          </span>
        </a>

        {/* Desktop Navigation Links */}
        <nav style={{ display: 'flex', gap: '6px', alignItems: 'center' }} className="desktop-nav">
          <button 
            onClick={() => { onNavigate('landing', 'hero'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} 
            className={`btn-pill ${activeTab === 'landing' ? 'btn-telegram' : 'btn-outline-pill'}`}
            style={{ padding: '7px 14px', fontSize: '0.84rem' }}
          >
            <Send size={13} />
            <span>Overview</span>
          </button>

          <a 
            href="/#voice-simulator" 
            onClick={(e) => {
              e.preventDefault();
              onNavigate('landing', 'voice-simulator');
            }}
            className="btn-pill btn-outline-pill"
            style={{ padding: '7px 14px', fontSize: '0.84rem' }}
          >
            <Mic size={13} color="#24A1DE" />
            <span>Playground</span>
          </a>

          <a 
            href="/#architecture" 
            onClick={(e) => {
              e.preventDefault();
              onNavigate('landing', 'architecture');
            }}
            className="btn-pill btn-outline-pill"
            style={{ padding: '7px 14px', fontSize: '0.84rem' }}
          >
            <Cpu size={13} color="#24A1DE" />
            <span>System Design</span>
          </a>

          <button 
            onClick={() => { onNavigate('docs', 'overview'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} 
            className={`btn-pill ${activeTab === 'docs' ? 'btn-telegram' : 'btn-outline-pill'}`}
            style={{ padding: '7px 14px', fontSize: '0.84rem' }}
          >
            <BookOpen size={13} />
            <span>Docs</span>
          </button>

          <a 
            href={APP_CONFIG.githubOrg} 
            target="_blank" 
            rel="noreferrer" 
            className="btn-pill btn-outline-pill" 
            style={{ padding: '7px 14px', fontSize: '0.84rem' }}
          >
            <Github size={13} />
            <span>GitHub</span>
          </a>

          {/* Theme 3-State Toggle Button */}
          <button 
            onClick={onCycleTheme}
            className="btn-pill btn-outline-pill"
            style={{ padding: '7px 12px', fontSize: '0.8rem', gap: '6px' }}
            title={`Current theme: ${themeMode}. Click to switch.`}
          >
            {getThemeIcon()}
            <span>{getThemeLabel()}</span>
          </button>

          <a 
            href={APP_CONFIG.webAppUrl} 
            target="_blank" 
            rel="noreferrer" 
            className="btn-pill btn-telegram"
            style={{ padding: '7px 16px', fontSize: '0.84rem' }}
          >
            <span>Launch Web App</span>
            <ExternalLink size={12} />
          </a>
        </nav>

        {/* Mobile Hamburger Button */}
        <div style={{ display: 'none' }} className="mobile-toggle">
          <button
            onClick={onCycleTheme}
            className="btn-pill btn-outline-pill"
            style={{ padding: '6px 10px', fontSize: '0.78rem', marginRight: '6px' }}
          >
            {getThemeIcon()}
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--ink)',
              cursor: 'pointer',
              padding: '6px'
            }}
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="card-raised" style={{
          maxWidth: '1040px',
          margin: '8px auto 0',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          background: 'var(--bg-raised)'
        }}>
          <button 
            onClick={() => { onNavigate('landing', 'hero'); setMobileMenuOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className="btn-pill btn-outline-pill"
            style={{ justifyContent: 'flex-start' }}
          >
            <Send size={14} /> Overview
          </button>
          <button 
            onClick={() => { onNavigate('docs', 'overview'); setMobileMenuOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className="btn-pill btn-outline-pill"
            style={{ justifyContent: 'flex-start' }}
          >
            <BookOpen size={14} /> Documentation
          </button>
          <a 
            href={APP_CONFIG.githubOrg}
            target="_blank"
            rel="noreferrer"
            className="btn-pill btn-outline-pill"
            style={{ justifyContent: 'flex-start' }}
          >
            <Github size={14} /> GitHub Code
          </a>
          <a 
            href={APP_CONFIG.webAppUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-pill btn-telegram"
            style={{ justifyContent: 'center' }}
          >
            <span>Launch Web App</span> <ExternalLink size={13} />
          </a>
        </div>
      )}

      <style>{`
        @media (max-width: 860px) {
          .desktop-nav { display: none !important; }
          .mobile-toggle { display: flex !important; align-items: center; }
        }
      `}</style>
    </header>
  );
}
