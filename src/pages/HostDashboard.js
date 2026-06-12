import React, { useState, useEffect, useRef } from 'react';
import { hostServer } from '../renderer/hostServer';
import { generateUserCode, formatTime, ROLES } from '../shared/utils';
import MessageInput from '../messages/MessageInput';
import Icon from '../components/Icon';

export default function HostDashboard({ hostData, onShutdown, onSwitchToGuest }) {
  const [tab, setTab] = useState('home');
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [messages, setMessages] = useState([]);
  const [showAddUser, setShowAddUser] = useState(false);
  const [copied, setCopied] = useState(false);
  const [ipCopied, setIpCopied] = useState(false);
  const logEndRef = useRef(null);

  useEffect(() => {
    const onUsersUpdated = (e) => setUsers(e.detail.users);
    const onLog = (e) => setLogs(prev => [...prev, { ...e.detail, id: Date.now() + Math.random(), time: formatTime() }]);
    const onMsgsUpdated = () => setMessages(hostServer.messages.map(m => ({ ...m, id: m.id || Date.now() + Math.random() })));

    hostServer.addEventListener('users_updated', onUsersUpdated);
    hostServer.addEventListener('log', onLog);
    hostServer.addEventListener('messages_updated', onMsgsUpdated);

    setUsers(Array.from(hostServer.users.values()));
    setLogs(hostServer.logs.map(l => ({ ...l, id: l.id || Date.now() + Math.random(), time: l.time || formatTime() })));
    setMessages(hostServer.messages.map(m => ({ ...m, id: m.id || Date.now() + Math.random() })));

    return () => {
      hostServer.removeEventListener('users_updated', onUsersUpdated);
      hostServer.removeEventListener('log', onLog);
      hostServer.removeEventListener('messages_updated', onMsgsUpdated);
    };
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const copyCode = () => {
    navigator.clipboard.writeText(hostData.establishmentCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleShutdown = () => {
    if (window.confirm('Shut down the establishment? All guests will be disconnected.')) {
      hostServer.stop();
      onShutdown();
    }
  };

  const onlineCount = users.filter(u => u.status === 'online').length;

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
      {/* Left sidebar */}
      <div style={{
        width: 300, flexShrink: 0,
        background: 'var(--bg2)',
        borderRight: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column',
        padding: 24, gap: 0, overflow: 'auto',
      }}>
        {/* Establishment info */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <div style={{
              width: 8, height: 8, borderRadius: '50%', background: 'var(--accent3)',
              boxShadow: '0 0 8px var(--accent3)',
              animation: 'pulse-glow 2s infinite',
            }}/>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent3)', letterSpacing: '0.1em' }}>LIVE</span>
          </div>
          <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 4 }}>{hostData.establishmentName}</h2>
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>
            {onlineCount} of {users.length} users online
          </div>
        </div>

        {/* Code */}
        <div style={{ marginBottom: 24 }}>
          <div className="label">Establishment Code</div>
          <div style={{ position: 'relative' }}>
            <div className="code-display" style={{ fontSize: 22, letterSpacing: '0.25em' }}>
              {hostData.establishmentCode}
            </div>
            <button onClick={copyCode} style={{
              position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
              background: copied ? 'rgba(45,138,78,0.15)' : 'var(--bg4)',
              border: '1px solid var(--border)', borderRadius: 6,
              color: copied ? 'var(--accent3)' : 'var(--text2)',
              padding: '4px 10px', cursor: 'pointer', fontSize: 11, fontWeight: 600,
              transition: 'all 0.2s',
            }}><Icon name={copied ? 'check' : 'clipboard'} size={14} /></button>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 8 }}>Share this code with your guests</div>
        </div>

        {/* Server IP */}
        <div style={{ marginBottom: 24 }}>
          <div className="label">Your IP Address</div>
          <div style={{ position: 'relative' }}>
            <div className="code-display" style={{ fontSize: 16, letterSpacing: '0.05em' }}>
              {hostServer.localIP || 'localhost'}
            </div>
            <button onClick={() => {
              navigator.clipboard.writeText(hostServer.localIP || 'localhost');
              setIpCopied(true);
              setTimeout(() => setIpCopied(false), 2000);
            }} style={{
              position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
              background: ipCopied ? 'rgba(45,138,78,0.15)' : 'var(--bg4)',
              border: '1px solid var(--border)', borderRadius: 6,
              color: ipCopied ? 'var(--accent3)' : 'var(--text2)',
              padding: '4px 10px', cursor: 'pointer', fontSize: 11, fontWeight: 600,
              transition: 'all 0.2s',
            }}><Icon name={ipCopied ? 'check' : 'clipboard'} size={14} /></button>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 8 }}>Guests need this IP to connect on the same WiFi</div>
        </div>

        {/* Nav */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 'auto' }}>
          {[
            { id: 'home', label: 'Home', icon: <Icon name="home" /> },
            { id: 'messages', label: 'Messages', icon: <Icon name="chat" />, count: messages.length },
            { id: 'users', label: 'Users', icon: <Icon name="users" />, count: users.length },
            { id: 'logs', label: 'Activity Log', icon: <Icon name="clipboard" />, count: logs.length },
          ].map(item => (
            <button key={item.id} onClick={() => setTab(item.id)} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
              background: tab === item.id ? 'rgba(30,58,95,0.12)' : 'transparent',
              color: tab === item.id ? 'var(--text)' : 'var(--text2)',
              textAlign: 'left', fontSize: 14, fontWeight: tab === item.id ? 600 : 400,
              transition: 'all 0.15s', fontFamily: 'Inter, sans-serif',
            }}>
              <span>{item.icon}</span>
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.count !== undefined && (
                <span style={{
                  background: tab === item.id ? 'rgba(30,58,95,0.15)' : 'var(--bg3)',
                  color: tab === item.id ? 'var(--primary)' : 'var(--text3)',
                  fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 100,
                }}>{item.count}</span>
              )}
            </button>
          ))}
        </div>

        {/* Switch to Guest / Shutdown */}
        <div style={{ paddingTop: 20, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn btn-ghost" style={{ width: '100%' }} onClick={onSwitchToGuest}>
            → Switch to Guest Mode
          </button>
          <button className="btn btn-danger" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={handleShutdown}>
            <Icon name="stop" size={16} /> Shut Down
          </button>
        </div>
      </div>

      {/* Main panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {tab === 'home' && (
          <div style={{ flex: 1, overflow: 'auto', padding: '28px' }}>
            <div style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Dashboard</h2>
              <p style={{ fontSize: 13, color: 'var(--text2)' }}>Overview of your establishment</p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 28 }}>
              <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Online</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--accent3)' }}>{users.filter(u => u.status === 'online').length}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>users online</div>
              </div>
              <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Total Users</div>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{users.length}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>registered</div>
              </div>
              <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Messages</div>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{messages.length}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>total sent</div>
              </div>
              <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Activity Logs</div>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{logs.length}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>entries</div>
              </div>
            </div>

            {/* Recent Messages */}
            <div style={{ marginBottom: 24 }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Recent Messages</h3>
              {messages.length === 0 ? (
                <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '12px 0' }}>No messages yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {messages.slice(-5).reverse().map(msg => (
                    <div key={msg.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 6, background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: 'var(--text3)', flexShrink: 0 }}>
                        {(msg.from || '?').charAt(0).toUpperCase()}
                      </div>
                      <div style={{ flex: 1, overflow: 'hidden' }}>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>{msg.from}</div>
                        <div style={{ fontSize: 11, color: 'var(--text2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{msg.message}</div>
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text3)', flexShrink: 0 }}>
                        {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Activity */}
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Recent Activity</h3>
              {logs.length === 0 ? (
                <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '12px 0' }}>No activity yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {logs.slice(-5).reverse().map(log => (
                    <div key={log.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 6, background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Icon name="clipboard" size={14} />
                      </div>
                      <div style={{ flex: 1, fontSize: 12, color: 'var(--text2)' }}>{log.message}</div>
                      <div style={{ fontSize: 10, color: 'var(--text3)', flexShrink: 0 }}>{log.time}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {tab === 'messages' && <MessagesTab />}
        {tab === 'users' && (
          <UsersTab users={users} showAddUser={showAddUser} setShowAddUser={setShowAddUser} />
        )}
        {tab === 'logs' && <LogsTab logs={logs} logEndRef={logEndRef} />}
      </div>
    </div>
  );
}

// ─── MESSAGES TAB ──────────────────────────────────────────────────────────
const computeHostUnreadCounts = () => {
  const states = hostServer.readStates?.get('HOST') || {};
  const counts = {};
  for (const msg of hostServer.messages) {
    if (msg.timestamp == null) continue;
    const chatKey = msg.subjectId || '__general__';
    const lastRead = states[chatKey] || 0;
    if (msg.timestamp > lastRead) {
      counts[chatKey] = (counts[chatKey] || 0) + 1;
    }
  }
  return counts;
};

function MessagesTab() {
  const [msgs, setMsgs] = useState(() =>
    hostServer.messages.map(m => ({ ...m, id: m.id || Date.now() + Math.random() }))
  );
  const [chatSubject, setChatSubject] = useState(null);
  const [unreadCounts, setUnreadCounts] = useState(() => computeHostUnreadCounts());
  const chatSubjectRef = useRef(null);
  const pendingReadRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    chatSubjectRef.current = chatSubject;
  }, [chatSubject]);

  const markAsRead = (chatId) => {
    const key = chatId || '__general__';
    setUnreadCounts(prev => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    const chatMsgs = msgs.filter(m => {
      const msgKey = m.subjectId || '__general__';
      return msgKey === key;
    });
    const lastMsg = chatMsgs[chatMsgs.length - 1];
    if (lastMsg && lastMsg.timestamp != null) {
      hostServer.markRead('HOST', key, lastMsg.timestamp);
    }
  };

  const scheduleMarkRead = (chatId) => {
    if (pendingReadRef.current) {
      const prev = pendingReadRef.current;
      clearTimeout(prev.timer);
      setUnreadCounts(p => { const n = { ...p }; delete n[prev.key]; return n; });
      hostServer.markRead('HOST', prev.key, prev.timestamp);
    }
    const key = chatId || '__general__';
    const chatMsgs = msgs.filter(m => {
      const msgKey = m.subjectId || '__general__';
      return msgKey === key;
    });
    const lastMsg = chatMsgs[chatMsgs.length - 1];
    const timestamp = (lastMsg && lastMsg.timestamp != null) ? lastMsg.timestamp : Date.now();
    const timer = setTimeout(() => {
      setUnreadCounts(prev => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      hostServer.markRead('HOST', key, timestamp);
      if (pendingReadRef.current && pendingReadRef.current.timer === timer) {
        pendingReadRef.current = null;
      }
    }, 5000);
    pendingReadRef.current = { key, timestamp, timer };
  };

  const syncMsgs = () => {
    const newMsgs = hostServer.messages.map(m => ({ ...m, id: m.id || Date.now() + Math.random() }));
    const prevTimestamps = new Map();
    for (const m of msgs) {
      const key = m.subjectId || '__general__';
      const prev = prevTimestamps.get(key) || 0;
      if (m.timestamp > prev) prevTimestamps.set(key, m.timestamp);
    }
    const activeSubject = chatSubjectRef.current;
    const activeKey = activeSubject?._id || '__general__';
    for (const msg of newMsgs) {
      if (msg.timestamp == null) continue;
      const msgKey = msg.subjectId || '__general__';
      const maxPrev = prevTimestamps.get(msgKey) || 0;
      if (msg.timestamp > maxPrev) {
        if (msgKey !== activeKey) {
          setUnreadCounts(prev => ({ ...prev, [msgKey]: (prev[msgKey] || 0) + 1 }));
        }
      }
    }
    setMsgs(newMsgs);
  };

  useEffect(() => {
    hostServer.addEventListener('messages_updated', syncMsgs);
    return () => hostServer.removeEventListener('messages_updated', syncMsgs);
  }, []);

  const chatSubjects = [];
  const seen = {};
  for (const [, subjects] of hostServer.teacherSubjects) {
    for (const s of subjects) {
      if (!seen[s._id]) {
        seen[s._id] = true;
        chatSubjects.push({ _id: s._id, name: s.name });
      }
    }
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs]);

  const handleSend = (text) => {
    hostServer.broadcastMessage(text, chatSubject?._id || null);
  };

  const filteredMsgs = chatSubject
    ? msgs.filter(m => m.subjectId === chatSubject._id)
    : msgs.filter(m => !m.subjectId);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{
        padding: '12px 16px', borderBottom: '1px solid var(--border)',
        fontSize: 13, fontWeight: 600, color: 'var(--text2)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <span>Messages</span>
      </div>
      {chatSubjects.length > 0 && (
        <div style={{
          display: 'flex', gap: 4, padding: '8px 16px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg2)', overflowX: 'auto', flexShrink: 0,
        }}>
          <HostChatTabBtn
            label="General"
            active={chatSubject === null}
            onClick={() => { scheduleMarkRead(null); setChatSubject(null); }}
            count={unreadCounts['__general__']}
          />
          {chatSubjects.map(s => (
            <HostChatTabBtn
              key={s._id}
              label={s.name}
              active={chatSubject?._id === s._id}
              onClick={() => { scheduleMarkRead(s._id); setChatSubject(s); }}
              count={unreadCounts[s._id]}
            />
          ))}
        </div>
      )}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ flex: 1, overflow: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredMsgs.length === 0 ? (
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', color: 'var(--text3)',
            }}>
              <div style={{ marginBottom: 12 }}><Icon name="chat" size={32} /></div>
              <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text2)' }}>No messages yet</div>
              <div style={{ fontSize: 13 }}>Send a broadcast or wait for guests to message.</div>
            </div>
          ) : (() => {
            const chatKey = chatSubject?._id || '__general__';
            const lastRead = (hostServer.readStates?.get('HOST') || {})[chatKey] || 0;
            let splitIdx = -1;
            if (lastRead > 0) {
              for (let j = 0; j < filteredMsgs.length; j++) {
                if (filteredMsgs[j].timestamp > lastRead) {
                  splitIdx = j;
                  break;
                }
              }
            }
            return filteredMsgs.map((msg, i) => (
              <React.Fragment key={msg.id || i}>
                {i === splitIdx && (
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '4px 0', margin: '4px 0',
                  }}>
                    <hr style={{ flex: 1, border: 'none', borderTop: '1px solid var(--accent3)', opacity: 0.4 }} />
                    <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent3)', letterSpacing: '0.06em' }}>NEW</span>
                    <hr style={{ flex: 1, border: 'none', borderTop: '1px solid var(--accent3)', opacity: 0.4 }} />
                  </div>
                )}
                {msg.isHost ? (
                  <HostMessage msg={msg} />
                ) : (
                  <GuestMessage msg={msg} />
                )}
              </React.Fragment>
            ));
          })()}
          <div ref={endRef} />
        </div>
        <MessageInput onSend={handleSend} placeholder={chatSubject ? `Send to ${chatSubject.name}...` : 'Send a broadcast to all guests...'} />
      </div>
    </div>
  );
}

function HostMessage({ msg }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center' }}>
      <div style={{
        maxWidth: '70%', textAlign: 'center',
      }}>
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

function GuestMessage({ msg }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
      <div style={{ maxWidth: '70%' }}>
        <div style={{ fontSize: 10, color: 'var(--text3)', fontWeight: 600, marginBottom: 3 }}>
          {msg.from || 'Guest'}
        </div>
        <div style={{
          padding: '9px 14px',
          background: 'var(--bg3)',
          border: '1px solid var(--border)', borderRadius: 10,
          fontSize: 13, lineHeight: 1.5, color: 'var(--text)',
        }}>
          {msg.message}
        </div>
      </div>
      <button
        onClick={() => hostServer.removeMessage(msg)}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--danger)', fontSize: 16, padding: '4px', opacity: 0.4,
          lineHeight: 1, transition: 'opacity 0.15s',
        }}
        onMouseEnter={e => e.target.style.opacity = 1}
        onMouseLeave={e => e.target.style.opacity = 0.4}
        title="Remove message"
      ><Icon name="x" size={14} /></button>
    </div>
  );
}

// ─── USERS TAB ───────────────────────────────────────────────────────────────
function UsersTab({ users, showAddUser, setShowAddUser }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{
        padding: '20px 28px', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 700 }}>User Management</h3>
          <p style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>
            Create user codes and manage who can join
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowAddUser(true)}>
          + Add User
        </button>
      </div>

      {showAddUser && <AddUserPanel onClose={() => setShowAddUser(false)} />}

      <div style={{ flex: 1, overflow: 'auto', padding: 28 }}>
        {users.length === 0 ? (
          <EmptyState
            icon={<Icon name="user" size={36} />}
            title="No users yet"
            desc="Add users above to generate their access codes."
          />
        ) : (() => {
          const nonHost = users.filter(u => u.userCode !== 'HOST');
          const isTeacher = (u) => u.role === 'teacher' || u.role === 'manager';
          const isStudent = (u) => !u.role || u.role === 'student';

          const onlineTeachers = nonHost.filter(u => u.status === 'online' && isTeacher(u));
          const onlineStudents = nonHost.filter(u => u.status === 'online' && isStudent(u));
          const offlineTeachers = nonHost.filter(u => u.status !== 'online' && isTeacher(u));
          const offlineStudents = nonHost.filter(u => u.status !== 'online' && isStudent(u));

          const sections = [
            { label: 'Online', color: 'var(--accent3)', groups: [
              { sublabel: 'Teachers', users: onlineTeachers },
              { sublabel: 'Students', users: onlineStudents },
            ]},
            { label: 'Offline', color: 'var(--text3)', groups: [
              { sublabel: 'Teachers', users: offlineTeachers },
              { sublabel: 'Students', users: offlineStudents },
            ]},
          ];

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              {sections.map(section => {
                const hasUsers = section.groups.some(g => g.users.length > 0);
                if (!hasUsers) return null;
                return (
                  <div key={section.label}>
                    <div style={{
                      fontSize: 13, fontWeight: 700, color: section.color,
                      marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8,
                    }}>
                      <span style={{
                        width: 8, height: 8, borderRadius: '50%',
                        background: section.color, flexShrink: 0,
                      }} />
                      {section.label}
                    </div>
                    {section.groups.map(group => {
                      if (group.users.length === 0) return null;
                      return (
                        <div key={group.sublabel} style={{ marginBottom: 16 }}>
                          <div style={{
                            fontSize: 11, fontWeight: 600, color: 'var(--text3)',
                            textTransform: 'uppercase', letterSpacing: '0.06em',
                            marginBottom: 8, paddingLeft: 4,
                          }}>
                            {group.sublabel} ({group.users.length})
                          </div>
                          <div style={{ display: 'grid', gap: 12 }}>
                            {group.users.map(user => (
                              <UserCard key={user.userCode} user={user} />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
    </div>
  );
}

function AddUserPanel({ onClose }) {
  const [roleType, setRoleType] = useState('student');
  const [form, setForm] = useState({ name: '', contact: '', grade: 'Grade 0' });
  const [generated, setGenerated] = useState(null);
  const [error, setError] = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const gradeOptions = ['Grade 0', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'];

  const handleGenerate = () => {
    if (!form.name.trim()) { setError('Name is required.'); return; }
    if (!form.contact.trim()) { setError('Phone/email is required.'); return; }
    if (roleType === 'student' && !form.grade.trim()) { setError('Grade is required.'); return; }

    const gradeVal = roleType === 'teacher' ? '' : form.grade.trim();
    const userCode = generateUserCode(form.name.trim(), form.contact.trim(), gradeVal || 'TCH');
    const userInfo = { name: form.name.trim(), contact: form.contact.trim(), grade: gradeVal, userCode };
    hostServer.addUser(userInfo, roleType);
    setGenerated({ ...userInfo, roleType });
    setError('');
  };

  if (generated) {
    return (
      <div style={{
        margin: '0 28px', padding: 20, borderRadius: 12,
        background: 'rgba(45,138,78,0.07)', border: '1px solid rgba(45,138,78,0.2)',
        marginBottom: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ fontWeight: 700, color: 'var(--accent3)', display: 'flex', alignItems: 'center', gap: 6 }}><Icon name="check" size={16} /> User code generated!</div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Done</button>
        </div>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <div className="label">Name</div>
            <div style={{ fontWeight: 600 }}>{generated.name}</div>
          </div>
          <div>
            <div className="label">Contact</div>
            <div style={{ fontWeight: 600 }}>{generated.contact}</div>
          </div>
          {generated.roleType === 'student' ? (
            <div>
              <div className="label">Grade</div>
              <div style={{ fontWeight: 600 }}>{generated.grade}</div>
            </div>
          ) : (
            <div>
              <div className="label">Role</div>
              <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{generated.roleType}</div>
            </div>
          )}
          <div>
            <div className="label">User Code</div>
            <div style={{
              fontFamily: 'JetBrains Mono, monospace', fontWeight: 600,
              fontSize: 16, color: 'var(--accent2)', letterSpacing: '0.1em',
            }}>{generated.userCode}</div>
          </div>
          <button
            className="btn btn-success btn-sm"
            onClick={() => { setGenerated(null); setForm({ name: '', contact: '', grade: 'Grade 0' }); setRoleType('student'); }}
          >+ Add Another</button>
        </div>
      </div>
    );
  }

  return (
      <div style={{
        margin: '12px 28px 0', padding: 24, borderRadius: 12,
        background: 'var(--bg2)', border: '1px solid var(--border)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <h4 style={{ fontWeight: 700 }}>Add User</h4>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button
          className={`btn btn-sm ${roleType === 'student' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setRoleType('student')}
          style={{ display: 'flex', alignItems: 'center', gap: 4 }}
        ><Icon name="user" size={14} /> Student</button>
        <button
          className={`btn btn-sm ${roleType === 'teacher' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setRoleType('teacher')}
          style={{ display: 'flex', alignItems: 'center', gap: 4 }}
        ><Icon name="books" size={14} /> Teacher</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16 }}>
        <div className="field" style={{ margin: 0 }}>
          <label className="label">Full Name *</label>
          <input className="input" placeholder="Jane Smith" value={form.name} onChange={e => set('name', e.target.value)} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label className="label">Phone / Email *</label>
          <input className="input" placeholder="+1 555-0100 or jane@..." value={form.contact} onChange={e => set('contact', e.target.value)} />
        </div>
        {roleType === 'student' && (
          <div className="field" style={{ margin: 0 }}>
            <label className="label">Grade *</label>
            <select
              className="input"
              value={form.grade}
              onChange={e => set('grade', e.target.value)}
              style={{ fontFamily: 'Inter, sans-serif' }}
            >
              {gradeOptions.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
        )}
      </div>
      {error && <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 12 }}>{error}</div>}
        <button className="btn btn-primary" style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 6 }} onClick={handleGenerate}>
          <Icon name="bolt" size={16} /> Generate Code
        </button>
    </div>
  );
}

function UserCard({ user }) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [showMute, setShowMute] = useState(false);
  const [muteMinutes, setMuteMinutes] = useState(5);
  const isOnline = user.status === 'online';
  const isMuted = user.mutedUntil && user.mutedUntil > Date.now();
  const mutedRemaining = isMuted ? Math.round((user.mutedUntil - Date.now()) / 60000) : 0;
  const isHost = user.role === 'host';
  const gradeNum = user.role === 'student' ? parseInt(user.grade?.replace('Grade ', ''), 10) : -1;
  const canPromote = gradeNum >= 0 && gradeNum < 5;

  const copyUserCode = () => {
    navigator.clipboard.writeText(user.userCode).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    });
  };

  const handleMute = () => {
    if (muteMinutes > 0) {
      hostServer.muteUser(user.userCode, muteMinutes);
      setShowMute(false);
    }
  };

  return (
    <div style={{
      background: 'var(--bg2)', border: `1px solid ${isMuted ? 'rgba(201,168,76,0.3)' : isOnline ? 'rgba(45,138,78,0.2)' : 'var(--border)'}`,
      borderRadius: 12, padding: '16px 20px',
      display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap',
      transition: 'border-color 0.2s',
    }}>
      <div style={{
        width: 40, height: 40, borderRadius: 10, flexShrink: 0,
        background: isMuted ? 'rgba(201,168,76,0.1)' : isOnline ? 'rgba(45,138,78,0.1)' : 'var(--bg3)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 16, fontWeight: 700,
        color: isMuted ? 'var(--accent2)' : isOnline ? 'var(--accent3)' : 'var(--text3)',
      }}>
        {user.name.charAt(0).toUpperCase()}
      </div>

      <div style={{ flex: 1, minWidth: 120 }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 2 }}>{user.name}</div>
        <div style={{ fontSize: 12, color: 'var(--text2)' }}>{user.contact}{user.grade ? ` · ${user.grade}` : ''}</div>
        {isMuted && (
          <div style={{ fontSize: 11, color: 'var(--accent2)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="muted" size={14} /> Muted — {mutedRemaining}m remaining</div>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="label" style={{ marginBottom: 2 }}>User Code</div>
          <div style={{
            fontFamily: 'JetBrains Mono, monospace', fontSize: 14, fontWeight: 600,
            color: 'var(--accent2)', letterSpacing: '0.1em',
          }}>{user.userCode}</div>
        </div>

        <button
          onClick={copyUserCode}
          className="btn btn-ghost btn-sm"
          style={{ color: copiedCode ? 'var(--accent3)' : 'var(--text2)' }}
        >{copiedCode ? <Icon name="check" size={14} /> : 'Copy'}</button>

        {canPromote && (
          <button
            className="btn btn-ghost btn-sm"
            style={{ color: 'var(--accent3)', display: 'flex', alignItems: 'center', gap: 4 }}
            onClick={() => hostServer.promoteGrade(user.userCode)}
          ><Icon name="chevron-up" size={14} /> Promote</button>
        )}

        {isMuted && (
          <button className="btn btn-ghost btn-sm" style={{ color: 'var(--accent2)', display: 'flex', alignItems: 'center', gap: 4 }} onClick={() => hostServer.unmuteUser(user.userCode)}>
            <Icon name="muted" size={14} /> Unmute
          </button>
        )}

        {!isHost && (
          <span style={{
            fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 100,
            background: user.role === 'teacher' || user.role === 'manager' ? 'rgba(201,168,76,0.12)' : 'rgba(30,58,95,0.12)',
            color: user.role === 'teacher' || user.role === 'manager' ? 'var(--accent2)' : 'var(--primary)',
            letterSpacing: '0.02em', textTransform: 'capitalize',
          }}>
            {user.role === 'teacher' ? 'Teacher' : user.role === 'manager' ? 'Manager' : 'Student'}
          </span>
        )}
        <span className={`badge ${isOnline ? 'badge-online' : 'badge-offline'}`}>
          <span className={`dot ${isOnline ? 'dot-online' : 'dot-offline'}`}/>
          {isHost ? 'Host' : isOnline ? 'Online' : 'Offline'}
        </span>

        {!isHost && (
          <select
            value={user.role || ROLES.STUDENT}
            onChange={e => hostServer.setUserRole(user.userCode, e.target.value)}
            style={{
              padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)',
              fontSize: 11, fontWeight: 600, fontFamily: 'Inter, sans-serif',
              background: 'var(--bg2)', color: 'var(--text2)', cursor: 'pointer',
            }}
          >
            <option value={ROLES.STUDENT}>Student</option>
            <option value={ROLES.TEACHER}>Teacher</option>
            <option value={ROLES.MANAGER}>Manager</option>
          </select>
        )}

        {!isHost && isOnline && !showMute && (
          <button className="btn btn-ghost btn-sm" onClick={() => setShowMute(true)}>Mute</button>
        )}

        {!isHost && showMute && (
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <input
              type="number" min={1} max={1440}
              value={muteMinutes}
              onChange={e => setMuteMinutes(Math.max(1, parseInt(e.target.value) || 1))}
              style={{
                width: 50, padding: '3px 6px', fontSize: 11, borderRadius: 4,
                border: '1px solid var(--border)', fontFamily: 'Inter, sans-serif',
              }}
            />
            <span style={{ fontSize: 11, color: 'var(--text3)' }}>min</span>
            <button className="btn btn-success btn-sm" onClick={handleMute}>OK</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowMute(false)}><Icon name="x" size={14} /></button>
          </div>
        )}

        {!isHost && isOnline && (
          <button
            className="btn btn-danger btn-sm"
            onClick={() => hostServer.kickGuest(user.userCode)}
          >Kick</button>
        )}

        {!isHost && (
          <button
            className="btn btn-ghost btn-sm"
            style={{ color: 'var(--danger)' }}
            onClick={() => hostServer.removeUser(user.userCode)}
          >Remove</button>
        )}
      </div>
    </div>
  );
}

// ─── LOGS TAB ────────────────────────────────────────────────────────────────
function LogsTab({ logs, logEndRef }) {
  const typeStyles = {
    join: { color: 'var(--accent3)', icon: <Icon name="chevron-right" size={14} /> },
    leave: { color: 'var(--warn)', icon: <Icon name="chevron-left" size={14} /> },
    broadcast: { color: 'var(--accent2)', icon: <Icon name="broadcast" size={14} /> },
    message: { color: 'var(--text2)', icon: <Icon name="chat" size={14} /> },
    moderation: { color: 'var(--accent2)', icon: <Icon name="muted" size={14} /> },
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '20px 28px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <h3 style={{ fontSize: 18, fontWeight: 700 }}>Activity Log</h3>
        <p style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>Real-time events from your establishment</p>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '16px 28px' }}>
        {logs.length === 0 ? (
          <EmptyState icon={<Icon name="clipboard" size={36} />} title="No activity yet" desc="Events will appear here as guests join and interact." />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {logs.map(log => {
              const s = typeStyles[log.type] || typeStyles.message;
              return (
                <div key={log.id} style={{
                  display: 'flex', gap: 12, alignItems: 'baseline',
                  padding: '8px 12px', borderRadius: 8,
                  background: 'var(--bg2)',
                  animation: 'fadeIn 0.2s ease',
                }}>
                  <span style={{ fontSize: 12, color: 'var(--text3)', fontFamily: 'JetBrains Mono, monospace', flexShrink: 0 }}>
                    {log.time}
                  </span>
                  <span style={{ color: s.color, flexShrink: 0 }}>{s.icon}</span>
                  <span style={{ fontSize: 13, color: 'var(--text2)' }}>{log.message}</span>
                </div>
              );
            })}
            <div ref={logEndRef} />
          </div>
        )}
      </div>
    </div>
  );
}

function HostChatTabBtn({ label, active, onClick, count }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '4px 12px', borderRadius: 100, border: 'none', cursor: 'pointer',
        background: active ? 'rgba(30,58,95,0.12)' : 'transparent',
        color: active ? 'var(--primary)' : 'var(--text2)',
        fontSize: 12, fontWeight: active ? 600 : 400, whiteSpace: 'nowrap',
        fontFamily: 'Inter, sans-serif',
        position: 'relative',
      }}
    >
      {label}
      {count > 0 && (
        <span style={{
          position: 'absolute', top: -4, right: -4,
          background: '#ef4444', color: '#fff',
          fontSize: 9, fontWeight: 700,
          minWidth: 16, height: 16,
          borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '0 4px',
          boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
        }}>{count}</span>
      )}
    </button>
  );
}

function EmptyState({ icon, title, desc }) {
  return (
    <div style={{ textAlign: 'center', padding: '60px 20px' }}>
      <div style={{ fontSize: 36, marginBottom: 12 }}>{icon}</div>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>{title}</div>
      <div style={{ fontSize: 13, color: 'var(--text2)' }}>{desc}</div>
    </div>
  );
}