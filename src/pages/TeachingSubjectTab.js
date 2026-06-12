import React, { useState, useEffect, useRef } from 'react';
import { guestClient } from '../renderer/guestClient';
import { hostServer } from '../renderer/hostServer';
import Icon from '../components/Icon';
import PdfOverlay from '../components/PdfOverlay';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const HOURS = [];
for (let h = 0; h <= 23; h++) HOURS.push(h);

function nextId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function fmtAMPM(h) {
  const period = h < 12 ? 'AM' : 'PM';
  const hour = h % 12 || 12;
  return `${hour}:00 ${period}`;
}

function fmtTimeAMPM(str) {
  const [hh, mm] = str.split(':').map(Number);
  const period = hh < 12 ? 'AM' : 'PM';
  const hour = hh % 12 || 12;
  return `${hour}:${String(mm).padStart(2, '0')} ${period}`;
}

function timeToDecimal(t) {
  const [h, m] = t.split(':').map(Number);
  return h + m / 60;
}

export default function TeachingSubjectTab() {
  const [subjects, setSubjects] = useState([]);
  const [editSubj, setEditSubj] = useState(null);
  const [saved, setSaved] = useState(false);
  const savedSubjectRef = useRef(null);
  const [now, setNow] = useState(() => Date.now());
  const gridRef = useRef(null);
  const [lineTop, setLineTop] = useState(null);
  const [pendingWorkbookFile, setPendingWorkbookFile] = useState(null);
  const [pendingTextbookFile, setPendingTextbookFile] = useState(null);

  const [pendingAddPdfFile, setPendingAddPdfFile] = useState(null);
  const [detailTab, setDetailTab] = useState('manage');
  const [materialsTab, setMaterialsTab] = useState('course');
  const [manageTab, setManageTab] = useState('students');
  const [users, setUsers] = useState([]);
  const [openStudentGrade, setOpenStudentGrade] = useState(null);
  const [openStudentResults, setOpenStudentResults] = useState(null);
  const [editingGradeCell, setEditingGradeCell] = useState(null);
  const [quizSubmissions, setQuizSubmissions] = useState([]);
  const [expandedResults, setExpandedResults] = useState({});
  const [expandedQuizQuestions, setExpandedQuizQuestions] = useState({});
  const [tasksTab, setTasksTab] = useState('quiz');
  const [showAddQ, setShowAddQ] = useState(false);
  const [sheetSubmissions, setSheetSubmissions] = useState([]);
  const [openStudentSheets, setOpenStudentSheets] = useState(null);
  const [expandedSheets, setExpandedSheets] = useState({});
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [newSheetTitle, setNewSheetTitle] = useState('');
  const [newSheetInstructions, setNewSheetInstructions] = useState('');
  const [newSheetMaxGrade, setNewSheetMaxGrade] = useState(5);
  const [newSheetDeadline, setNewSheetDeadline] = useState('');
  const [pendingSheetFile, setPendingSheetFile] = useState(null);
  const [viewingSheetFile, setViewingSheetFile] = useState(null);
  const sheetFileInputRef = useRef(null);
  const [newQText, setNewQText] = useState('');
  const [newQOptions, setNewQOptions] = useState([{ text: '', correct: false }, { text: '', correct: false }]);
  const [newQPoints, setNewQPoints] = useState(1);
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [activeTaskId, setActiveTaskId] = useState(null);
  const editSubjRef = useRef(null);
  const workbookInputRef = useRef(null);
  const textbookInputRef = useRef(null);
  const addPdfInputRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => { editSubjRef.current = editSubj; }, [editSubj]);

  const currentHour = new Date(now).getHours() + new Date(now).getMinutes() / 60;
  const nowFraction = currentHour - Math.floor(currentHour);

  useEffect(() => {
    const el = gridRef.current?.querySelector(`[data-hour="${Math.floor(currentHour)}"]`);
    if (!el || !gridRef.current) return;
    const gridRect = gridRef.current.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const top = elRect.top - gridRect.top + (nowFraction * elRect.height);
    setLineTop(top);
  }, [now]);

  useEffect(() => {
    setSubjects(guestClient.subjects.map(s => ({ ...s, schedule: s.schedule.map(e => ({ ...e })), books: s.books || { workbook: { name: 'Workbook', url: '' }, textbook: { name: 'Textbook', url: '' }, additionalPdfs: [] }, quiz: s.quiz || { tasks: [] }, sheets: s.sheets || [], grades: s.grades || {} })));

    const buildUserList = () => {
      // On host machine: read directly from hostServer
      // On remote teacher: guestClient.usersList was populated by MSG.USERS_LIST at join time
      const fromHost = Array.from(hostServer.users.values()).map(u => ({
        ...u,
        enrolledIds: hostServer.enrollments.get(u.userCode) || [],
      }));
      if (fromHost.length > 0) {
        setUsers(fromHost);
      } else if (guestClient.usersList && guestClient.usersList.length > 0) {
        setUsers(guestClient.usersList);
      }
    };
    buildUserList();

    const onUsersList = (e) => {
      const list = e.detail.users || [];
      // payload from _getUserList() already includes enrolledIds
      setUsers(list);
    };

    const onSync = (e) => {
      const syncedSubjects = e.detail.subjects.map(s => ({ ...s, schedule: s.schedule.map(ent => ({ ...ent })), books: s.books || { workbook: { name: 'Workbook', url: '' }, textbook: { name: 'Textbook', url: '' }, additionalPdfs: [] }, quiz: s.quiz || { tasks: [] }, sheets: s.sheets || [], grades: s.grades || {} }));
      setSubjects(syncedSubjects);
      // If the currently open subject was just synced, update editSubj so grade changes reflect immediately
      const currentSubj = editSubjRef.current;
      if (currentSubj) {
        const updated = syncedSubjects.find(s => s._id === currentSubj._id);
        if (updated) {
          setEditSubj(prev => ({
            ...prev,
            grades: updated.grades,
            sheets: updated.sheets,
            quiz: updated.quiz,
            books: updated.books,
          }));
          // Refresh quiz submissions for the currently open subject
          if (hostServer.getQuizSubmissions) {
            const subs = hostServer.getQuizSubmissions(currentSubj._id);
            setQuizSubmissions(subs.length > 0 ? subs : (guestClient.quizSubmissionsBySubject?.[currentSubj._id] || []));
          } else {
            setQuizSubmissions(guestClient.quizSubmissionsBySubject?.[currentSubj._id] || []);
          }
          if (hostServer.getSheetSubmissions) {
            const subs = hostServer.getSheetSubmissions(currentSubj._id);
            setSheetSubmissions(subs.length > 0 ? subs : (guestClient.sheetSubmissionsBySubject?.[currentSubj._id] || []));
          } else {
            setSheetSubmissions(guestClient.sheetSubmissionsBySubject?.[currentSubj._id] || []);
          }
        }
      }
    };
    const onQuizSubs = (e) => {
      if (e.detail.subjectId === editSubjRef.current?._id) {
        setQuizSubmissions(e.detail.submissions || []);
      }
    };
    const onSheetSubs = (e) => {
      if (e.detail.subjectId === editSubjRef.current?._id) {
        setSheetSubmissions(e.detail.submissions || []);
      }
    };
    const onQuizSubsSync = (e) => {
      if (e.detail.subjectId === editSubjRef.current?._id) {
        setQuizSubmissions(e.detail.submissions || []);
      }
    };
    const onSheetSubsSync = (e) => {
      if (e.detail.subjectId === editSubjRef.current?._id) {
        setSheetSubmissions(e.detail.submissions || []);
      }
    };
    guestClient.addEventListener('subjects_synced', onSync);
    guestClient.addEventListener('users_list_updated', onUsersList);
    guestClient.addEventListener('quiz_submissions_synced', onQuizSubsSync);
    guestClient.addEventListener('sheet_submissions_synced', onSheetSubsSync);
    hostServer.addEventListener('users_updated', buildUserList);
    hostServer.addEventListener('quiz_submissions_updated', onQuizSubs);
    hostServer.addEventListener('sheet_submissions_updated', onSheetSubs);
    return () => {
      guestClient.removeEventListener('subjects_synced', onSync);
      guestClient.removeEventListener('users_list_updated', onUsersList);
      guestClient.removeEventListener('quiz_submissions_synced', onQuizSubsSync);
      guestClient.removeEventListener('sheet_submissions_synced', onSheetSubsSync);
      hostServer.removeEventListener('users_updated', buildUserList);
      hostServer.removeEventListener('quiz_submissions_updated', onQuizSubs);
      hostServer.removeEventListener('sheet_submissions_updated', onSheetSubs);
    };
  }, []);

  // Refresh enrolled students whenever a subject is opened
  useEffect(() => {
    if (!editSubj?._id) return;
    const fromHost = Array.from(hostServer.users.values()).map(u => ({
      ...u,
      enrolledIds: hostServer.enrollments.get(u.userCode) || [],
    }));
    if (fromHost.length > 0) {
      setUsers(fromHost);
    } else if (guestClient.usersList && guestClient.usersList.length > 0) {
      setUsers(guestClient.usersList);
    }
  }, [editSubj?._id]);

  const handleSave = (customSubjects) => {
    const toSend = Array.isArray(customSubjects) ? customSubjects : subjects;
    guestClient.sendSubjects(toSend);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const openNewSubject = () => {
    setPendingWorkbookFile(null);
    setPendingTextbookFile(null);
    setPendingAddPdfFile(null);
    const newSubj = {
      _id: nextId(),
      name: '',
      grade: '',
      schedule: [{ day: 0, startTime: '09:00', endTime: '10:00', place: '' }],
      permissions: { allowChat: true, teacherOnlyChat: false, messageCooldown: 0 },
      books: { workbook: { name: 'Workbook', url: '' }, textbook: { name: 'Textbook', url: '' }, additionalPdfs: [] },
      quiz: { tasks: [] },
      sheets: [],
      grades: {},
    };
    savedSubjectRef.current = JSON.parse(JSON.stringify(newSubj));
    setEditSubj(newSubj);
  };

  const openSubjectDetail = (s) => {
    setPendingWorkbookFile(null);
    setPendingTextbookFile(null);
    setPendingAddPdfFile(null);
    const b = s.books || {};
    const detailSubj = { ...s, schedule: s.schedule.map(e => ({ ...e })), books: { workbook: { ...b.workbook }, textbook: { ...b.textbook }, additionalPdfs: [...(b.additionalPdfs || [])] }, quiz: s.quiz || { tasks: [] }, sheets: s.sheets || [], grades: s.grades || {} };
    savedSubjectRef.current = JSON.parse(JSON.stringify(detailSubj));
    setEditSubj(detailSubj);
    if (hostServer.getQuizSubmissions) {
      const subs = hostServer.getQuizSubmissions(s._id);
      setQuizSubmissions(subs.length > 0 ? subs : (guestClient.quizSubmissionsBySubject?.[s._id] || []));
    } else {
      setQuizSubmissions(guestClient.quizSubmissionsBySubject?.[s._id] || []);
    }
    if (hostServer.getSheetSubmissions) {
      const subs = hostServer.getSheetSubmissions(s._id);
      setSheetSubmissions(subs.length > 0 ? subs : (guestClient.sheetSubmissionsBySubject?.[s._id] || []));
    } else {
      setSheetSubmissions(guestClient.sheetSubmissionsBySubject?.[s._id] || []);
    }
  };

  const deleteSubject = (id) => {
    const updated = subjects.filter(s => s._id !== id);
    setSubjects(updated);
    handleSave(updated);
    if (editSubj?._id === id) setEditSubj(null);
  };

  const saveDetail = () => {
    if (!editSubj || !editSubj.name.trim()) return;
    const idx = subjects.findIndex(s => s._id === editSubj._id);
    const updatedSubjects = idx >= 0
      ? (() => { const n = [...subjects]; n[idx] = editSubj; return n; })()
      : [...subjects, editSubj];
    setSubjects(updatedSubjects);
    handleSave(updatedSubjects);
    savedSubjectRef.current = JSON.parse(JSON.stringify(editSubj));
  };

  const updateSubjField = (field, value) => setEditSubj(prev => ({ ...prev, [field]: value }));

  const updateScheduleEntry = (idx, field, value) => {
    setEditSubj(prev => {
      const schedule = [...prev.schedule];
      schedule[idx] = { ...schedule[idx], [field]: value };
      return { ...prev, schedule };
    });
  };

  const addScheduleEntry = () => {
    setEditSubj(prev => ({
      ...prev,
      schedule: [...prev.schedule, { day: 0, startTime: '09:00', endTime: '10:00', place: '' }],
    }));
  };

  const removeScheduleEntry = (idx) => {
    setEditSubj(prev => ({
      ...prev,
      schedule: prev.schedule.filter((_, i) => i !== idx),
    }));
  };

  const readFileAsDataURL = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const handleAddWorkbook = async () => {
    if (!pendingWorkbookFile) return;
    try {
      const url = await readFileAsDataURL(pendingWorkbookFile);
      setEditSubj(prev => ({ ...prev, books: { ...prev.books, workbook: { name: 'Workbook', url } } }));
      setPendingWorkbookFile(null);
      if (workbookInputRef.current) workbookInputRef.current.value = '';
    } catch (err) {
      console.warn('Failed to read workbook file:', err);
    }
  };

  const handleAddTextbook = async () => {
    if (!pendingTextbookFile) return;
    try {
      const url = await readFileAsDataURL(pendingTextbookFile);
      setEditSubj(prev => ({ ...prev, books: { ...prev.books, textbook: { name: 'Textbook', url } } }));
      setPendingTextbookFile(null);
      if (textbookInputRef.current) textbookInputRef.current.value = '';
    } catch (err) {
      console.warn('Failed to read textbook file:', err);
    }
  };

  const handleAddAdditionalPdf = () => {
    if (!pendingAddPdfFile) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      setEditSubj(prev => ({
        ...prev,
        books: { ...prev.books, additionalPdfs: [...(prev.books.additionalPdfs || []), { name: pendingAddPdfFile.name, url: e.target.result }] },
      }));
      setPendingAddPdfFile(null);
      if (addPdfInputRef.current) addPdfInputRef.current.value = '';
    };
    reader.onerror = (err) => { console.warn('Failed to read PDF file:', err); };
    reader.readAsDataURL(pendingAddPdfFile);
  };

  const removeWorkbook = () => {
    setEditSubj(prev => ({ ...prev, books: { ...prev.books, workbook: { name: 'Workbook', url: '' } } }));
  };
  const removeTextbook = () => {
    setEditSubj(prev => ({ ...prev, books: { ...prev.books, textbook: { name: 'Textbook', url: '' } } }));
  };
  const pdfFileInputRefs = useRef([]);

  const replaceAdditionalPdf = (idx, file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setEditSubj(prev => ({
        ...prev,
        books: { ...prev.books, additionalPdfs: (prev.books.additionalPdfs || []).map((pdf, i) => i === idx ? { name: file.name, url: e.target.result } : pdf) },
      }));
    };
    reader.onerror = (err) => { console.warn('Failed to read PDF file:', err); };
    reader.readAsDataURL(file);
  };

  const removeAdditionalPdf = (idx) => {
    setEditSubj(prev => ({
      ...prev,
      books: { ...prev.books, additionalPdfs: prev.books.additionalPdfs.filter((_, i) => i !== idx) },
    }));
  };

  const handleAddOption = () => {
    setNewQOptions(prev => [...prev, { text: '', correct: false }]);
  };

  const handleRemoveOption = (idx) => {
    setNewQOptions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSetCorrectOption = (idx) => {
    setNewQOptions(prev => prev.map((o, i) => ({ ...o, correct: i === idx })));
  };

  const handleAddTask = () => {
    if (!newTaskTitle.trim()) return;
    setEditSubj(prev => ({
      ...prev,
      quiz: { ...prev.quiz, tasks: [...(prev.quiz?.tasks || []), { id: nextId(), title: newTaskTitle.trim(), timer: 300, expiresAt: null, questions: [] }] },
    }));
    setNewTaskTitle('');
    setShowAddTask(false);
  };

  const handleRemoveTask = (taskId) => {
    setEditSubj(prev => ({ ...prev, quiz: { ...prev.quiz, tasks: (prev.quiz?.tasks || []).filter(t => t.id !== taskId) } }));
  };

  const handleAddQuizQuestion = () => {
    if (!newQText.trim() || !activeTaskId) return;
    const validOptions = newQOptions.filter(o => o.text.trim());
    if (validOptions.length < 2) return;
    if (!validOptions.some(o => o.correct)) return;
    const points = Math.max(1, parseInt(newQPoints) || 1);
    const totalUsed = calcUsedQuizPoints(editSubj);
    if (totalUsed + points > 15) return;
    const q = {
      id: nextId(),
      question: newQText.trim(),
      points,
      options: validOptions.map(o => ({ id: nextId(), text: o.text.trim(), correct: o.correct })),
    };
    setEditSubj(prev => ({
      ...prev,
      quiz: {
        ...prev.quiz,
        tasks: (prev.quiz?.tasks || []).map(t => t.id === activeTaskId ? { ...t, questions: [...t.questions, q] } : t),
      },
    }));
    setNewQText('');
    setNewQOptions([{ text: '', correct: false }, { text: '', correct: false }]);
    setNewQPoints(1);
    setShowAddQ(false);
    setActiveTaskId(null);
  };

  const handleRemoveQuizQuestion = (taskId, qId) => {
    setEditSubj(prev => ({
      ...prev,
      quiz: {
        ...prev.quiz,
        tasks: (prev.quiz?.tasks || []).map(t => t.id === taskId ? { ...t, questions: t.questions.filter(q => q.id !== qId) } : t),
      },
    }));
  };

  const handleCancelAddQ = () => {
    setShowAddQ(false);
    setNewQText('');
    setNewQOptions([{ text: '', correct: false }, { text: '', correct: false }]);
    setNewQPoints(1);
    setActiveTaskId(null);
  };

  const calcUsedQuizPoints = (subj) => {
    return (subj.quiz?.tasks || []).reduce((sum, t) =>
      sum + (t.questions || []).reduce((s, q) => s + (q.points || 1), 0), 0);
  };

  const gridEntries = [];
  for (const subj of subjects) {
    for (const entry of subj.schedule) {
      const start = timeToDecimal(entry.startTime);
      const end = timeToDecimal(entry.endTime);
      const duration = end - start;
      gridEntries.push({ ...entry, subjectName: subj.name, start, end, duration, subjectId: subj._id });
    }
  }

  const isDirty = editSubj && savedSubjectRef.current && JSON.stringify(editSubj) !== JSON.stringify(savedSubjectRef.current);

  // ----------- DETAIL VIEW -----------
  if (editSubj) {
    return (
      <>
        {viewingSheetFile && (
          <PdfOverlay
            src={viewingSheetFile}
            title="Sheet Preview"
            onClose={() => setViewingSheetFile(null)}
          />
        )}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{
          padding: '12px 24px', borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
        }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setEditSubj(null)}>← Back</button>
          <input
            className="input"
            style={{ flex: 1, fontSize: 16, fontWeight: 700 }}
            placeholder="Subject name"
            value={editSubj.name}
            onChange={e => updateSubjField('name', e.target.value)}
          />
          <button className={`btn btn-sm ${isDirty ? 'btn-success' : ''}`} disabled={!isDirty} onClick={saveDetail}>Save</button>
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '0 24px 24px' }}>
          {/* Three tabs */}
          <div style={{ display: 'flex', gap: 0, marginTop: 16, width: '100%', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
            <button onClick={() => setDetailTab('manage')} style={{
              flex: 1, padding: '7px 0', border: 'none', fontSize: 12,
              fontWeight: detailTab === 'manage' ? 600 : 400,
              background: detailTab === 'manage' ? 'var(--primary)' : 'var(--bg2)',
              color: detailTab === 'manage' ? '#fff' : 'var(--text2)',
              cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
            }}><Icon name="user" size={13} style={{ verticalAlign: -1, marginRight: 5 }} />Subject Manage</button>
            <button onClick={() => setDetailTab('materials')} style={{
              flex: 1, padding: '7px 0', border: 'none', borderLeft: '1px solid var(--border)', fontSize: 12,
              fontWeight: detailTab === 'materials' ? 600 : 400,
              background: detailTab === 'materials' ? 'var(--primary)' : 'var(--bg2)',
              color: detailTab === 'materials' ? '#fff' : 'var(--text2)',
              cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
            }}><Icon name="books" size={13} style={{ verticalAlign: -1, marginRight: 5 }} />Materials</button>
            <button onClick={() => setDetailTab('tasks')} style={{
              flex: 1, padding: '7px 0', border: 'none', borderLeft: '1px solid var(--border)', fontSize: 12,
              fontWeight: detailTab === 'tasks' ? 600 : 400,
              background: detailTab === 'tasks' ? 'var(--primary)' : 'var(--bg2)',
              color: detailTab === 'tasks' ? '#fff' : 'var(--text2)',
              cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
            }}><Icon name="clipboard" size={13} style={{ verticalAlign: -1, marginRight: 5 }} />Subject Tasks</button>
          </div>

          {detailTab === 'materials' && (
            <>
              <div style={{ display: 'flex', gap: 0, marginTop: 16, width: '100%', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                <button onClick={() => setMaterialsTab('course')} style={{
                  flex: 1, padding: '7px 0', border: 'none', fontSize: 12,
                  fontWeight: materialsTab === 'course' ? 600 : 400,
                  background: materialsTab === 'course' ? 'var(--primary)' : 'var(--bg2)',
                  color: materialsTab === 'course' ? '#fff' : 'var(--text2)',
                  cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
                }}>Course Materials</button>
                <button onClick={() => setMaterialsTab('supplementary')} style={{
                  flex: 1, padding: '7px 0', border: 'none', borderLeft: '1px solid var(--border)', fontSize: 12,
                  fontWeight: materialsTab === 'supplementary' ? 600 : 400,
                  background: materialsTab === 'supplementary' ? 'var(--primary)' : 'var(--bg2)',
                  color: materialsTab === 'supplementary' ? '#fff' : 'var(--text2)',
                  cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
                }}>Supplementary PDFs</button>
              </div>

              {materialsTab === 'course' ? (
                <div style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', marginTop: 8 }}>
                  <div style={{ display: 'flex', background: 'var(--bg1)', borderBottom: '1px solid var(--border)', fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    <div style={{ padding: '8px 12px', width: 100, flexShrink: 0 }}>Type</div>
                    <div style={{ padding: '8px 12px', flex: 1, borderLeft: '1px solid var(--border)' }}>File</div>
                    <div style={{ padding: '8px 12px', width: 160, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center' }}>Actions</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                    <div style={{ padding: '8px 12px', width: 100, flexShrink: 0, fontWeight: 600 }}>Workbook</div>
                    <div style={{ padding: '8px 12px', flex: 1, borderLeft: '1px solid var(--border)' }}>
                      {editSubj.books?.workbook?.url ? (
                        <span style={{ fontWeight: 500 }}>{editSubj.books.workbook.name}</span>
                      ) : pendingWorkbookFile ? (
                        <span style={{ color: 'var(--text2)', fontSize: 12 }}>{pendingWorkbookFile.name}</span>
                      ) : (
                        <span style={{ color: 'var(--text3)', fontStyle: 'italic' }}>Not uploaded</span>
                      )}
                    </div>
                    <div style={{ padding: '8px 12px', width: 160, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <input type="file" ref={workbookInputRef} style={{ display: 'none' }} onChange={e => setPendingWorkbookFile(e.target.files[0])} />
                      <button className="btn btn-ghost btn-sm" onClick={() => workbookInputRef.current?.click()}>
                        {editSubj.books?.workbook?.url ? 'Change' : 'Upload'}
                      </button>
                      {editSubj.books?.workbook?.url && (
                        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)', marginLeft: 4 }} onClick={() => removeWorkbook()}>Remove</button>
                      )}
                      {pendingWorkbookFile && (
                        <button className="btn btn-success btn-sm" style={{ marginLeft: 4 }} onClick={handleAddWorkbook}>✓</button>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', fontSize: 13 }}>
                    <div style={{ padding: '8px 12px', width: 100, flexShrink: 0, fontWeight: 600 }}>Textbook</div>
                    <div style={{ padding: '8px 12px', flex: 1, borderLeft: '1px solid var(--border)' }}>
                      {editSubj.books?.textbook?.url ? (
                        <span style={{ fontWeight: 500 }}>{editSubj.books.textbook.name}</span>
                      ) : pendingTextbookFile ? (
                        <span style={{ color: 'var(--text2)', fontSize: 12 }}>{pendingTextbookFile.name}</span>
                      ) : (
                        <span style={{ color: 'var(--text3)', fontStyle: 'italic' }}>Not uploaded</span>
                      )}
                    </div>
                    <div style={{ padding: '8px 12px', width: 160, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <input type="file" ref={textbookInputRef} style={{ display: 'none' }} onChange={e => setPendingTextbookFile(e.target.files[0])} />
                      <button className="btn btn-ghost btn-sm" onClick={() => textbookInputRef.current?.click()}>
                        {editSubj.books?.textbook?.url ? 'Change' : 'Upload'}
                      </button>
                      {editSubj.books?.textbook?.url && (
                        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)', marginLeft: 4 }} onClick={() => removeTextbook()}>Remove</button>
                      )}
                      {pendingTextbookFile && (
                        <button className="btn btn-success btn-sm" style={{ marginLeft: 4 }} onClick={handleAddTextbook}>✓</button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', marginTop: 8 }}>
                  <div style={{ display: 'flex', background: 'var(--bg1)', borderBottom: '1px solid var(--border)', fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    <div style={{ padding: '8px 12px', flex: 1 }}>Name</div>
                    <div style={{ padding: '8px 12px', width: 160, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center' }}>Actions</div>
                  </div>
                  {(editSubj.books?.additionalPdfs || []).map((pdf, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', fontSize: 13, borderBottom: '1px solid var(--border)' }}>
                      <div style={{ padding: '8px 12px', flex: 1, fontWeight: 500 }}>{pdf.name}</div>
                      <div style={{ padding: '8px 12px', width: 160, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <input type="file" ref={el => { if (el) pdfFileInputRefs.current[i] = el; }} style={{ display: 'none' }} accept=".pdf" onChange={e => { const f = e.target.files[0]; if (f) replaceAdditionalPdf(i, f); }} />
                        <button className="btn btn-ghost btn-sm" onClick={() => pdfFileInputRefs.current[i]?.click()}>Change</button>
                        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)', marginLeft: 4 }} onClick={() => removeAdditionalPdf(i)}>Remove</button>
                      </div>
                    </div>
                  ))}
                  <div style={{ display: 'flex', alignItems: 'center', fontSize: 13, borderTop: (editSubj.books?.additionalPdfs || []).length > 0 || pendingAddPdfFile ? '1px solid var(--border)' : 'none' }}>
                    <div style={{ padding: '8px 12px', flex: 1 }}>
                      {pendingAddPdfFile ? (
                        <span style={{ color: 'var(--text2)', fontSize: 12 }}>{pendingAddPdfFile.name}</span>
                      ) : (
                        <span style={{ color: 'var(--text3)', fontStyle: 'italic' }}>Upload a new PDF...</span>
                      )}
                    </div>
                    <div style={{ padding: '8px 12px', width: 160, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <input type="file" ref={addPdfInputRef} style={{ display: 'none' }} accept=".pdf" onChange={e => setPendingAddPdfFile(e.target.files[0])} />
                      <button className="btn btn-ghost btn-sm" onClick={() => addPdfInputRef.current?.click()}>Browse</button>
                      {pendingAddPdfFile && (
                        <button className="btn btn-success btn-sm" style={{ marginLeft: 4 }} onClick={handleAddAdditionalPdf}>✓</button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {detailTab === 'tasks' && (
            <div style={{ marginTop: 20, marginBottom: 24 }}>
              <div style={{ display: 'flex', gap: 0, width: '100%', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                <button onClick={() => setTasksTab('quiz')} style={{
                  flex: 1, padding: '7px 0', border: 'none', fontSize: 12,
                  fontWeight: tasksTab === 'quiz' ? 600 : 400,
                  background: tasksTab === 'quiz' ? 'var(--primary)' : 'var(--bg2)',
                  color: tasksTab === 'quiz' ? '#fff' : 'var(--text2)',
                  cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
                }}>Quiz</button>
                <button onClick={() => setTasksTab('sheets')} style={{
                  flex: 1, padding: '7px 0', border: 'none', borderLeft: '1px solid var(--border)', fontSize: 12,
                  fontWeight: tasksTab === 'sheets' ? 600 : 400,
                  background: tasksTab === 'sheets' ? 'var(--primary)' : 'var(--bg2)',
                  color: tasksTab === 'sheets' ? '#fff' : 'var(--text2)',
                  cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
                }}>Sheets</button>
              </div>

              {tasksTab === 'quiz' ? (
                <>
                  {(() => {
                    const used = calcUsedQuizPoints(editSubj);
                    const remaining = 15 - used;
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, padding: '8px 12px', background: 'var(--bg3)', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12 }}>
                        <span style={{ fontWeight: 600 }}>Quiz Points</span>
                        <span style={{ color: 'var(--text2)' }}>{used} / 15 used</span>
                        <div style={{ flex: 1, height: 6, background: 'var(--border)', borderRadius: 3, maxWidth: 120 }}>
                          <div style={{ width: `${Math.min(100, (used / 15) * 100)}%`, height: '100%', background: remaining <= 0 ? 'var(--danger)' : 'var(--accent3)', borderRadius: 3, transition: 'width 0.2s ease' }} />
                        </div>
                        <span style={{ color: remaining <= 0 ? 'var(--danger)' : 'var(--accent3)', fontWeight: 700 }}>
                          {remaining <= 0 ? 'Full' : `${remaining} remaining`}
                        </span>
                      </div>
                    );
                  })()}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
                    <div style={{ flex: 1 }} />
                    {!showAddTask && (
                      <button className="btn btn-primary btn-sm" disabled={calcUsedQuizPoints(editSubj) >= 15} onClick={() => setShowAddTask(true)}>+ Add Task</button>
                    )}
                  </div>

                  {showAddTask && (
                    <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        className="input"
                        style={{ flex: 1, fontSize: 13, padding: '6px 10px', maxWidth: 300 }}
                        placeholder="Task title (e.g. Task 1, Vocabulary Quiz)"
                        value={newTaskTitle}
                        onChange={e => setNewTaskTitle(e.target.value)}
                        autoFocus
                      />
                      <button className="btn btn-primary btn-sm" onClick={handleAddTask}>Add</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => { setShowAddTask(false); setNewTaskTitle(''); }}>Cancel</button>
                    </div>
                  )}

                  {(editSubj.quiz?.tasks || []).length === 0 && !showAddTask ? (
                    <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '16px 0', textAlign: 'center' }}>
                      No quiz tasks yet. Click "Add Task" to create one.
                    </div>
                  ) : (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {(editSubj.quiz?.tasks || []).map((task, ti) => (
                        <div key={task.id} style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>
                              {task.title || `Task ${ti + 1}`}
                              {task.questions.length > 0 && (() => {
                                const taskTotal = task.questions.reduce((s, q) => s + (q.points || 1), 0);
                                return <span style={{ fontWeight: 400, fontSize: 11, color: 'var(--text3)', marginLeft: 8 }}>Final Grade: {taskTotal} pts</span>;
                              })()}
                            </div>
                            <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => handleRemoveTask(task.id)}>Remove Task</button>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)' }}>Timer:</span>
                            <input type="number" min="1" max="180"
                              value={Math.round((task.timer || 300) / 60)}
                              onChange={e => {
                                const mins = parseInt(e.target.value) || 1;
                                setEditSubj(prev => ({ ...prev, quiz: { ...prev.quiz, tasks: (prev.quiz?.tasks || []).map(t => t.id === task.id ? { ...t, timer: Math.max(60, Math.min(10800, mins * 60)) } : t) } }));
                              }}
                              style={{ width: 60, padding: '3px 6px', borderRadius: 4, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg)', textAlign: 'center' }}
                            />
                            <span style={{ fontSize: 11, color: 'var(--text3)' }}>min</span>
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', marginLeft: 4 }}>Expires:</span>
                            <input type="datetime-local"
                              value={task.expiresAt ? task.expiresAt.slice(0, 16) : ''}
                              onChange={e => {
                                const val = e.target.value;
                                setEditSubj(prev => ({ ...prev, quiz: { ...prev.quiz, tasks: (prev.quiz?.tasks || []).map(t => t.id === task.id ? { ...t, expiresAt: val ? val + ':00' : null } : t) } }));
                              }}
                              style={{ padding: '3px 6px', borderRadius: 4, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg)' }}
                            />
                            {task.expiresAt && (
                              <button className="btn btn-ghost btn-sm" style={{ color: 'var(--text3)', fontSize: 10, padding: '2px 6px' }} onClick={() => setEditSubj(prev => ({ ...prev, quiz: { ...prev.quiz, tasks: (prev.quiz?.tasks || []).map(t => t.id === task.id ? { ...t, expiresAt: null } : t) } }))}>Clear</button>
                            )}
                          </div>

                          {task.questions.length === 0 ? (
                            <div style={{ color: 'var(--text3)', fontSize: 12, fontStyle: 'italic', padding: '4px 0 8px' }}>
                              No questions yet.
                            </div>
                          ) : (
                            task.questions.map((q, qi) => {
                              const qExpanded = expandedQuizQuestions[q.id];
                              return (
                                <div key={q.id} style={{ background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 6, padding: 10, marginBottom: 6 }}>
                                  <div
                                    onClick={() => setExpandedQuizQuestions(prev => ({ ...prev, [q.id]: !prev[q.id] }))}
                                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
                                  >
                                    <div style={{ fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 0 }}>
                                      <span style={{
                                        display: 'inline-block',
                                        transform: qExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                                        transition: 'transform 0.15s ease',
                                        fontSize: 10, color: 'var(--text3)', flexShrink: 0,
                                      }}>▶</span>
                                      {qi + 1}. {q.question} <span style={{ fontWeight: 400, fontSize: 11, color: 'var(--text3)' }}>({q.points || 1} pt{q.points !== 1 ? 's' : ''})</span>
                                    </div>
                                    <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)', flexShrink: 0, marginLeft: 8 }} onClick={e => { e.stopPropagation(); handleRemoveQuizQuestion(task.id, q.id); }}>Remove</button>
                                  </div>
                                  {qExpanded && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, paddingLeft: 8, marginTop: 8 }}>
                                      {q.options.map((o, oi) => (
                                        <div key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                                          <span style={{
                                            display: 'inline-flex', width: 16, height: 16, borderRadius: '50%',
                                            alignItems: 'center', justifyContent: 'center',
                                            background: o.correct ? 'var(--accent3)' : 'var(--bg2)',
                                            color: o.correct ? '#fff' : 'var(--text3)',
                                            fontSize: 9, fontWeight: 700, flexShrink: 0,
                                          }}>
                                            {String.fromCharCode(65 + oi)}
                                          </span>
                                          <span style={{ color: o.correct ? 'var(--accent3)' : 'var(--text)', fontWeight: o.correct ? 600 : 400 }}>
                                            {o.text}
                                          </span>
                                          {o.correct && <span style={{ fontSize: 9, color: 'var(--accent3)' }}>(correct)</span>}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}

                          {activeTaskId === task.id && showAddQ ? (
                            <div style={{ marginTop: 8, background: 'var(--bg3)', border: '1px solid var(--primary)', borderRadius: 6, padding: 12 }}>
                              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>New Question</div>
                              <input
                                className="input"
                                style={{ fontSize: 13, padding: '6px 10px', width: '100%', marginBottom: 10 }}
                                placeholder="Enter the question..."
                                value={newQText}
                                onChange={e => setNewQText(e.target.value)}
                              />
                              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', marginBottom: 6 }}>Answers</div>
                              {newQOptions.map((opt, oi) => (
                                <div key={oi} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                                  <input type="radio" name={`correct_${task.id}`} checked={opt.correct} onChange={() => handleSetCorrectOption(oi)} style={{ flexShrink: 0, accentColor: 'var(--accent3)' }} />
                                  <input className="input" style={{ flex: 1, fontSize: 12, padding: '4px 6px' }} placeholder={`Option ${String.fromCharCode(65 + oi)}`} value={opt.text}
                                    onChange={e => { const u = [...newQOptions]; u[oi] = { ...u[oi], text: e.target.value }; setNewQOptions(u); }} />
                                  {newQOptions.length > 2 && <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)', flexShrink: 0 }} onClick={() => handleRemoveOption(oi)}>×</button>}
                                </div>
                              ))}
                              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                                <button className="btn btn-ghost btn-sm" onClick={handleAddOption}>+ Add Option</button>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)' }}>Points:</span>
                                <input type="number" min="1" max={15 - calcUsedQuizPoints(editSubj)}
                                  value={newQPoints}
                                  onChange={e => setNewQPoints(e.target.value)}
                                  style={{ width: 60, padding: '3px 6px', borderRadius: 4, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg)', textAlign: 'center' }}
                                />
                                <span style={{ fontSize: 10, color: 'var(--text3)' }}>(remaining: {Math.max(0, 15 - calcUsedQuizPoints(editSubj))})</span>
                              </div>
                              <div style={{ display: 'flex', gap: 6, marginTop: 10, justifyContent: 'flex-end' }}>
                                <button className="btn btn-ghost btn-sm" onClick={handleCancelAddQ}>Cancel</button>
                                <button className="btn btn-primary btn-sm" onClick={handleAddQuizQuestion}>Add Question</button>
                              </div>
                            </div>
                          ) : (
                            <button className="btn btn-ghost btn-sm" style={{ marginTop: 6 }} disabled={calcUsedQuizPoints(editSubj) >= 15} onClick={() => { setActiveTaskId(task.id); setShowAddQ(true); }}>+ Add Question</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {(() => {
                    const sheets = editSubj.sheets || [];
                    const totalUsedGrade = sheets.reduce((sum, sh) => sum + (sh.maxGrade || 0), 0);
                    const courseworkMax = 25;
                    const remaining = courseworkMax - totalUsedGrade;
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, padding: '8px 12px', background: 'var(--bg3)', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12 }}>
                        <span style={{ fontWeight: 600 }}>Sheet Grades</span>
                        <span style={{ color: 'var(--text2)' }}>{totalUsedGrade} / {courseworkMax} used</span>
                        <div style={{ flex: 1, height: 6, background: 'var(--border)', borderRadius: 3, maxWidth: 120 }}>
                          <div style={{ width: `${Math.min(100, (totalUsedGrade / courseworkMax) * 100)}%`, height: '100%', background: remaining <= 0 ? 'var(--danger)' : 'var(--accent3)', borderRadius: 3, transition: 'width 0.2s ease' }} />
                        </div>
                        <span style={{ color: remaining <= 0 ? 'var(--danger)' : 'var(--accent3)', fontWeight: 700 }}>
                          {remaining <= 0 ? 'Full' : `${remaining} remaining`}
                        </span>
                      </div>
                    );
                  })()}

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
                    <div style={{ flex: 1 }} />
                    {!showAddSheet && (
                      <button className="btn btn-primary btn-sm" disabled={((editSubj.sheets || []).reduce((sum, sh) => sum + (sh.maxGrade || 0), 0)) >= 25} onClick={() => setShowAddSheet(true)}>+ Add Sheet</button>
                    )}
                  </div>

                  {showAddSheet && (
                    <div style={{ marginTop: 12, background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 8, padding: 16 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>New Sheet</div>
                      <input
                        className="input"
                        style={{ fontSize: 13, padding: '6px 10px', width: '100%', marginBottom: 8 }}
                        placeholder="Sheet title / description"
                        value={newSheetTitle}
                        onChange={e => setNewSheetTitle(e.target.value)}
                      />
                      <textarea
                        className="input"
                        style={{ fontSize: 13, padding: '6px 10px', width: '100%', marginBottom: 8, minHeight: 60, resize: 'vertical', fontFamily: 'Inter, sans-serif' }}
                        placeholder="Instructions for this sheet..."
                        value={newSheetInstructions}
                        onChange={e => setNewSheetInstructions(e.target.value)}
                      />
                      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)' }}>Max Grade:</span>
                          <input type="number" min="1" max={25 - (editSubj.sheets || []).reduce((sum, sh) => sum + (sh.maxGrade || 0), 0)}
                            value={newSheetMaxGrade}
                            onChange={e => setNewSheetMaxGrade(Math.max(1, parseInt(e.target.value) || 1))}
                            style={{ width: 60, padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg)', textAlign: 'center' }}
                          />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)' }}>Deadline:</span>
                          <input type="datetime-local"
                            value={newSheetDeadline}
                            onChange={e => setNewSheetDeadline(e.target.value)}
                            style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg)' }}
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <input type="file" ref={sheetFileInputRef} style={{ display: 'none' }} accept=".pdf" onChange={e => setPendingSheetFile(e.target.files[0])} />
                        <button className="btn btn-ghost btn-sm" onClick={() => sheetFileInputRef.current?.click()}>
                          {pendingSheetFile ? pendingSheetFile.name : 'Upload unanswered sheet (PDF)'}
                        </button>
                        {pendingSheetFile && (
                          <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => { setPendingSheetFile(null); if (sheetFileInputRef.current) sheetFileInputRef.current.value = ''; }}>Remove</button>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginTop: 10 }}>
                        <button className="btn btn-ghost btn-sm" onClick={() => { setShowAddSheet(false); setNewSheetTitle(''); setNewSheetInstructions(''); setNewSheetMaxGrade(5); setNewSheetDeadline(''); setPendingSheetFile(null); }}>Cancel</button>
                        <button className="btn btn-primary btn-sm"
                          disabled={!newSheetTitle.trim() || !newSheetDeadline}
                          onClick={() => {
                            if (!newSheetTitle.trim() || !newSheetDeadline) return;
                            const reader = new FileReader();
                            reader.onload = (e) => {
                              const fileUrl = e.target?.result || '';
                              setEditSubj(prev => ({
                                ...prev,
                                sheets: [...(prev.sheets || []), {
                                  id: nextId(),
                                  title: newSheetTitle.trim(),
                                  instructionText: newSheetInstructions.trim(),
                                  maxGrade: newSheetMaxGrade,
                                  deadline: newSheetDeadline + ':00',
                                  fileUrl,
                                  fileName: pendingSheetFile?.name || '',
                                  createdAt: Date.now(),
                                }],
                              }));
                              setShowAddSheet(false);
                              setNewSheetTitle('');
                              setNewSheetInstructions('');
                              setNewSheetMaxGrade(5);
                              setNewSheetDeadline('');
                              setPendingSheetFile(null);
                            };
                            if (pendingSheetFile) {
                              reader.readAsDataURL(pendingSheetFile);
                            } else {
                              reader.onload({ target: { result: '' } });
                            }
                          }}
                        >Add Sheet</button>
                      </div>
                    </div>
                  )}

                  {(editSubj.sheets || []).length === 0 && !showAddSheet ? (
                    <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '16px 0', textAlign: 'center' }}>
                      No sheets yet. Click "Add Sheet" to create one.
                    </div>
                  ) : (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {(editSubj.sheets || []).map((sheet, si) => (
                        <div key={sheet.id} style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: 14 }}>{sheet.title}</div>
                              {sheet.instructionText && (
                                <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>{sheet.instructionText}</div>
                              )}
                              <div style={{ display: 'flex', gap: 12, marginTop: 6, fontSize: 11, color: 'var(--text3)' }}>
                                <span>Max Grade: <strong>{sheet.maxGrade}</strong></span>
                                <span>Deadline: <strong>{new Date(sheet.deadline).toLocaleString()}</strong></span>
                                {sheet.fileName && <span>File: <strong>{sheet.fileName}</strong></span>}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => {
                                setEditSubj(prev => ({ ...prev, sheets: (prev.sheets || []).filter(sh => sh.id !== sheet.id) }));
                              }}>Remove</button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {detailTab === 'manage' && (
            <>
              <div style={{ display: 'flex', gap: 0, marginTop: 16, width: '100%', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                <button onClick={() => setManageTab('students')} style={{
                  flex: 1, padding: '7px 0', border: 'none', fontSize: 12,
                  fontWeight: manageTab === 'students' ? 600 : 400,
                  background: manageTab === 'students' ? 'var(--primary)' : 'var(--bg2)',
                  color: manageTab === 'students' ? '#fff' : 'var(--text2)',
                  cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
                }}>Student Manage</button>
                <button onClick={() => setManageTab('schedule')} style={{
                  flex: 1, padding: '7px 0', border: 'none', borderLeft: '1px solid var(--border)', fontSize: 12,
                  fontWeight: manageTab === 'schedule' ? 600 : 400,
                  background: manageTab === 'schedule' ? 'var(--primary)' : 'var(--bg2)',
                  color: manageTab === 'schedule' ? '#fff' : 'var(--text2)',
                  cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
                }}>Schedule Manage</button>
              </div>

              {manageTab === 'schedule' ? (
                <>
                  {/* Grade / Year */}
                  <div style={{ marginTop: 16 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8 }}>Grade / Year</div>
                    <input
                      className="input"
                      style={{ fontSize: 13, padding: '6px 10px', maxWidth: 300 }}
                      placeholder="e.g. Grade 10, Year 2, etc."
                      value={editSubj.grade || ''}
                      onChange={e => updateSubjField('grade', e.target.value)}
                    />
                  </div>

                  <hr style={{ margin: '16px 0', border: 'none', borderTop: '1px solid var(--border)' }} />

                  {/* Schedule */}
                  <div style={{ marginTop: 16 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8 }}>
                      Schedule ({editSubj.schedule.length} slot{editSubj.schedule.length !== 1 ? 's' : ''})
                    </div>
                    {editSubj.schedule.map((entry, i) => (
                      <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
                        <select value={entry.day} onChange={e => updateScheduleEntry(i, 'day', parseInt(e.target.value))}
                          style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', background: 'var(--bg2)', color: 'var(--text)' }}>
                          {DAYS.map((d, di) => <option key={di} value={di}>{d.slice(0, 3)}</option>)}
                        </select>
                        <input type="time" value={entry.startTime} onChange={e => updateScheduleEntry(i, 'startTime', e.target.value)}
                          style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg2)' }} />
                        <span style={{ fontSize: 12, color: 'var(--text3)' }}>to</span>
                        <input type="time" value={entry.endTime} onChange={e => updateScheduleEntry(i, 'endTime', e.target.value)}
                          style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg2)' }} />
                        <input className="input" style={{ width: 120, fontSize: 12, padding: '6px 10px' }} placeholder="Room / Place"
                          value={entry.place} onChange={e => updateScheduleEntry(i, 'place', e.target.value)} />
                        {editSubj.schedule.length > 1 && (
                          <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => removeScheduleEntry(i)}><Icon name="x" size={14} /></button>
                        )}
                      </div>
                    ))}
                    <button className="btn btn-ghost btn-sm" onClick={addScheduleEntry}>+ Add time slot</button>
                  </div>

                  <hr style={{ margin: '16px 0', border: 'none', borderTop: '1px solid var(--border)' }} />

                  {/* Chat Permissions */}
                  <div style={{ marginTop: 20 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8 }}>Chat Permissions</div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, fontSize: 13, cursor: 'pointer' }}>
                      <input type="checkbox" checked={editSubj.permissions?.allowChat !== false}
                        onChange={e => updateSubjField('permissions', { ...editSubj.permissions, allowChat: e.target.checked })} />
                      Allow users to chat
                    </label>
                    {editSubj.permissions?.allowChat !== false && (
                      <>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, fontSize: 13, cursor: 'pointer' }}>
                          <input type="checkbox" checked={editSubj.permissions?.teacherOnlyChat === true}
                            onChange={e => updateSubjField('permissions', { ...editSubj.permissions, teacherOnlyChat: e.target.checked })} />
                          Only the subject teacher can chat
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, fontSize: 13 }}>
                          <span>Message cooldown:</span>
                          <input type="number" min="0" max="60" value={editSubj.permissions?.messageCooldown || 0}
                            onChange={e => updateSubjField('permissions', { ...editSubj.permissions, messageCooldown: Math.max(0, parseInt(e.target.value) || 0) })}
                            style={{ width: 60, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg2)' }} />
                          <span style={{ color: 'var(--text3)' }}>seconds</span>
                        </div>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Students */}
                  <div style={{ marginTop: 16 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 12 }}>
                      Enrolled Students ({(() => {
                    const filtered = users.filter(u => (u.role === 'student' || !u.role) && u.enrolledIds?.some(eid => {
                      const parts = eid.split('_');
                      return parts.length >= 2 && parts[parts.length - 2] === editSubj._id;
                    }));
                    return filtered.length;
                  })()})
                </div>
                {(() => {
                  const enrolledStudents = users.filter(u => (u.role === 'student' || !u.role) && u.enrolledIds?.some(eid => {
                    const parts = eid.split('_');
                    return parts.length >= 2 && parts[parts.length - 2] === editSubj._id;
                  }));
                  if (enrolledStudents.length === 0) {
                    return <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '12px 0' }}>No enrolled students yet.</div>;
                  }
                  return enrolledStudents.map((student, idx) => {
                    const gradeOpen = openStudentGrade === student.userCode;
                    const resultsOpen = openStudentResults === student.userCode;
                    const sheetsOpen = openStudentSheets === student.userCode;
                    const g = editSubj.grades?.[student.userCode] || {};
                    const studentSubs = quizSubmissions.filter(s => s.studentCode === student.userCode);
                    const totalSubmittedTasks = studentSubs.length;
                    const totalTasks = (editSubj.quiz?.tasks || []).length;
                    return (
                      <React.Fragment key={student.userCode}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0', borderBottom: idx < enrolledStudents.length - 1 ? '1px solid var(--border)' : 'none' }}>
                          <div style={{ flex: 1, fontSize: 13, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span>{student.name} <span style={{ color: 'var(--text3)', fontWeight: 400 }}>({student.userCode})</span></span>
                            {totalTasks > 0 && (
                              <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'var(--bg3)', color: 'var(--text3)' }}>
                                Quiz: {totalSubmittedTasks}/{totalTasks}
                              </span>
                            )}
                          </div>
                          <button className="btn btn-ghost btn-sm" onClick={() => setOpenStudentResults(resultsOpen ? null : student.userCode)}>
                            {resultsOpen ? 'Hide Results' : 'Quiz Results'}
                          </button>
                          <button className="btn btn-ghost btn-sm" onClick={() => setOpenStudentSheets(sheetsOpen ? null : student.userCode)}>
                            {sheetsOpen ? 'Hide Sheets' : 'View Sheets'}
                          </button>
                          <button className="btn btn-ghost btn-sm" onClick={() => setOpenStudentGrade(gradeOpen ? null : student.userCode)}>
                            {gradeOpen ? 'Hide Grades' : 'Grades'}
                          </button>
                        </div>

                        {resultsOpen && (
                          <div style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', margin: '12px 0' }}>
                            <div style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, color: 'var(--text)', background: 'var(--bg1)', borderBottom: '1px solid var(--border)' }}>Quizzes</div>
                            <div style={{ padding: 12 }}>
                            {(editSubj.quiz?.tasks || []).length === 0 ? (
                              <div style={{ color: 'var(--text3)', fontSize: 12, fontStyle: 'italic', padding: '8px 0' }}>No quiz tasks for this subject.</div>
                            ) : (
                              (editSubj.quiz?.tasks || []).map((task) => {
                                const sub = studentSubs.find(s => s.taskId === task.id);
                                const isExpanded = expandedResults[task.id];
                                return (
                                  <div key={task.id} style={{ background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 6, marginTop: 6, padding: 10 }}>
                                    <div
                                      onClick={() => sub && setExpandedResults(prev => ({ ...prev, [task.id]: !prev[task.id] }))}
                                      style={{
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        marginBottom: isExpanded ? 6 : 0,
                                        cursor: sub ? 'pointer' : 'default', userSelect: 'none',
                                        transition: 'margin-bottom 0.15s ease',
                                      }}
                                    >
                                      <span style={{ fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                                        {sub && (
                                          <span style={{
                                            display: 'inline-block',
                                            transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                                            transition: 'transform 0.15s ease',
                                            fontSize: 10, color: 'var(--text3)', flexShrink: 0,
                                          }}>▶</span>
                                        )}
                                        {task.title}
                                      </span>
                                      {sub ? (
                                        <span style={{ fontSize: 12, fontWeight: 600, color: sub.score >= sub.total / 2 ? 'var(--accent3)' : 'var(--danger)' }}>
                                          Score: {sub.score}/{sub.total}
                                        </span>
                                      ) : (
                                        <span style={{ fontSize: 12, color: 'var(--text3)' }}>Not submitted</span>
                                      )}
                                    </div>
                                    {sub && isExpanded && (task.questions || []).map((q, qi) => {
                                      const selected = sub.answers?.[q.id];
                                      const correctOpt = q.options.find(o => o.correct);
                                      const isCorrect = selected === correctOpt?.id;
                                      return (
                                        <div key={q.id} style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 4, padding: 8, marginBottom: 4 }}>
                                          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                                            {isCorrect ? (
                                              <span style={{ color: 'var(--accent3)' }}>✓</span>
                                            ) : (
                                              <span style={{ color: 'var(--danger)' }}>✗</span>
                                            )}
                                            {qi + 1}. {q.question}
                                          </div>
                                          {q.options.map(o => {
                                            const isSelected = selected === o.id;
                                            const isCorrectAnswer = o.correct;
                                            let bg = 'transparent';
                                            let borderColor = 'transparent';
                                            if (isCorrectAnswer) { bg = 'rgba(45,138,78,0.12)'; borderColor = 'var(--accent3)'; }
                                            else if (isSelected && !isCorrectAnswer) { bg = 'rgba(197,48,48,0.1)'; borderColor = 'var(--danger)'; }
                                            return (
                                              <div key={o.id} style={{
                                                display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px',
                                                marginBottom: 2, borderRadius: 4, background: bg,
                                                border: `1px solid ${borderColor}`, fontSize: 11,
                                              }}>
                                                <span style={{
                                                  width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                                                  background: isCorrectAnswer ? 'var(--accent3)' : isSelected && !isCorrectAnswer ? 'var(--danger)' : 'var(--text3)',
                                                }} />
                                                <span style={{
                                                  fontWeight: isSelected ? 600 : 400,
                                                  color: isCorrectAnswer ? 'var(--accent3)' : isSelected && !isCorrectAnswer ? 'var(--danger)' : 'var(--text)',
                                                }}>{o.text}</span>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })
                            )}
                            </div>
                          </div>
                        )}

                        {sheetsOpen && (
                          <div style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', margin: '12px 0' }}>
                            <div style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, color: 'var(--text)', background: 'var(--bg1)', borderBottom: '1px solid var(--border)' }}>Sheets</div>
                            <div style={{ padding: 12 }}>
                            {(editSubj.sheets || []).length === 0 ? (
                              <div style={{ color: 'var(--text3)', fontSize: 12, fontStyle: 'italic', padding: '8px 0' }}>No sheets for this subject.</div>
                            ) : (
                              (editSubj.sheets || []).map((sheet) => {
                                const studentSheetSubs = sheetSubmissions.filter(s => s.studentCode === student.userCode && s.sheetId === sheet.id);
                                const sub = studentSheetSubs.length > 0 ? studentSheetSubs[0] : null;
                                const sheetExpanded = expandedSheets[sheet.id];
                                const isPastDeadline = new Date(sheet.deadline) < Date.now();
                                return (
                                  <div key={sheet.id} style={{ background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 6, marginTop: 6, padding: 10 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                      <span style={{ fontWeight: 600, fontSize: 13 }}>{sheet.title}</span>
                                      {sub ? (
                                        <span style={{ fontSize: 12, fontWeight: 600, color: sub.grade != null ? (sub.grade >= sub.maxGrade / 2 ? 'var(--accent3)' : 'var(--danger)') : 'var(--primary)' }}>
                                          {sub.grade != null ? `Grade: ${sub.grade}/${sub.maxGrade}` : 'Submitted (awaiting grade)'}
                                        </span>
                                      ) : (
                                        <span style={{ fontSize: 12, color: isPastDeadline ? 'var(--danger)' : 'var(--text3)' }}>
                                          {isPastDeadline ? 'Past deadline' : 'Not submitted'}
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 6 }}>
                                      Max Grade: {sheet.maxGrade} · Deadline: {new Date(sheet.deadline).toLocaleString()}
                                    </div>
                                    {sub && sub.fileUrl && (
                                      <div style={{ marginTop: 6 }}>
                                        <button className="btn btn-ghost btn-sm" onClick={() => setViewingSheetFile(sub.fileUrl)}>
                                          View Submitted PDF
                                        </button>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                                          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)' }}>Grade:</span>
                                          <input type="number" min="0" max={sheet.maxGrade}
                                            value={sub.grade != null ? sub.grade : ''}
                                            onChange={e => {
                                              const val = parseInt(e.target.value);
                                              if (!isNaN(val) && val >= 0 && val <= sheet.maxGrade) {
                                                const submissions = [...sheetSubmissions];
                                                const idx = submissions.findIndex(s => s.studentCode === student.userCode && s.sheetId === sheet.id);
                                                if (idx >= 0) {
                                                  submissions[idx] = { ...submissions[idx], grade: val, maxGrade: sheet.maxGrade };
                                                  setSheetSubmissions(submissions);
                                                }
                                              }
                                            }}
                                            style={{ width: 60, padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg)', textAlign: 'center' }}
                                          />
                                          <span style={{ fontSize: 12, color: 'var(--text3)' }}>/ {sheet.maxGrade}</span>
                                          <button className="btn btn-success btn-sm"
                                            disabled={sub.grade == null}
                                            onClick={() => {
                                              if (sub.grade != null) {
                                                guestClient.sendSheetGrade(editSubj._id, sheet.id, student.userCode, sub.grade, sheet.maxGrade);
                                              }
                                            }}>
                                            Save Grade
                                          </button>
                                          {sub.gradedAt && (
                                            <span style={{ fontSize: 10, color: 'var(--text3)' }}>Graded {new Date(sub.gradedAt).toLocaleString()}</span>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                    {!sub && sheet.fileUrl && (
                                      <div style={{ marginTop: 4 }}>
                                        <button className="btn btn-ghost btn-sm" onClick={() => setViewingSheetFile(sheet.fileUrl)}>
                                          View Teacher Sheet
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            )}
                            </div>
                          </div>
                        )}

                        {gradeOpen && (
                          <div style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', margin: '12px 0' }}>
                            <div style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, color: 'var(--text)', background: 'var(--bg1)', borderBottom: '1px solid var(--border)' }}>Grades</div>
                            <div style={{ display: 'flex', background: 'var(--bg2)', borderBottom: '1px solid var(--border)', fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                              <div style={{ padding: '8px 14px', flex: 1 }}>Category</div>
                              <div style={{ padding: '8px 14px', width: 140, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center' }}>Grade</div>
                            </div>
                            {['practical', 'oralExam', 'coursework', 'midterm', 'finalExam'].map((field, fi) => {
                              const maxVals = { practical: 15, oralExam: 10, coursework: 25, midterm: 20, finalExam: 50 };
                              const maxVal = maxVals[field];
                              const labels = { practical: 'Practical', oralExam: 'Oral Exam', coursework: 'Coursework', midterm: 'Midterm Exam', finalExam: 'Final Exam' };
                              const autoFields = ['practical', 'coursework'];
                              const isAuto = autoFields.includes(field);
                              const cellKey = `${student.userCode}_${field}`;
                              const isEditing = !isAuto && editingGradeCell === cellKey;
                              return (
                                <div key={field} style={{ display: 'flex', alignItems: 'center', fontSize: 13, borderBottom: fi < 4 ? '1px solid var(--border)' : 'none', background: fi % 2 === 0 ? 'var(--bg)' : 'var(--bg1)' }}>
                                  <div style={{ padding: '8px 14px', flex: 1, fontWeight: 500 }}>{labels[field]} <span style={{ color: isAuto ? 'var(--accent3)' : 'var(--text3)', fontWeight: 400, fontSize: 11 }}>{isAuto ? '(auto)' : '(max ' + maxVal + ')'}</span></div>
                                  <div
                                    style={{ padding: '8px 14px', width: 140, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center', cursor: isAuto ? 'default' : 'pointer', userSelect: 'none' }}
                                    onDoubleClick={isAuto ? undefined : () => setEditingGradeCell(cellKey)}
                                  >
                                    {isAuto ? (
                                      <span style={{ color: g[field] !== undefined && g[field] !== '' ? 'var(--accent3)' : 'var(--text3)', fontWeight: 600 }}>
                                        {g[field] !== undefined && g[field] !== '' ? `${g[field]}/${maxVal}` : `0/${maxVal}`}
                                      </span>
                                    ) : (
                                      (() => {
                                        const commitGrade = () => {
                                          setEditingGradeCell(null);
                                          const subj = editSubjRef.current;
                                          if (subj) {
                                            const subjIdx = subjects.findIndex(s => s._id === subj._id);
                                            if (subjIdx >= 0) {
                                              const updated = [...subjects];
                                              updated[subjIdx] = { ...subj };
                                              setSubjects(updated);
                                              handleSave(updated);
                                            }
                                          }
                                        };
                                        return isEditing ? (
                                        <input
                                          type="number" min="0" max={maxVal}
                                          value={g[field] ?? ''}
                                          autoFocus
                                          onBlur={commitGrade}
                                          onKeyDown={e => { if (e.key === 'Enter') commitGrade(); }}
                                          onChange={e => {
                                            const val = e.target.value;
                                            setEditSubj(prev => ({
                                              ...prev,
                                              grades: { ...prev.grades, [student.userCode]: { ...(prev.grades?.[student.userCode] || {}), [field]: val === '' ? '' : Math.min(maxVal, Math.max(0, parseInt(val) || 0)) } },
                                            }));
                                          }}
                                          style={{ width: 70, padding: '4px 6px', borderRadius: 4, border: '1px solid var(--primary)', fontSize: 12, fontFamily: 'Inter, sans-serif', color: 'var(--text)', background: 'var(--bg)', textAlign: 'center', outline: 'none' }}
                                        />
                                      ) : (
                                        <span style={{ color: g[field] !== undefined && g[field] !== '' ? 'var(--text)' : 'var(--text3)' }}>
                                          {g[field] !== undefined && g[field] !== '' ? `${g[field]}/${maxVal}` : `0/${maxVal}`}
                                        </span>
                                      );
                                    })()
                                  )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </React.Fragment>
                    );
                  });
                })()}
              </div>
              </>
            )}
          </>
          )}
        </div>
      </div>
    </>
  );
  }

  // ----------- LIST VIEW -----------
  return (
    <>
      {viewingSheetFile && (
        <PdfOverlay
          src={viewingSheetFile}
          title="Sheet Preview"
          onClose={() => setViewingSheetFile(null)}
        />
      )}
      <div style={{
        padding: '16px 24px', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
      }}>
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 700 }}>Teaching Subject</h3>
          <p style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>
            Manage your subjects and weekly schedule
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-primary btn-sm" onClick={openNewSubject}>+ Add Subject</button>
          <button className={`btn btn-sm ${saved ? 'btn-success' : 'btn-primary'}`} onClick={handleSave}>
            {saved ? <><Icon name="check" size={14} /> Saved</> : 'Save'}
          </button>
        </div>
      </div>

      <div style={{ padding: '0 24px', marginTop: 16, flexShrink: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8, letterSpacing: '0.03em' }}>
          Your Subjects ({subjects.length})
        </div>
        {subjects.length === 0 ? (
          <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '8px 0' }}>
            No subjects yet. Click "Add Subject" to create one.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
            {subjects.map(s => (
              <div key={s._id} style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 12px', background: 'var(--bg2)',
                border: '1px solid var(--border)', borderRadius: 8,
                cursor: 'pointer',
              }} onClick={() => openSubjectDetail(s)}>
                <div style={{ flex: 1, pointerEvents: 'none' }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{s.name}</span>
                  <span style={{ fontSize: 11, color: 'var(--text3)', marginLeft: 8 }}>
                    {s.schedule.length} slot{s.schedule.length !== 1 ? 's' : ''}
                    {s.schedule[0] && ` · ${DAYS[s.schedule[0].day].slice(0, 3)} ${fmtTimeAMPM(s.schedule[0].startTime)}-${fmtTimeAMPM(s.schedule[0].endTime)}`}
                  </span>
                  {(() => {
                    const b = s.books || {};
                    const total = (b.workbook?.url ? 1 : 0) + (b.textbook?.url ? 1 : 0) + (b.additionalPdfs || []).length;
                    return total > 0 ? (
                      <span style={{ fontSize: 11, color: 'var(--accent3)', marginLeft: 8 }}>
                        · {total} book{total !== 1 ? 's' : ''}
                      </span>
                    ) : null;
                  })()}
                </div>
                <div style={{ pointerEvents: 'auto' }}>
                  <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={e => { e.stopPropagation(); deleteSubject(s._id); }}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '0 24px 24px' }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8, letterSpacing: '0.03em' }}>
          Weekly Timetable
        </div>
        <div ref={gridRef} style={{
          display: 'grid',
          gridTemplateColumns: '60px repeat(7, 1fr)',
          gap: 1,
          background: 'var(--border)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          overflow: 'hidden',
          minWidth: 700,
          position: 'relative',
        }}>
          <div style={{ background: 'var(--bg2)', padding: 8, textAlign: 'center', fontWeight: 600, fontSize: 10, color: 'var(--text3)', letterSpacing: '0.04em' }}>Time</div>
          {DAYS.map((d, i) => (
            <div key={i} style={{
              background: 'var(--bg2)', padding: '8px 4px', textAlign: 'center',
              fontWeight: 700, fontSize: 11, color: i >= 5 ? 'var(--danger)' : 'var(--text)',
              borderLeft: '1px solid var(--border)',
            }}>
              {d.slice(0, 3)}
            </div>
          ))}

          {HOURS.map(hour => (
            <React.Fragment key={hour}>
              <div data-hour={hour} style={{
                background: 'var(--bg2)',
                padding: '4px 6px',
                fontSize: 9, color: 'var(--text3)', textAlign: 'right',
                fontFamily: 'JetBrains Mono, monospace',
                borderTop: '1px solid var(--border)',
                borderLeft: Math.floor(currentHour) === hour ? '3px solid #ef4444' : 'none',
              }}>
                {fmtAMPM(hour)}
              </div>
              {[0, 1, 2, 3, 4, 5, 6].map(day => {
                const entries = gridEntries.filter(e => e.day === day && Math.floor(e.start) === hour);
                return (
                  <div key={day} style={{
                    background: 'var(--bg3)',
                    borderTop: '1px solid var(--border)',
                    borderLeft: '1px solid var(--border)',
                    minHeight: 40,
                    padding: 2,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  }}>
                    {entries.length === 0 ? (
                      <div style={{ flex: 1, minHeight: 36 }} />
                    ) : (
                      entries.map((e, ei) => (
                        <div key={ei} style={{
                          background: 'rgba(30,58,95,0.12)',
                          border: '1px solid rgba(30,58,95,0.25)',
                          borderRadius: 4,
                          padding: '3px 5px',
                          fontSize: 9,
                          lineHeight: 1.3,
                          overflow: 'hidden',
                        }}>
                          <div style={{ fontWeight: 700, color: 'var(--primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {e.subjectName}
                          </div>
                          <div style={{ color: 'var(--text3)', fontSize: 8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {fmtTimeAMPM(e.startTime)}-{fmtTimeAMPM(e.endTime)}
                          </div>
                          {e.place && (
                            <div style={{ color: 'var(--text3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {e.place}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}

          {lineTop !== null && (
            <>
              <div style={{
                position: 'absolute', left: 60, right: 0,
                top: lineTop, height: 2, background: '#ef4444',
                zIndex: 10, pointerEvents: 'none',
                boxShadow: '0 0 6px rgba(239,68,68,0.4)',
              }} />
              <div style={{
                position: 'absolute', left: 56, top: lineTop,
                width: 8, height: 8, borderRadius: '50%', background: '#ef4444',
                transform: 'translateY(-50%)',
                zIndex: 10, pointerEvents: 'none',
                boxShadow: '0 0 4px rgba(239,68,68,0.5)',
              }} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
