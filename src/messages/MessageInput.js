import React, { useState } from 'react';

export default function MessageInput({ onSend, placeholder, disabled }) {
  const [value, setValue] = useState('');

  const handleSend = () => {
    if (!value.trim() || disabled) return;
    onSend(value.trim());
    setValue('');
  };

  return (
    <div style={{
      display: 'flex', gap: 8, padding: '12px 16px',
      borderTop: '1px solid var(--border)', background: 'var(--bg2)',
    }}>
      <input
        className="input"
        style={{ flex: 1 }}
        placeholder={placeholder || 'Type a message...'}
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
        disabled={disabled}
      />
      <button
        className="btn btn-primary btn-sm"
        onClick={handleSend}
        disabled={!value.trim() || disabled}
        style={{ padding: '8px 16px' }}
      >
        Send
      </button>
    </div>
  );
}