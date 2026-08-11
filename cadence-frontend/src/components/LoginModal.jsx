import React, { useState } from 'react';
import axios from 'axios';
import { Send, KeyRound, AlertCircle, MessageSquare } from 'lucide-react';

export default function LoginModal({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState('username'); // 'username' | 'otp'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (!username.trim()) return;

    setLoading(true);
    setError('');
    try {
      await axios.post('/api/auth/request-otp', { telegram_username: username.trim() });
      setStep('otp');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to request login code');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;

    setLoading(true);
    setError('');
    try {
      const res = await axios.post('/api/auth/verify-otp', {
        telegram_username: username.trim(),
        code: code.trim(),
      });
      onLoginSuccess(res.data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid OTP code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(5, 7, 10, 0.85)',
      backdropFilter: 'blur(12px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '20px'
    }}>
      <div className="glass-card animate-fade-in" style={{ width: '100%', maxWidth: '420px', padding: '32px' }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <img 
            src="/cadence-logo.svg" 
            alt="Cadence Logo" 
            style={{ width: '64px', height: '64px', marginBottom: '12px', filter: 'drop-shadow(0 8px 24px var(--accent-glow))' }} 
          />
          <h2 style={{ fontSize: '1.5rem', fontWeight: '700' }}>Welcome to Cadence</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>
            {step === 'username' 
              ? 'Enter your Telegram username to receive a login code' 
              : `Enter the 6-digit code sent to @${username.replace(/^@/, '')} on Telegram`}
          </p>
        </div>

        {error && (
          <div style={{
            background: 'rgba(244, 63, 94, 0.1)',
            border: '1px solid rgba(244, 63, 94, 0.3)',
            color: 'var(--priority-high)',
            padding: '12px',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '20px'
          }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {step === 'username' ? (
          <form onSubmit={handleRequestOtp}>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Telegram Username
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="e.g. john_doe"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'Sending Code...' : (
                <>
                  <span>Send Code via Echo</span>
                  <Send size={16} />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                6-Digit Security Code
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="123456"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                autoFocus
                style={{ textAlign: 'center', letterSpacing: '0.3em', fontSize: '1.2rem' }}
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginBottom: '12px' }} disabled={loading}>
              {loading ? 'Verifying...' : (
                <>
                  <span>Verify & Login</span>
                  <KeyRound size={16} />
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ width: '100%' }}
              onClick={() => { setStep('username'); setError(''); }}
            >
              Back to Username
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
