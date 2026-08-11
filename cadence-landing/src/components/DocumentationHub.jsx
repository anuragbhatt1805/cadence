import React, { useState, useEffect } from 'react';
import { docsSections } from '../data/docsData';
import { Copy, Check, ChevronRight, ArrowLeft, ArrowRight, Menu } from 'lucide-react';
import { marked } from 'marked';

export default function DocumentationHub() {
  // Read section ID from URL hash if present (e.g. /docs#local-setup)
  const getInitialDocSection = () => {
    const hash = window.location.hash.replace('#', '');
    if (hash && docsSections.some(s => s.id === hash)) {
      return hash;
    }
    return docsSections[0].id;
  };

  const [activeSectionId, setActiveSectionId] = useState(getInitialDocSection);
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const currentIndex = docsSections.findIndex((s) => s.id === activeSectionId);
  const activeSection = docsSections[currentIndex] || docsSections[0];
  const prevSection = currentIndex > 0 ? docsSections[currentIndex - 1] : null;
  const nextSection = currentIndex < docsSections.length - 1 ? docsSections[currentIndex + 1] : null;

  // Change section and update browser URL to /docs#section-id
  const handleSectionChange = (secId) => {
    setActiveSectionId(secId);
    const targetUrl = `/docs#${secId}`;
    if (window.location.pathname + window.location.hash !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
  };

  // Sync state if user clicks browser back/forward or hash changes
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash && docsSections.some(s => s.id === hash)) {
        setActiveSectionId(hash);
      }
    };

    window.addEventListener('popstate', handleHashChange);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handleHashChange);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Update document title for SEO on doc change
  useEffect(() => {
    document.title = `Cadence Docs — ${activeSection.title}`;
    return () => {
      document.title = "Cadence — Voice-First Intelligent Task Orchestration";
    };
  }, [activeSection]);

  const copyToClipboard = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const categorizedDocs = [
    {
      category: "GETTING STARTED",
      icon: "🚀",
      items: docsSections.filter(s => ["overview", "local-setup", "user-manual"].includes(s.id))
    },
    {
      category: "AI CONFIGURATION",
      icon: "🧠",
      items: docsSections.filter(s => ["local-llm-setup", "openai-setup", "hybrid-setup"].includes(s.id))
    },
    {
      category: "DEPLOYMENT",
      icon: "☁️",
      items: docsSections.filter(s => ["cloud-setup", "k8s-setup"].includes(s.id))
    }
  ];

  // Tokenize markdown content using marked lexer
  const tokens = marked.lexer(activeSection.content || '');

  // Helper to render inline markdown string
  const renderInline = (htmlString) => {
    return { __html: marked.parseInline(htmlString || '') };
  };

  // Helper to render a token (handles nested sub-lists cleanly)
  const renderToken = (tok, keyIdx) => {
    if (tok.type === 'space') return null;

    if (tok.type === 'text' || tok.type === 'paragraph') {
      return <span key={keyIdx} dangerouslySetInnerHTML={renderInline(tok.text)} />;
    }

    if (tok.type === 'list') {
      const SubListTag = tok.ordered ? 'ol' : 'ul';
      return (
        <SubListTag key={keyIdx} style={{ paddingLeft: '22px', marginTop: '6px', marginBottom: '8px', color: 'var(--ink-muted)' }}>
          {tok.items.map((subItem, sIdx) => (
            <li key={sIdx} style={{ marginBottom: '4px', fontSize: '0.93rem' }}>
              {subItem.tokens && subItem.tokens.length > 0 ? (
                subItem.tokens.map((st, stIdx) => renderToken(st, stIdx))
              ) : (
                <span dangerouslySetInnerHTML={renderInline(subItem.text)} />
              )}
            </li>
          ))}
        </SubListTag>
      );
    }

    return <span key={keyIdx} dangerouslySetInnerHTML={renderInline(tok.text || '')} />;
  };

  return (
    <section id="docs" style={{ padding: '24px 16px 60px', maxWidth: '1080px', margin: '0 auto' }}>
      
      {/* Mobile Category Toggle */}
      <div style={{ display: 'none' }} className="mobile-docs-toggle">
        <button
          onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
          className="btn-pill btn-outline-pill"
          style={{ marginBottom: '16px', width: '100%', justifyContent: 'space-between' }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Menu size={16} />
            <span>Docs Navigation ({activeSection.title})</span>
          </span>
          <ChevronRight size={16} style={{ transform: mobileSidebarOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
        </button>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(230px, 250px) 1fr',
        gap: '32px',
        alignItems: 'start'
      }} className="docs-grid">
        
        {/* Left Sidebar Index */}
        <aside className={`docs-sidebar ${mobileSidebarOpen ? 'mobile-open' : ''}`} style={{ position: 'sticky', top: '86px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {categorizedDocs.map((cat, catIdx) => (
              <div key={catIdx}>
                <div style={{ 
                  fontSize: '0.72rem', 
                  fontWeight: 700, 
                  color: 'var(--accent)', 
                  textTransform: 'uppercase', 
                  letterSpacing: '0.06em', 
                  marginBottom: '10px', 
                  paddingLeft: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  <span>{cat.icon}</span>
                  <span>{cat.category}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {cat.items.map((sec) => {
                    const isSelected = sec.id === activeSectionId;
                    return (
                      <button
                        key={sec.id}
                        onClick={() => {
                          handleSectionChange(sec.id);
                          setMobileSidebarOpen(false);
                          window.scrollTo({ top: 80, behavior: 'smooth' });
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justify: 'space-between',
                          padding: '9px 14px',
                          borderRadius: '8px',
                          border: 'none',
                          outline: 'none',
                          background: isSelected ? 'var(--accent-soft)' : 'transparent',
                          borderLeft: isSelected ? '3px solid var(--accent)' : '3px solid transparent',
                          color: isSelected ? 'var(--accent)' : 'var(--ink-muted)',
                          fontWeight: isSelected ? 600 : 400,
                          fontSize: '0.86rem',
                          textAlign: 'left',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sec.title}</span>
                        {isSelected && <ChevronRight size={13} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Documentation Article Layout */}
        <article className="card-raised" style={{ padding: '36px 32px', minHeight: '550px', background: 'var(--bg-raised)' }}>
          {/* Header Meta Line */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <span className="badge-pill" style={{ fontSize: '0.75rem' }}>
              {activeSection.badge}
            </span>
            <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', fontFamily: 'var(--font-mono)' }}>
              docs / {activeSection.id}
            </span>
          </div>

          {/* Article H1 Title */}
          <h1 style={{ fontSize: '2.2rem', fontWeight: 800, marginBottom: '10px', color: 'var(--ink)', letterSpacing: '-0.02em' }}>
            {activeSection.title}
          </h1>

          {/* Article Summary Lead */}
          <p style={{ color: 'var(--ink-muted)', fontSize: '1.02rem', marginBottom: '28px', paddingBottom: '20px', borderBottom: '1px solid var(--border)' }}>
            {activeSection.summary}
          </p>

          {/* Render AST Tokens from Marked Lexer */}
          <div className="doc-content" style={{ lineHeight: '1.7', color: 'var(--ink)' }}>
            {tokens.map((token, tIdx) => {
              if (token.type === 'space') return null;

              // Headings
              if (token.type === 'heading') {
                if (token.depth <= 3) {
                  return (
                    <h2
                      key={tIdx}
                      style={{
                        fontSize: '1.35rem',
                        fontWeight: 700,
                        marginTop: '34px',
                        marginBottom: '14px',
                        paddingLeft: '12px',
                        borderLeft: '4px solid var(--accent)',
                        color: 'var(--ink)'
                      }}
                      dangerouslySetInnerHTML={renderInline(token.text)}
                    />
                  );
                }
                return (
                  <h3
                    key={tIdx}
                    style={{
                      fontSize: '1.1rem',
                      fontWeight: 600,
                      marginTop: '24px',
                      marginBottom: '10px',
                      color: 'var(--accent)'
                    }}
                    dangerouslySetInnerHTML={renderInline(token.text)}
                  />
                );
              }

              // Fenced Code Block
              if (token.type === 'code') {
                return (
                  <div key={tIdx} style={{ position: 'relative', margin: '20px 0' }}>
                    <div style={{
                      display: 'flex',
                      justify: 'space-between',
                      alignItems: 'center',
                      background: '#17212B',
                      padding: '7px 16px',
                      borderTopLeftRadius: 'var(--radius-sm)',
                      borderTopRightRadius: 'var(--radius-sm)',
                      border: '1px dashed #24A1DE',
                      borderBottom: 'none',
                      fontSize: '0.75rem',
                      color: '#708499',
                      fontFamily: 'var(--font-mono)'
                    }}>
                      <span>{token.lang || 'code'}</span>
                      <button
                        onClick={() => copyToClipboard(token.text, tIdx)}
                        style={{ background: 'none', border: 'none', color: '#708499', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        {copiedIndex === tIdx ? <Check size={13} color="#24A1DE" /> : <Copy size={13} />}
                        <span>{copiedIndex === tIdx ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <pre className="code-box dashed-code-panel" style={{ 
                      borderTopLeftRadius: 0, 
                      borderTopRightRadius: 0, 
                      marginTop: 0, 
                      background: '#17212B',
                      border: '1px dashed #24A1DE',
                      padding: '16px',
                      color: '#E8F5FD'
                    }}>
                      <code>{token.text}</code>
                    </pre>
                  </div>
                );
              }

              // Lists (Ordered or Unordered, with sub-list support)
              if (token.type === 'list') {
                const ListTag = token.ordered ? 'ol' : 'ul';
                return (
                  <ListTag key={tIdx} style={{ paddingLeft: '24px', marginBottom: '18px', color: 'var(--ink-muted)' }}>
                    {token.items.map((item, itemIdx) => (
                      <li key={itemIdx} style={{ marginBottom: '6px', fontSize: '0.95rem' }}>
                        {item.tokens && item.tokens.length > 0 ? (
                          item.tokens.map((subTok, sIdx) => renderToken(subTok, sIdx))
                        ) : (
                          <span dangerouslySetInnerHTML={renderInline(item.text)} />
                        )}
                      </li>
                    ))}
                  </ListTag>
                );
              }

              // Blockquotes
              if (token.type === 'blockquote') {
                return (
                  <blockquote
                    key={tIdx}
                    style={{
                      margin: '20px 0',
                      padding: '14px 18px',
                      background: 'var(--accent-soft)',
                      borderLeft: '4px solid var(--accent)',
                      borderRadius: '0 8px 8px 0',
                      fontSize: '0.94rem',
                      fontStyle: 'italic',
                      color: 'var(--ink)'
                    }}
                    dangerouslySetInnerHTML={renderInline(token.text)}
                  />
                );
              }

              // Paragraphs
              if (token.type === 'paragraph') {
                return (
                  <p
                    key={tIdx}
                    style={{ marginBottom: '16px', color: 'var(--ink-muted)', fontSize: '0.95rem' }}
                    dangerouslySetInnerHTML={renderInline(token.text)}
                  />
                );
              }

              // Fallback
              return (
                <div
                  key={tIdx}
                  style={{ marginBottom: '16px' }}
                  dangerouslySetInnerHTML={renderInline(token.text || '')}
                />
              );
            })}
          </div>

          {/* Previous / Next Article Navigation Cards */}
          <div style={{
            display: 'flex',
            justify: 'space-between',
            gap: '16px',
            marginTop: '44px',
            paddingTop: '24px',
            borderTop: '1px solid var(--border)'
          }}>
            {prevSection ? (
              <button
                onClick={() => {
                  handleSectionChange(prevSection.id);
                  window.scrollTo({ top: 80, behavior: 'smooth' });
                }}
                className="btn-pill btn-outline-pill"
                style={{ padding: '9px 16px', fontSize: '0.84rem', maxWidth: '240px' }}
              >
                <ArrowLeft size={14} />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Prev: {prevSection.title}</span>
              </button>
            ) : <div />}

            {nextSection && (
              <button
                onClick={() => {
                  handleSectionChange(nextSection.id);
                  window.scrollTo({ top: 80, behavior: 'smooth' });
                }}
                className="btn-pill btn-telegram"
                style={{ padding: '9px 18px', fontSize: '0.84rem', maxWidth: '260px' }}
              >
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Next: {nextSection.title}</span>
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </article>
      </div>

      <style>{`
        .doc-content strong { color: var(--ink); font-weight: 600; }
        .doc-content code {
          font-family: var(--font-mono);
          font-size: 0.84em;
          background: var(--accent-soft);
          color: var(--accent);
          padding: 2px 6px;
          border-radius: 4px;
          border: 1px solid rgba(36, 161, 222, 0.2);
        }
        .doc-content pre code {
          background: transparent !important;
          color: inherit !important;
          padding: 0 !important;
          border: none !important;
          font-size: 0.86rem !important;
        }
        .doc-content a {
          color: var(--accent);
          text-decoration: underline;
          font-weight: 500;
        }
        @media (max-width: 768px) {
          .mobile-docs-toggle { display: block !important; }
          .docs-grid { grid-template-columns: 1fr !important; }
          .docs-sidebar { display: none; }
          .docs-sidebar.mobile-open { display: block !important; position: static !important; margin-bottom: 16px; }
        }
      `}</style>
    </section>
  );
}
