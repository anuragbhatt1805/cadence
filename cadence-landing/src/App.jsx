import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import HeroSection from './components/HeroSection';
import VoiceSimulator from './components/VoiceSimulator';
import CreationModes from './components/CreationModes';
import AnimatedArchitecture from './components/AnimatedArchitecture';
import FeaturesGrid from './components/FeaturesGrid';
import RepositoriesGrid from './components/RepositoriesGrid';
import DocumentationHub from './components/DocumentationHub';
import Footer from './components/Footer';

export default function App() {
  // Parse initial route from URL (e.g. /docs or /docs#local-setup)
  const getInitialState = () => {
    const path = window.location.pathname;
    const hash = window.location.hash;
    if (path.startsWith('/docs') || hash.includes('docs')) {
      return 'docs';
    }
    return 'landing';
  };

  const [activeTab, setActiveTab] = useState(getInitialState);

  // Theme state: 'system' | 'light' | 'dark'
  const [themeMode, setThemeMode] = useState(() => {
    return localStorage.getItem('cadence_theme_mode') || 'system';
  });

  // Cycle through themes: system -> dark -> light -> system
  const cycleTheme = () => {
    setThemeMode(prev => {
      const next = prev === 'system' ? 'dark' : prev === 'dark' ? 'light' : 'system';
      localStorage.setItem('cadence_theme_mode', next);
      return next;
    });
  };

  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', themeMode);
    }
  }, [themeMode]);

  // Sync tab navigation with browser history and URL
  const handleTabChange = (tab, hash = '') => {
    setActiveTab(tab);
    let targetUrl = '/';
    if (tab === 'docs') {
      targetUrl = hash ? `/docs#${hash}` : '/docs#overview';
    } else if (hash) {
      targetUrl = `/#${hash}`;
    }

    if (window.location.pathname + window.location.hash !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }

    if (tab === 'landing' && hash) {
      setTimeout(() => {
        const el = document.getElementById(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    }
  };

  // Listen to browser Back / Forward navigation events
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path.startsWith('/docs')) {
        setActiveTab('docs');
      } else {
        setActiveTab('landing');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Setup IntersectionObserver for smooth scroll reveal animations
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('active');
        }
      });
    }, { threshold: 0.1 });

    const revealElements = document.querySelectorAll('.reveal');
    revealElements.forEach(el => observer.observe(el));

    return () => observer.disconnect();
  }, [activeTab]);

  const handleOpenDocs = () => {
    handleTabChange('docs', 'overview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar 
        activeTab={activeTab} 
        onNavigate={handleTabChange} 
        themeMode={themeMode}
        onCycleTheme={cycleTheme}
      />

      {activeTab === 'landing' ? (
        <main>
          <HeroSection onOpenDocs={handleOpenDocs} />
          <div className="reveal">
            <VoiceSimulator />
          </div>
          <div className="reveal">
            <CreationModes />
          </div>
          <div className="reveal">
            <AnimatedArchitecture />
          </div>
          <div className="reveal">
            <FeaturesGrid />
          </div>
          <div className="reveal">
            <RepositoriesGrid />
          </div>
        </main>
      ) : (
        <main style={{ flex: 1 }}>
          <DocumentationHub />
        </main>
      )}

      <Footer />
    </div>
  );
}
