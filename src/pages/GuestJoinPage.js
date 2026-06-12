import React, { useState, useEffect } from 'react';
import { guestClient } from '../renderer/guestClient';
import { get, set } from '../shared/storage';
import Icon from '../components/Icon';

const SAVED_EST_KEY = 'guest:lastEstablishment';
const SAVED_USER_KEY = 'guest:lastUserCode';

export default function GuestJoinPage({ onJoined, onBack, hostRunning, hostCode }) {
  const [estCode, setEstCode] = useState('');
  const [userCode, setUserCode] = useState('');
  const [serverIP, setServerIP] = useState('');
  const [status, setStatus] = useState('idle');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (hostCode) {
      setEstCode(hostCode);
    } else {
      const savedEst = get(SAVED_EST_KEY);
      if (savedEst) setEstCode(savedEst);
    }
    const savedUser = get(SAVED_USER_KEY);
    if (savedUser) setUserCode(savedUser);
    const savedIP = get('guest:lastServerIP');
    if (savedIP) setServerIP(savedIP);
  }, [hostCode]);

  const handleJoin = () => {
    if (!estCode.trim()) { setErrorMsg('Enter the establishment code.'); return; }
    if (!userCode.trim()) { setErrorMsg('Enter your user code.'); return; }
    if (!serverIP.trim()) { setErrorMsg('Enter the host server IP.'); return; }
    setStatus('connecting');
    setErrorMsg('');

    const relayUrl = `ws://${serverIP.trim()}:9876`;

    const onConnected = (e) => {
      cleanup();
      set(SAVED_EST_KEY, estCode.trim().toUpperCase());
      set(SAVED_USER_KEY, userCode.trim().toUpperCase());
      set('guest:lastServerIP', serverIP.trim());
      onJoined({ userInfo: e.detail.userInfo, establishmentName: e.detail.establishmentName, userCode: userCode.trim().toUpperCase() });
    };
    const onError = (e) => {
      cleanup();
      setStatus('error');
      setErrorMsg(e.detail.reason);
    };

    const cleanup = () => {
      guestClient.removeEventListener('connected', onConnected);
      guestClient.removeEventListener('connect_error', onError);
    };

    guestClient.addEventListener('connected', onConnected);
    guestClient.addEventListener('connect_error', onError);
    guestClient.connect(estCode.trim(), userCode.trim(), relayUrl);
  };

  const formatCode = (val, setter) => {
    setter(val.toUpperCase().replace(/[^A-Z0-9-]/g, '').substring(0, 8));
  };

  return (
    <div style={{
      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 40, overflow: 'auto',
    }}>
      <div style={{ width: '100%', maxWidth: 460 }}>
        <button className="btn btn-ghost btn-sm fade-up" onClick={onBack} style={{ marginBottom: 32 }}>
          ← {hostRunning ? 'Back to Dashboard' : 'Back'}
        </button>
        {hostRunning && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24,
            padding: '8px 14px', borderRadius: 8,
            background: 'rgba(45,138,78,0.08)', border: '1px solid rgba(45,138,78,0.2)',
            fontSize: 12, color: 'var(--accent3)',
          }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent3)', flexShrink: 0 }}/>
            Host is running — Code: <strong>{hostCode}</strong>
          </div>
        )}

        <div className="fade-up-1" style={{ marginBottom: 32 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            padding: '4px 12px', borderRadius: 100,
            background: 'rgba(45,138,78,0.1)', border: '1px solid rgba(45,138,78,0.2)',
            fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--accent3)',
            marginBottom: 16,
          }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent3)' }}/>
            GUEST MODE
          </div>
          <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 8 }}>
            Join an establishment
          </h2>
          <p style={{ color: 'var(--text2)', fontSize: 14, lineHeight: 1.6 }}>
            You'll need two codes from your host: the establishment code and your personal user code.
          </p>
        </div>

        <div className="fade-up-2" style={{
          background: 'var(--bg2)', border: '1px solid var(--border)',
          borderRadius: 16, padding: 32,
        }}>
          <div className="field">
            <label className="label">Establishment Code</label>
            <input
              className="input"
              placeholder="e.g. A3K9PX"
              value={estCode}
              onChange={e => { formatCode(e.target.value, setEstCode); setErrorMsg(''); }}
              style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 18, letterSpacing: '0.15em', textAlign: 'center' }}
            />
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 6 }}>6-character code from the host</div>
          </div>

          <div className="field">
            <label className="label">Your User Code</label>
            <input
              className="input"
              placeholder="e.g. JAN-4821"
              value={userCode}
              onChange={e => { formatCode(e.target.value, setUserCode); setErrorMsg(''); }}
              onKeyDown={e => e.key === 'Enter' && handleJoin()}
              style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 18, letterSpacing: '0.15em', textAlign: 'center' }}
            />
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 6 }}>Given to you by the host</div>
          </div>

          <div className="field">
            <label className="label">Host Server IP</label>
            <input
              className="input"
              placeholder="e.g. 192.168.1.100"
              value={serverIP}
              onChange={e => { setServerIP(e.target.value); setErrorMsg(''); }}
              onKeyDown={e => e.key === 'Enter' && handleJoin()}
              style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 16, letterSpacing: '0.05em', textAlign: 'center' }}
            />
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 6 }}>The IP address of the computer running the host — ask the host</div>
          </div>

          {errorMsg && (
            <div style={{
              background: 'rgba(197,48,48,0.08)', border: '1px solid rgba(197,48,48,0.2)',
              borderRadius: 8, padding: '10px 14px',
              color: 'var(--danger)', fontSize: 13, marginBottom: 16,
            }}><Icon name="warning" size={16} /> {errorMsg}</div>
          )}

          <button
            className="btn btn-success"
            onClick={handleJoin}
            disabled={status === 'connecting'}
            style={{ width: '100%', fontSize: 15, padding: '14px 0' }}
          >
            {status === 'connecting' ? (
              <><Spinner /> Connecting...</>
            ) : (
              <>→ Join Establishment</>
            )}
          </button>
        </div>

        <div className="fade-up-3" style={{
          marginTop: 20, padding: 16,
          background: 'var(--bg2)', borderRadius: 12, border: '1px solid var(--border)',
        }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', letterSpacing: '0.08em', marginBottom: 8, textTransform: 'uppercase' }}>
            How to connect
          </div>
          <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.8 }}>
            1. Ask your host for the <span style={{ color: 'var(--accent2)', fontWeight: 600 }}>establishment code</span><br/>
            2. The host will generate a <span style={{ color: 'var(--accent2)', fontWeight: 600 }}>user code</span> for you using your name and info<br/>
            3. Enter the host computer's <span style={{ color: 'var(--accent2)', fontWeight: 600 }}>IP address</span> on the local network (e.g. 192.168.x.x)
          </div>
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