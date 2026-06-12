import React from 'react';
import { formatTime } from '../shared/utils';
import Icon from '../components/Icon';

export default function MessageBubble({ msg, onDismiss }) {
  const isHost = msg.isHost;
  const isSelf = msg.isSelf;

  const bubbleClass = 'msg-bubble';

  if (msg.isSystem) {
    return (
      <div className={bubbleClass} style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
        <div style={{ maxWidth: '70%', display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{
            flex: 1, padding: '6px 12px',
            background: 'rgba(201,168,76,0.06)',
            border: '1px solid rgba(201,168,76,0.15)',
            borderRadius: 8,
            fontSize: 11, color: 'var(--text3)',
            textAlign: 'center',
          }}>
            {msg.message}
          </div>
          {onDismiss && (
            <button
              onClick={() => onDismiss(msg._id)}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                fontSize: 14, color: 'var(--text3)', padding: '2px 4px',
                lineHeight: 1, opacity: 0.6,
              }}
            >
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isHost) {
    return (
      <div className="msg-bubble" style={{ display: 'flex', justifyContent: 'center' }}>
        <div style={{ maxWidth: '70%', textAlign: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--accent2)', fontWeight: 600, marginBottom: 4, letterSpacing: '0.05em' }}>
            HOST BROADCAST
          </div>
          <div style={{
            padding: '10px 20px',
            background: 'rgba(201,168,76,0.08)',
            border: '1px solid rgba(201,168,76,0.2)',
            borderRadius: 10,
            fontSize: 13, lineHeight: 1.5, color: 'var(--text)',
          }}>
            {msg.message}
          </div>
          <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 4 }}>
            {formatTime(new Date(msg.timestamp || Date.now()))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="msg-bubble" style={{
      maxWidth: '75%',
      alignSelf: isSelf ? 'flex-end' : 'flex-start',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3,
        justifyContent: isSelf ? 'flex-end' : 'flex-start',
      }}>
        {!isSelf && msg.from && (
          <span style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 600 }}>{msg.from}</span>
        )}
        <span style={{ fontSize: 10, color: 'var(--text3)' }}>
          {formatTime(new Date(msg.timestamp || Date.now()))}
        </span>
      </div>
      <div style={{
        padding: '9px 14px',
        background: isSelf ? 'rgba(45,138,78,0.08)' : 'var(--bg3)',
        border: `1px solid ${isSelf ? 'rgba(45,138,78,0.15)' : 'var(--border)'}`,
        borderRadius: 10,
        fontSize: 13, lineHeight: 1.5,
        color: 'var(--text)',
      }}>
        {msg.message}
      </div>
    </div>
  );
}