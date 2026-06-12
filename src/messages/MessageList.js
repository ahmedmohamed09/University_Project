import React, { useRef, useEffect } from 'react';
import MessageBubble from './MessageBubble';
import Icon from '../components/Icon';

export default function MessageList({ messages, emptyText, emptyIcon, onDismiss, newSince, highlightMsgId }) {
  const endRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (highlightMsgId) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, highlightMsgId]);

  useEffect(() => {
    if (!highlightMsgId) return;
    const el = listRef.current?.querySelector(`[data-msg-id="${highlightMsgId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('msg-highlight');
      const timer = setTimeout(() => el.classList.remove('msg-highlight'), 4000);
      return () => clearTimeout(timer);
    }
  }, [highlightMsgId]);

  if (!messages || messages.length === 0) {
    return (
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: 40, color: 'var(--text3)',
      }}>
        <div style={{ marginBottom: 12 }}>{emptyIcon || <Icon name="chat" size={32} />}</div>
        <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text2)' }}>No messages yet</div>
        <div style={{ fontSize: 13 }}>{emptyText || 'Messages will appear here.'}</div>
      </div>
    );
  }

  const newSinceNum = (newSince > 0) ? newSince : 0;
  let splitIndex = -1;
  if (newSinceNum > 0) {
    for (let i = 0; i < messages.length; i++) {
      if (messages[i].timestamp > newSinceNum) {
        splitIndex = i;
        break;
      }
    }
  }

  return (
    <div ref={listRef} style={{
      flex: 1, overflow: 'auto', padding: 16,
      display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      {messages.map((msg, i) => (
        <React.Fragment key={msg.id || msg._id || i}>
          {i === splitIndex && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '4px 0', margin: '4px 0',
            }}>
              <hr style={{ flex: 1, border: 'none', borderTop: '1px solid var(--accent3)', opacity: 0.4 }} />
              <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent3)', letterSpacing: '0.06em' }}>NEW</span>
              <hr style={{ flex: 1, border: 'none', borderTop: '1px solid var(--accent3)', opacity: 0.4 }} />
            </div>
          )}
          <div data-msg-id={msg.id} style={{ display: 'flex', flexDirection: 'column' }}>
            <MessageBubble msg={msg} onDismiss={onDismiss} />
          </div>
        </React.Fragment>
      ))}
      <div ref={endRef} />
    </div>
  );
}
