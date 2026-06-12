import React, { useState, useEffect } from 'react';
import EstablishmentStore from '../shared/EstablishmentStore';

export default function LandingPage({ onChoose, onReopen }) {
  const [saved, setSaved] = useState([]);

  useEffect(() => {
    setSaved(EstablishmentStore.listAll());
    const interval = setInterval(() => {
      setSaved(EstablishmentStore.listAll());
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div style={{
      flex: 1, display: 'flex', overflow: 'hidden',
    }}>
      {/* Left: Role selection */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: 40, position: 'relative', overflow: 'hidden',
      }}>
        <div style={{
          position: 'absolute', inset: 0,
          backgroundImage: `
            linear-gradient(rgba(30,58,95,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(30,58,95,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px', pointerEvents: 'none',
        }}/>
        <div style={{
          position: 'absolute', width: 400, height: 400, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(30,58,95,0.08) 0%, transparent 70%)',
          top: '10%', left: '15%', pointerEvents: 'none',
        }}/>
        <div style={{
          position: 'absolute', width: 300, height: 300, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(45,138,78,0.06) 0%, transparent 70%)',
          bottom: '10%', right: '15%', pointerEvents: 'none',
        }}/>

        <div style={{ position: 'relative', textAlign: 'center', maxWidth: 520 }}>
          <div className="fade-up" style={{ marginBottom: 20 }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" style={{ margin: '0 auto' }}>
              <path d="M12 2L2 7l10 5 10-5-10-5z" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M2 17l10 5 10-5" stroke="var(--accent2)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M2 12l10 5 10-5" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.5"/>
            </svg>
          </div>

          <h1 className="fade-up-1" style={{
            fontSize: 44, fontWeight: 800, letterSpacing: '-0.03em',
            background: 'linear-gradient(135deg, var(--text) 40%, var(--accent2))',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            marginBottom: 8,
          }}>NEXUS</h1>

          <p className="fade-up-2" style={{
            fontSize: 14, color: 'var(--text2)', marginBottom: 40, lineHeight: 1.6,
          }}>
            Establishment management for schools and universities
          </p>

          <div className="fade-up-3" style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
            <RoleCard
              role="host" title="HOST" subtitle="Open an establishment"
              description="Create your space, generate user codes, and manage everyone who joins."
              icon={<HostIcon />} color="var(--primary)" glowColor="rgba(30,58,95,0.2)"
              onClick={() => onChoose('host')}
            />
            <RoleCard
              role="guest" title="GUEST" subtitle="Join an establishment"
              description="Enter your establishment and user codes to connect."
              icon={<GuestIcon />} color="var(--accent3)" glowColor="rgba(45,138,78,0.15)"
              onClick={() => onChoose('guest')}
            />
          </div>
        </div>
      </div>

      {/* Right: Saved establishments */}
      {saved.length > 0 && (
        <div style={{
          width: 300, flexShrink: 0,
          background: 'var(--bg2)', borderLeft: '1px solid var(--border)',
          padding: 24, overflow: 'auto',
        }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 16 }}>
            Saved Establishments
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {saved.map(est => (
              <div key={est.establishmentCode} style={{
                background: 'var(--bg3)', borderRadius: 8, padding: '14px 16px',
                border: '1px solid var(--border)',
              }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>{est.establishmentName}</div>
                <div style={{ fontSize: 12, color: 'var(--text3)', fontFamily: 'JetBrains Mono, monospace', marginBottom: 8 }}>
                  {est.establishmentCode}
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--text2)', marginBottom: 12 }}>
                  <span>{est.userCount} users</span>
                  <span>{est.logCount} events</span>
                </div>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => onReopen(est.establishmentCode)}
                >
                  Reopen
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RoleCard({ title, subtitle, description, icon, color, glowColor, onClick }) {
  const [hovered, setHovered] = React.useState(false);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: 230, padding: '24px 20px',
        background: hovered ? 'var(--bg3)' : 'var(--bg2)',
        border: `1px solid ${hovered ? color + '40' : 'var(--border)'}`,
        borderRadius: 12, cursor: 'pointer', textAlign: 'left',
        transition: 'all 0.2s',
        transform: hovered ? 'translateY(-3px)' : 'translateY(0)',
        boxShadow: hovered ? `0 12px 30px ${glowColor}` : 'none',
      }}
    >
      <div style={{
        width: 42, height: 42, borderRadius: 10,
        background: color + '15', display: 'flex', alignItems: 'center', justifyContent: 'center',
        marginBottom: 16, color, transition: 'background 0.2s',
        ...(hovered ? { background: color + '25' } : {}),
      }}>
        {icon}
      </div>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color, marginBottom: 3 }}>{title}</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>{subtitle}</div>
      <div style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5 }}>{description}</div>
      <div style={{
        marginTop: 16, display: 'flex', alignItems: 'center', gap: 6,
        fontSize: 11, fontWeight: 600, color,
        opacity: hovered ? 1 : 0.5, transition: 'opacity 0.2s',
      }}>
        Get started <span style={{ fontSize: 14 }}>→</span>
      </div>
    </button>
  );
}

function HostIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function GuestIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
      <path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}