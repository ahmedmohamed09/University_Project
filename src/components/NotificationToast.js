import React, { useEffect } from 'react';
import Icon from './Icon';

export default function NotificationToast({ notification, onDismiss, onClick }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <>
      <style>{`@keyframes notifSlideIn{from{transform:translateX(100%);opacity:0}to{transform:translateX(0);opacity:1}}`}</style>
      <div
        onClick={onClick}
        style={{
          position: 'fixed', top: 16, right: 16, zIndex: 1000,
          background: 'var(--bg2)',
          border: '1px solid var(--border)',
          borderRadius: 10,
          boxShadow: '0 4px 16px rgba(0,0,0,0.12), 0 1px 4px rgba(0,0,0,0.06)',
          padding: '12px 14px',
          width: 280,
          cursor: 'pointer',
          animation: 'notifSlideIn 0.25s ease',
        }}
      >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
            {notification.subjectName}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>
            {notification.teacherName}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>
            {notification.message}
          </div>
        </div>
        <button
          onClick={e => { e.stopPropagation(); onDismiss(); }}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--text3)', padding: 0, lineHeight: 1, marginLeft: 8,
          }}
        >
          <Icon name="x" size={14} />
        </button>
      </div>
      </div>
    </>
  );
}
