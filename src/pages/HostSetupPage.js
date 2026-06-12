import React, { useState } from 'react';
import { hostServer } from '../renderer/hostServer';

export default function HostSetupPage({ onStarted, onBack }) {
  const [name, setName] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const handleStart = () => {
    if (!name.trim()) { setError('Please enter an establishment name.'); return; }
    setStarting(true);
    const code = hostServer.start(name.trim());
    setTimeout(() => {
      onStarted({ establishmentName: name.trim(), establishmentCode: code });
    }, 600);
  };

  return (
    <div style={{
      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 40, overflow: 'auto',
    }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <button className="btn btn-ghost btn-sm fade-up" onClick={onBack} style={{ marginBottom: 32 }}>
          ← Back
        </button>

        <div className="fade-up-1" style={{ marginBottom: 32 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '4px 12px', borderRadius: 100,
            background: 'rgba(30,58,95,0.1)', border: '1px solid rgba(30,58,95,0.2)',
            fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--accent2)',
            marginBottom: 16,
          }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', animation: 'pulse-glow 2s infinite' }}/>
            HOST MODE
          </div>
          <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 8 }}>
            Open your establishment
          </h2>
          <p style={{ color: 'var(--text2)', fontSize: 14, lineHeight: 1.6 }}>
            Give your establishment a name. A unique code will be generated that guests use to find you.
          </p>
        </div>

        <div className="fade-up-2" style={{
          background: 'var(--bg2)', border: '1px solid var(--border)',
          borderRadius: 16, padding: 32,
        }}>
          <div className="field">
            <label className="label">Establishment Name</label>
            <input
              className="input"
              placeholder="e.g. Riverside Academy, Room 101, The Workshop..."
              value={name}
              onChange={e => { setName(e.target.value); setError(''); }}
              onKeyDown={e => e.key === 'Enter' && handleStart()}
              autoFocus
              style={{ fontSize: 15 }}
            />
            {error && <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 8 }}>{error}</div>}
          </div>

          <div style={{
            background: 'var(--bg3)', borderRadius: 10, padding: 16,
            marginBottom: 24, border: '1px solid var(--border)',
          }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', letterSpacing: '0.08em', marginBottom: 10, textTransform: 'uppercase' }}>
              What happens next
            </div>
            {[
              'A 6-character establishment code is generated',
              'You can create user codes for each member',
              'Guests join using both codes',
              'You manage everything from the dashboard',
            ].map((item, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 8 }}>
                <span style={{
                  width: 18, height: 18, borderRadius: '50%', background: 'rgba(30,58,95,0.15)',
                  color: 'var(--accent2)', fontSize: 10, fontWeight: 700, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 1,
                }}>{i + 1}</span>
                <span style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.5 }}>{item}</span>
              </div>
            ))}
          </div>

          <button
            className="btn btn-primary"
            onClick={handleStart}
            disabled={starting || !name.trim()}
            style={{ width: '100%', fontSize: 15, padding: '14px 0' }}
          >
            {starting ? (
              <><Spinner /> Starting server...</>
            ) : (
              <><ServerIcon /> Open Establishment</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ animation: 'spin 0.8s linear infinite' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" opacity="0.25"/>
      <path d="M12 2a10 10 0 0110 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  );
}

function ServerIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <path d="M5 12H19M5 12C3.89543 12 3 11.1046 3 10V6C3 4.89543 3.89543 4 5 4H19C20.1046 4 21 4.89543 21 6V10C21 11.1046 20.1046 12 19 12M5 12C3.89543 12 3 12.8954 3 14V18C3 19.1046 3.89543 20 5 20H19C20.1046 20 21 19.1046 21 18V14C21 12.8954 20.1046 12 19 12M17 8H17.01M17 16H17.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}