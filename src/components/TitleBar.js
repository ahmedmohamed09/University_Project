import React from 'react';

export default function TitleBar({ hostRunning, hostCode }) {
  return (
    <div style={{
      height: 32,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px',
      background: 'var(--bg)', borderBottom: '1px solid var(--border)',
      fontSize: 11, fontWeight: 600, color: 'var(--text3)',
      letterSpacing: '0.1em', userSelect: 'none', WebkitAppRegion: 'drag',
      flexShrink: 0,
    }}>
      <span>NEXUS</span>
      {hostRunning && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--primary)', boxShadow: '0 0 6px var(--primary)' }}/>
          <span style={{ color: 'var(--primary)' }}>Host: {hostCode}</span>
        </div>
      )}
    </div>
  );
}