import React, { useState, useEffect, useRef, useCallback } from 'react';
import { guestClient } from '../renderer/guestClient';
import MessageList from '../messages/MessageList';
import MessageInput from '../messages/MessageInput';
import TeachingSubjectTab from './TeachingSubjectTab';
import StudentScheduleTab from './StudentScheduleTab';
import Icon from '../components/Icon';
import NotificationToast from '../components/NotificationToast';

export default function GuestDashboard({ guestData, onLeave }) {
  const [tab, setTab] = useState('home');
  const [messages, setMessages] = useState([]);
  const [onlineGuests, setOnlineGuests] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [kicked, setKicked] = useState(false);
  const [mutedUntil, setMutedUntil] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [role, setRole] = useState(guestClient.role || 'student');
  const [chatSubjects, setChatSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [notification, setNotification] = useState(null);
  const [navigateToSubjectId, setNavigateToSubjectId] = useState(null);
  const [scrollToMsgId, setScrollToMsgId] = useState(null);
  const selectedSubjectRef = useRef(null);
  const pendingReadRef = useRef(null);

  useEffect(() => {
    selectedSubjectRef.current = selectedSubject;
  }, [selectedSubject]);

  useEffect(() => {
    if (tab !== 'messages') {
      const key = selectedSubjectRef.current?._id || '__general__';
      if (pendingReadRef.current) {
        clearTimeout(pendingReadRef.current.timer);
        pendingReadRef.current = null;
      }
      setUnreadCounts(prev => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      const chatMsgs = messages.filter(m => {
        const msgKey = m.subjectId || '__general__';
        return msgKey === key;
      });
      const lastMsg = chatMsgs[chatMsgs.length - 1];
      if (lastMsg && lastMsg.timestamp != null) {
        guestClient.markRead(key, lastMsg.timestamp);
      }
    }
  }, [tab]);

  const { userInfo } = guestData;
  const isMuted = mutedUntil !== null && mutedUntil > now;
  const mutedRemaining = isMuted ? mutedUntil - now : 0;
  const fmtRemaining = (ms) => {
    const totalMin = Math.floor(ms / 60000);
    if (totalMin >= 60) {
      const h = Math.floor(totalMin / 60);
      const m = totalMin % 60;
      return m > 0 ? `${h}h ${m}m` : `${h}h`;
    }
    return `${totalMin}m`;
  };

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setMessages((guestClient.messages || []).map(m => ({ ...m, id: m.id || Date.now() + Math.random() })));

    const computeUnreadCounts = () => {
      const msgList = guestClient.messages || [];
      const states = guestClient.readStates || {};
      const counts = {};
      for (const msg of msgList) {
        if (msg.timestamp == null) continue;
        const chatKey = msg.subjectId || '__general__';
        const lastRead = states[chatKey] || 0;
        if (msg.timestamp > lastRead) {
          counts[chatKey] = (counts[chatKey] || 0) + 1;
        }
      }
      return counts;
    };
    setUnreadCounts(computeUnreadCounts());

    const updateSubjects = (forcedRole) => {
      const r = forcedRole != null ? forcedRole : role;
      if (r === 'teacher' || r === 'manager') {
        setChatSubjects(guestClient.subjects || []);
      } else {
        const enrolled = (guestClient.enrolledIds || []);
        const all = (guestClient.allSubjects || []);
        const seen = {};
        const list = [];
        for (const s of all) {
          if (enrolled.includes(s._id) && s.subjectId && !seen[s.subjectId]) {
            seen[s.subjectId] = true;
            list.push({ _id: s.subjectId, name: s.subjectName, permissions: s.permissions || {} });
          }
        }
        setChatSubjects(list);
      }
    };

    updateSubjects();

    const onMessage = (e) => {
      const msg = e.detail;
      setMessages(prev => [...prev, { ...msg, id: Date.now() + Math.random() }]);
      if (msg.timestamp == null) return;
      const activeSubject = selectedSubjectRef.current;
      const chatKey = msg.subjectId || '__general__';
      const activeKey = activeSubject?._id || '__general__';
      if (chatKey !== activeKey) {
        const states = guestClient.readStates || {};
        const lastRead = states[chatKey] || 0;
        if (msg.timestamp > lastRead) {
          setUnreadCounts(prev => ({ ...prev, [chatKey]: (prev[chatKey] || 0) + 1 }));
        }
      }
    };
    const onGuestList = (e) => setOnlineGuests(e.detail.guests || []);
    const onUsersList = (e) => setAllUsers(e.detail.users || []);
    const onKicked = (e) => setKicked(true);
    const onMuted = (e) => setMutedUntil(e.detail.mutedUntil);
    const onUnmuted = () => setMutedUntil(null);
    const onMessageRemoved = (e) => {
      if (e.detail._id == null) return;
      setMessages(prev => prev.filter(m => m._id !== e.detail._id));
    };
    const onRoleChanged = (e) => {
      setRole(e.detail.role);
      updateSubjects(e.detail.role);
    };
    const onSubjectsChanged = () => updateSubjects();
    const onNotification = (e) => {
      const n = e.detail;
      setNotification({ ...n, id: Date.now() + Math.random() });
    };
    const onReadStates = () => {
      const msgList = guestClient.messages || [];
      const states = guestClient.readStates || {};
      const counts = {};
      for (const msg of msgList) {
        if (msg.timestamp == null) continue;
        const chatKey = msg.subjectId || '__general__';
        const lastRead = states[chatKey] || 0;
        if (msg.timestamp > lastRead) {
          counts[chatKey] = (counts[chatKey] || 0) + 1;
        }
      }
      setUnreadCounts(counts);
    };

    guestClient.addEventListener('message', onMessage);
    guestClient.addEventListener('guest_list_update', onGuestList);
    guestClient.addEventListener('users_list_updated', onUsersList);
    guestClient.addEventListener('kicked', onKicked);
    guestClient.addEventListener('muted', onMuted);
    guestClient.addEventListener('unmuted', onUnmuted);
    guestClient.addEventListener('message_removed', onMessageRemoved);
    guestClient.addEventListener('role_changed', onRoleChanged);
    guestClient.addEventListener('subjects_synced', onSubjectsChanged);
    guestClient.addEventListener('all_subjects_updated', onSubjectsChanged);
    guestClient.addEventListener('enrollment_updated', onSubjectsChanged);
    guestClient.addEventListener('read_states_updated', onReadStates);
    guestClient.addEventListener('notification', onNotification);

    return () => {
      guestClient.removeEventListener('message', onMessage);
      guestClient.removeEventListener('guest_list_update', onGuestList);
      guestClient.removeEventListener('users_list_updated', onUsersList);
      guestClient.removeEventListener('kicked', onKicked);
      guestClient.removeEventListener('muted', onMuted);
      guestClient.removeEventListener('unmuted', onUnmuted);
      guestClient.removeEventListener('message_removed', onMessageRemoved);
      guestClient.removeEventListener('role_changed', onRoleChanged);
      guestClient.removeEventListener('subjects_synced', onSubjectsChanged);
      guestClient.removeEventListener('all_subjects_updated', onSubjectsChanged);
      guestClient.removeEventListener('enrollment_updated', onSubjectsChanged);
      guestClient.removeEventListener('read_states_updated', onReadStates);
      guestClient.removeEventListener('notification', onNotification);
    };
  }, [role]);

  const handleSend = (text) => {
    if (isMuted) return;
    guestClient.sendMessage(text, selectedSubject?._id || null);
  };

  const handleNotificationClick = useCallback(() => {
    const n = notification;
    setNotification(null);
    setTab('schedule');
    if (n?.subjectId) setNavigateToSubjectId(n.subjectId);
  }, [notification]);

  const handleNotificationDismiss = useCallback(() => {
    setNotification(null);
  }, []);

  const dismissSystemMessage = (id) => {
    setMessages(prev => prev.filter(m => m._id !== id));
  };

  const markAsRead = (chatId) => {
    const key = chatId || '__general__';
    setUnreadCounts(prev => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    const chatMsgs = messages.filter(m => {
      const msgKey = m.subjectId || '__general__';
      return msgKey === key;
    });
    const lastMsg = chatMsgs[chatMsgs.length - 1];
    if (lastMsg && lastMsg.timestamp != null) {
      guestClient.markRead(key, lastMsg.timestamp);
    }
  };

  const scheduleMarkRead = (chatId) => {
    // Mark the previously pending chat as read immediately on leave
    if (pendingReadRef.current) {
      const prev = pendingReadRef.current;
      clearTimeout(prev.timer);
      setUnreadCounts(p => { const n = { ...p }; delete n[prev.key]; return n; });
      guestClient.markRead(prev.key, prev.timestamp);
    }
    const key = chatId || '__general__';
    const chatMsgs = messages.filter(m => {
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
      guestClient.markRead(key, timestamp);
      if (pendingReadRef.current && pendingReadRef.current.timer === timer) {
        pendingReadRef.current = null;
      }
    }, 5000);
    pendingReadRef.current = { key, timestamp, timer };
  };

  const filteredMessages = selectedSubject
    ? messages.filter(m => m.subjectId === selectedSubject._id)
    : messages.filter(m => !m.subjectId);

  const handleLeave = () => {
    guestClient.disconnect();
    onLeave();
  };

  if (kicked) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16 }}>
        <Icon name="prohibited" size={36} />
        <h3 style={{ fontWeight: 700 }}>You've been removed</h3>
        <p style={{ color: 'var(--text2)', fontSize: 14 }}>The host has removed you from the establishment.</p>
        <button className="btn btn-ghost" onClick={onLeave}>Return to Home</button>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {notification && (
        <NotificationToast
          notification={notification}
          onDismiss={handleNotificationDismiss}
          onClick={handleNotificationClick}
        />
      )}
      {/* Top bar */}
      <div style={{
        padding: '10px 20px', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
      }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)' }}/>
        <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--success)', letterSpacing: '0.06em' }}>CONNECTED</span>
        <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={handleLeave}>
          ← Leave
        </button>
      </div>

      {/* Main panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {tab === 'home' && (
          <div style={{ flex: 1, overflow: 'auto', padding: '24px' }}>
            <div style={{ marginBottom: 28 }}>
              <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Welcome, {guestData.userInfo?.name || role}!</h2>
              <p style={{ fontSize: 13, color: 'var(--text2)' }}>
                {role === 'teacher' || role === 'manager' ? 'Manage your subjects and students' : 'View your subjects and grades'}
              </p>
            </div>

            {/* Quick Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, marginBottom: 28 }}>
              <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Online</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--accent3)' }}>{onlineGuests.length}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>users online</div>
              </div>
              <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Total Users</div>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{allUsers.length}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>registered</div>
              </div>
              <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px' }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>Unread</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: Object.values(unreadCounts).reduce((a, b) => a + b, 0) > 0 ? 'var(--primary)' : 'inherit' }}>{Object.values(unreadCounts).reduce((a, b) => a + b, 0)}</div>
                <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>unread messages</div>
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
                    <div key={msg.id} onClick={() => { setScrollToMsgId(msg.id); if (msg.subjectId) { const cs = chatSubjects.find(s => s._id === msg.subjectId); if (cs) setSelectedSubject(cs); else setSelectedSubject(null); } else { setSelectedSubject(null); } setTab('messages'); }} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer', transition: 'all 0.15s' }} onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg3)'; }} onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg2)'; }}>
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

            {/* Recent Notification */}
            {notification && (
              <div>
                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Latest Notification</h3>
                <div style={{ padding: '14px', background: 'rgba(30,58,95,0.06)', border: '1px solid var(--primary)', borderRadius: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{notification.subjectName || 'Notification'}</div>
                  <div style={{ fontSize: 12, color: 'var(--text2)' }}>{notification.message}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'messages' && (
          <>
            <div style={{
              padding: '12px 16px', borderBottom: '1px solid var(--border)',
              fontSize: 13, fontWeight: 600, color: 'var(--text2)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <span>Messages</span>
              {isMuted && <span style={{ fontSize: 11, color: 'var(--accent2)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="muted" size={14} /> Muted</span>}
            </div>
            {chatSubjects.length > 0 && (
              <div style={{
                display: 'flex', gap: 4, padding: '8px 16px',
                borderBottom: '1px solid var(--border)',
                background: 'var(--bg2)', overflowX: 'auto', flexShrink: 0,
              }}>
                <ChatTabBtn
                  label="General"
                  active={selectedSubject === null}
                  onClick={() => { scheduleMarkRead(null); setSelectedSubject(null); }}
                  count={unreadCounts['__general__']}
                />
                {chatSubjects.map(s => {
                  const p = s.permissions || {};
                  const badge = !p.allowChat ? <Icon name="muted" size={12} /> : p.teacherOnlyChat ? <Icon name="user" size={12} /> : (p.messageCooldown || 0) > 0 ? <><Icon name="clock" size={12} />{p.messageCooldown}s</> : null;
                  return (
                    <ChatTabBtn
                      key={s._id}
                      label={s.name}
                      badge={badge}
                      active={selectedSubject?._id === s._id}
                      onClick={() => { scheduleMarkRead(s._id); setSelectedSubject(s); }}
                      count={unreadCounts[s._id]}
                    />
                  );
                })}
              </div>
            )}
            {isMuted && (
              <div style={{
                padding: '8px 16px', background: 'rgba(201,168,76,0.08)',
                borderBottom: '1px solid rgba(201,168,76,0.2)',
                fontSize: 12, color: 'var(--accent2)', fontWeight: 500,
              }}>
                You are muted — {fmtRemaining(mutedRemaining)} remaining. You cannot send messages.
              </div>
            )}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {scrollToMsgId && (() => { setTimeout(() => setScrollToMsgId(null), 4500); return null; })()}
              <MessageList
                messages={filteredMessages}
                emptyText="No messages in this chat yet."
                emptyIcon={selectedSubject ? <Icon name="books" size={32} /> : <Icon name="chat" size={32} />}
                onDismiss={dismissSystemMessage}
                newSince={(guestClient.readStates || {})[selectedSubject?._id || '__general__'] || 0}
                highlightMsgId={scrollToMsgId}
              />
              <MessageInput
                onSend={handleSend}
                placeholder={selectedSubject ? `Message in ${selectedSubject.name}...` : 'Send a message...'}
                disabled={isMuted}
              />
            </div>
          </>
        )}

        {tab === 'users' && (
          <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
            <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>Users</h3>
            </div>
            <div style={{ flex: 1, overflow: 'auto', padding: '0 24px 24px' }}>
              {(() => {
                const isTeacher = (u) => u.role === 'teacher' || u.role === 'manager';
                const isStudent = (u) => !u.role || u.role === 'student';
                const nonHost = allUsers.filter(u => u.userCode !== 'HOST');
                const onlineTeachers = nonHost.filter(u => u.status === 'online' && isTeacher(u));
                const onlineStudents = nonHost.filter(u => u.status === 'online' && isStudent(u));
                const offlineTeachers = nonHost.filter(u => u.status !== 'online' && isTeacher(u));
                const offlineStudents = nonHost.filter(u => u.status !== 'online' && isStudent(u));

                const sections = [
                  { label: 'Online', color: 'var(--accent3)', groups: [
                    { sublabel: 'Teachers', users: onlineTeachers, online: true },
                    { sublabel: 'Students', users: onlineStudents, online: true },
                  ]},
                  { label: 'Offline', color: 'var(--text3)', groups: [
                    { sublabel: 'Teachers', users: offlineTeachers, online: false },
                    { sublabel: 'Students', users: offlineStudents, online: false },
                  ]},
                ];

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 24, marginTop: 16 }}>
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
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                  {group.users.map(u => (
                                    <div key={u.userCode} style={{
                                      display: 'flex', alignItems: 'center', gap: 10,
                                      padding: '8px 12px', background: 'var(--bg2)',
                                      border: '1px solid var(--border)', borderRadius: 8,
                                    }}>
                                      <div style={{
                                        width: 32, height: 32, borderRadius: 8,
                                        background: group.online ? 'rgba(45,138,78,0.1)' : 'var(--bg3)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        fontSize: 13, fontWeight: 700,
                                        color: group.online ? 'var(--accent3)' : 'var(--text3)',
                                      }}>
                                        {u.name?.charAt(0).toUpperCase()}
                                      </div>
                                      <div style={{ flex: 1 }}>
                                        <div style={{ fontWeight: 600, fontSize: 13, color: group.online ? 'var(--text)' : 'var(--text2)' }}>{u.name}</div>
                                        <div style={{ fontSize: 11, color: 'var(--text3)' }}>{u.grade}</div>
                                      </div>
                                      {group.online && <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)' }}/>}
                                    </div>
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
        )}

        {tab === 'subject' && <TeachingSubjectTab />}
        {tab === 'schedule' && <StudentScheduleTab navigateToSubjectId={navigateToSubjectId} onSubjectNavigated={() => setNavigateToSubjectId(null)} />}
      </div>

      {/* Bottom nav */}
      <div style={{
        display: 'flex', justifyContent: 'center', gap: 8,
        padding: '8px 16px', marginBottom: 12,
        flexShrink: 0,
      }}>
        <NavBtn active={tab === 'home'} onClick={() => setTab('home')} icon={<Icon name="home" size={20} />} label="Home" />
        <NavBtn active={tab === 'messages'} onClick={() => setTab('messages')} icon={<Icon name="chat" size={20} />} label="Messages" count={Object.values(unreadCounts).reduce((a, b) => a + b, 0)} />
        <NavBtn active={tab === 'users'} onClick={() => setTab('users')} icon={<Icon name="users" size={20} />} label="Users" />
        {(role === 'teacher' || role === 'manager') ? (
          <NavBtn active={tab === 'subject'} onClick={() => setTab('subject')} icon={<Icon name="books" size={20} />} label="Teaching" />
        ) : (
          <NavBtn active={tab === 'schedule'} onClick={() => setTab('schedule')} icon={<Icon name="calendar" size={20} />} label="Subjects" />
        )}
      </div>
    </div>
  );
}

function ChatTabBtn({ label, active, onClick, badge, count }) {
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
      {label}{badge ? <span style={{ marginLeft: 4, opacity: 0.7, display: 'inline-flex', alignItems: 'center', gap: 2, verticalAlign: 'middle' }}>{badge}</span> : null}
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

function NavBtn({ active, onClick, icon, label, count }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
        padding: '8px 16px', borderRadius: 10, border: 'none', cursor: 'pointer',
        background: active ? 'rgba(30,58,95,0.08)' : 'transparent',
        color: active ? 'var(--primary)' : 'var(--text2)',
        fontSize: 10, fontWeight: active ? 600 : 400,
        transition: 'all 0.1s', fontFamily: 'Inter, sans-serif',
        position: 'relative', minWidth: 64,
      }}
    >
      <span>{icon}</span>
      <span>{label}</span>
      {count !== undefined && count > 0 && (
        <span style={{
          position: 'absolute', top: 2, right: 10,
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