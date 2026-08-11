import React from 'react';
import { subProjects } from '../data/repoData';
import { Github, Bug, Star } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';

export default function RepositoriesGrid() {
  return (
    <section id="repositories" style={{ padding: '60px 24px', maxWidth: '1040px', margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: '36px' }}>
        <h2 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '8px', color: 'var(--ink)' }}>
          Microservice Architecture & Codebases
        </h2>
        <p style={{ color: 'var(--ink-muted)', fontSize: '0.96rem', maxWidth: '600px', margin: '0 auto', marginBottom: '16px' }}>
          Modular, decoupled open source components built with Node.js, Python, FastAPI, and React.
        </p>

        <a 
          href={APP_CONFIG.githubOrg} 
          target="_blank" 
          rel="noreferrer"
          className="btn-pill btn-outline-pill"
          style={{ padding: '6px 16px', fontSize: '0.82rem', gap: '6px' }}
        >
          <Star size={14} color="#EAB308" fill="#EAB308" />
          <span>Star Cadence on GitHub</span>
        </a>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
        gap: '20px'
      }}>
        {subProjects.map((repo) => (
          <div key={repo.id} className="card-raised" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <span className="badge-pill" style={{ fontSize: '0.72rem', padding: '2px 8px' }}>
                  {repo.badge}
                </span>

                <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', fontFamily: 'var(--font-mono)' }}>
                  {repo.name}
                </span>
              </div>

              <h3 style={{ fontSize: '1.12rem', fontWeight: 700, marginBottom: '6px', color: 'var(--ink)' }}>{repo.title}</h3>
              <p style={{ color: 'var(--ink-muted)', fontSize: '0.86rem', marginBottom: '16px', lineHeight: '1.5' }}>
                {repo.description}
              </p>

              {/* Tech Tags */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px' }}>
                {repo.tech.map((t, idx) => (
                  <span key={idx} style={{
                    fontSize: '0.72rem',
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    padding: '2px 7px',
                    borderRadius: '4px',
                    color: 'var(--ink-muted)'
                  }}>
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Action Links */}
            <div style={{
              display: 'flex',
              gap: '8px',
              paddingTop: '14px',
              borderTop: '1px solid var(--border)'
            }}>
              <a
                href={repo.githubUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-pill btn-outline-pill"
                style={{ flex: 1, padding: '6px 10px', fontSize: '0.8rem' }}
              >
                <Github size={13} />
                <span>Source</span>
              </a>

              <a
                href={repo.issuesUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-pill btn-outline-pill"
                style={{ flex: 1, padding: '6px 10px', fontSize: '0.8rem', borderColor: 'rgba(239, 68, 68, 0.3)', color: '#EF4444' }}
              >
                <Bug size={13} />
                <span>Issues</span>
              </a>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
