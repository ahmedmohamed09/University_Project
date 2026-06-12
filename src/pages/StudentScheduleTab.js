import React, { useState, useEffect, useRef } from 'react';
import { guestClient } from '../renderer/guestClient';
import Icon from '../components/Icon';
import PdfOverlay from '../components/PdfOverlay';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const HOURS = [];
for (let h = 0; h <= 23; h++) HOURS.push(h);

function fmtAMPM(h) {
  const period = h < 12 ? 'AM' : 'PM';
  const hour = h % 12 || 12;
  return `${hour}:00 ${period}`;
}

function getAllQuestions(quizData) {
  const tasks = quizData.tasks || [];
  return tasks.reduce((acc, t) => acc.concat(t.questions || []), []);
}

function timeToDecimal(t) {
  const [h, m] = t.split(':').map(Number);
  return h + m / 60;
}

function fmtTimeAMPM(t) {
  const [hh, mm] = t.split(':').map(Number);
  const period = hh < 12 ? 'AM' : 'PM';
  const hour = hh % 12 || 12;
  return `${hour}:${String(mm).padStart(2, '0')} ${period}`;
}

function ScheduleGrid({ entries, currentHour, nowFraction, showNow }) {
  const gridRef = useRef(null);
  const [lineTop, setLineTop] = useState(null);

  useEffect(() => {
    if (!showNow) return;
    const el = gridRef.current?.querySelector(`[data-hour="${Math.floor(currentHour)}"]`);
    if (!el || !gridRef.current) return;
    const gridRect = gridRef.current.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const top = elRect.top - gridRect.top + (nowFraction * elRect.height);
    setLineTop(top);
  }, [showNow, currentHour, nowFraction]);

  return (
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
              borderLeft: showNow && Math.floor(currentHour) === hour ? '3px solid #ef4444' : 'none',
            }}>
            {fmtAMPM(hour)}
          </div>
          {[0, 1, 2, 3, 4, 5, 6].map(day => {
            const cellEntries = entries.filter(e => e.day === day && Math.floor(e.start) === hour);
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
                {cellEntries.length === 0 ? (
                  <div style={{ flex: 1, minHeight: 36 }} />
                ) : (
                  cellEntries.map((e, ei) => (
                    <div key={ei} style={{
                      background: 'rgba(45,138,78,0.12)',
                      border: '1px solid rgba(45,138,78,0.25)',
                      borderRadius: 4,
                      padding: '3px 5px',
                      fontSize: 9,
                      lineHeight: 1.3,
                      overflow: 'hidden',
                    }}>
                      <div style={{ fontWeight: 700, color: 'var(--accent3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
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

      {showNow && lineTop !== null && (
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
  );
}

function SubjectDetail({ subjectId, allSubjects, enrolledIds, onBack }) {
  const [materialsTab, setMaterialsTab] = useState('course');
  const [detailTab, setDetailTab] = useState('manage');
  const [tasksTab, setTasksTab] = useState('quiz');
  const [activeTaskId, setActiveTaskId] = useState(null);
  const [taskTimeLeft, setTaskTimeLeft] = useState({});
  const [taskSubmitted, setTaskSubmitted] = useState({});
  const [taskResults, setTaskResults] = useState({});
  const [expandedSubmitted, setExpandedSubmitted] = useState({});
  const [quizAnswers, setQuizAnswers] = useState({});
  const [existingSheetSubs, setExistingSheetSubs] = useState({});
  const [pendingSheetFile, setPendingSheetFile] = useState({});
  const [viewingStudentSheetFile, setViewingStudentSheetFile] = useState(null);
  const [practicalGrades, setPracticalGrades] = useState({});
  const [courseworkGrades, setCourseworkGrades] = useState({});
  const [subjectGrades, setSubjectGrades] = useState({});
  const [manageTab, setManageTab] = useState('grades');
  const entries = allSubjects.filter(s => s.subjectId === subjectId);
  const subjectName = entries[0]?.subjectName || '';
  const teacherName = entries[0]?.teacherName || '';
  const quizData = entries[0]?.quiz || {};
  const quizAnswersRef = useRef({});
  const submittedTasksRef = useRef({});

  // Load existing submissions from server on mount / when quizData changes
  useEffect(() => {
    const tasks = quizData.tasks || [];
    const existing = guestClient.existingSubmissions || {};
    const submitted = {};
    const results = {};
    for (const task of tasks) {
      const existingSub = existing[task.id];
      if (existingSub) {
        submitted[task.id] = true;
        submittedTasksRef.current[task.id] = true;
        // Rebuild results from server data
        const questions = task.questions || [];
        const taskResults = questions.map(q => {
          const selected = existingSub.answers?.[q.id];
          const correct = q.options.find(o => o.correct);
          const isCorrect = selected === correct?.id;
          return { questionId: q.id, selected, correctId: correct?.id, isCorrect };
        });
        results[task.id] = { score: existingSub.score, total: existingSub.total, results: taskResults };
      }
    }
    if (Object.keys(submitted).length > 0) {
      setTaskSubmitted(prev => ({ ...prev, ...submitted }));
      setTaskResults(prev => ({ ...prev, ...results }));
    }
  }, [quizData]);

  useEffect(() => {
    // Load existing sheet submissions
    setExistingSheetSubs(guestClient.existingSheetSubmissions || {});
    // Load initial practical grades
    setPracticalGrades(guestClient.practicalGrades || {});
    setCourseworkGrades(guestClient.courseworkGrades || {});

    const onSheetSubs = (e) => {
      setExistingSheetSubs(e.detail.existingSubmissions || {});
    };
    const onSheetGrade = (e) => {
      setExistingSheetSubs(prev => ({
        ...prev,
        [e.detail.sheetId]: { ...(prev[e.detail.sheetId] || {}), grade: e.detail.grade, maxGrade: e.detail.maxGrade, gradedAt: e.detail.gradedAt },
      }));
    };
    guestClient.addEventListener('sheet_submissions_updated', onSheetSubs);
    guestClient.addEventListener('sheet_grade_updated', onSheetGrade);

    const onExistingSubs = (e) => {
      const tasks = quizData.tasks || [];
      const existing = e.detail.existingSubmissions || {};
      const submitted = {};
      const results = {};
      for (const task of tasks) {
        const existingSub = existing[task.id];
        if (existingSub) {
          submitted[task.id] = true;
          submittedTasksRef.current[task.id] = true;
          const questions = task.questions || [];
          const taskResults = questions.map(q => {
            const selected = existingSub.answers?.[q.id];
            const correct = q.options.find(o => o.correct);
            const isCorrect = selected === correct?.id;
            return { questionId: q.id, selected, correctId: correct?.id, isCorrect };
          });
          results[task.id] = { score: existingSub.score, total: existingSub.total, results: taskResults };
        }
      }
      if (Object.keys(submitted).length > 0) {
        setTaskSubmitted(prev => ({ ...prev, ...submitted }));
        setTaskResults(prev => ({ ...prev, ...results }));
      }
    };
    guestClient.addEventListener('existing_submissions_updated', onExistingSubs);

    const onPracticalGrade = (e) => {
      setPracticalGrades(prev => ({
        ...prev,
        [e.detail.subjectId]: { grade: e.detail.practicalGrade, max: e.detail.practicalMax },
      }));
    };
    guestClient.addEventListener('practical_grade_updated', onPracticalGrade);
    const onCourseworkGrade = (e) => {
      setCourseworkGrades(prev => ({
        ...prev,
        [e.detail.subjectId]: { grade: e.detail.courseworkGrade, max: e.detail.courseworkMax },
      }));
    };
    guestClient.addEventListener('coursework_grade_updated', onCourseworkGrade);
    const onGradesSync = (e) => {
      if (e.detail.subjectId === subjectId) {
        setSubjectGrades(e.detail.grades || {});
      }
    };
    guestClient.addEventListener('grades_synced', onGradesSync);
    setSubjectGrades(guestClient.subjectGrades?.[subjectId] || {});
    return () => {
      guestClient.removeEventListener('sheet_submissions_updated', onSheetSubs);
      guestClient.removeEventListener('sheet_grade_updated', onSheetGrade);
      guestClient.removeEventListener('existing_submissions_updated', onExistingSubs);
      guestClient.removeEventListener('practical_grade_updated', onPracticalGrade);
      guestClient.removeEventListener('coursework_grade_updated', onCourseworkGrade);
      guestClient.removeEventListener('grades_synced', onGradesSync);
    };
  }, [quizData]);

  useEffect(() => {
    if (!activeTaskId || taskSubmitted[activeTaskId]) return;
    const ttl = taskTimeLeft[activeTaskId];
    if (ttl == null || ttl <= 0) return;
    const id = setInterval(() => {
      setTaskTimeLeft(prev => {
        const current = prev[activeTaskId];
        if (current <= 1) {
          clearInterval(id);
          handleSubmitTask(activeTaskId);
          return { ...prev, [activeTaskId]: 0 };
        }
        return { ...prev, [activeTaskId]: current - 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [activeTaskId, taskSubmitted]);

  const handleStartTask = (taskId) => {
    const task = (quizData.tasks || []).find(t => t.id === taskId);
    if (!task) return;
    quizAnswersRef.current = { ...quizAnswersRef.current };
    setActiveTaskId(taskId);
    setTaskTimeLeft(prev => ({ ...prev, [taskId]: task.timer || 300 }));
    setTaskSubmitted(prev => ({ ...prev, [taskId]: false }));
  };

  const handleSelectAnswer = (questionId, optionId) => {
    quizAnswersRef.current = { ...quizAnswersRef.current, [questionId]: optionId };
    setQuizAnswers(quizAnswersRef.current);
  };

  const handleSubmitTask = (taskId) => {
    if (submittedTasksRef.current[taskId]) return;
    submittedTasksRef.current = { ...submittedTasksRef.current, [taskId]: true };
    const task = (quizData.tasks || []).find(t => t.id === taskId);
    if (!task) return;
    const questions = task.questions || [];
    const currentAnswers = quizAnswersRef.current;
    let score = 0;
    let totalPoints = 0;
    const results = questions.map(q => {
      const selected = currentAnswers[q.id];
      const correct = q.options.find(o => o.correct);
      const isCorrect = selected === correct?.id;
      const points = q.points || 1;
      totalPoints += points;
      if (isCorrect) score += points;
      return { questionId: q.id, selected, correctId: correct?.id, isCorrect };
    });
    setTaskResults(prev => ({ ...prev, [taskId]: { score, total: totalPoints, results } }));
    setTaskSubmitted(prev => ({ ...prev, [taskId]: true }));
    setTaskTimeLeft(prev => ({ ...prev, [taskId]: 0 }));
    setActiveTaskId(prev => prev === taskId ? null : prev);
    guestClient.sendQuizSubmission(subjectId, taskId, currentAnswers, score, totalPoints);
  };

  const gridEntries = [];
  for (const entry of entries) {
    const start = timeToDecimal(entry.startTime);
    const end = timeToDecimal(entry.endTime);
    gridEntries.push({ ...entry, start, end, duration: end - start });
  }

  return (
    <>
      {viewingStudentSheetFile && (
        <PdfOverlay
          src={viewingStudentSheetFile}
          title="Sheet Preview"
          onClose={() => setViewingStudentSheetFile(null)}
        />
      )}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{
        padding: '12px 24px', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
      }}>
        <button className="btn btn-ghost btn-sm" onClick={onBack}>← Back</button>
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 700 }}>{subjectName}</h3>
          <p style={{ fontSize: 12, color: 'var(--text2)' }}>{teacherName}{entries[0]?.grade ? ` · ${entries[0].grade}` : ''}</p>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '0 24px 24px' }}>
        {/* Main tabs: Subject Manage / Materials / Subject Tasks */}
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

        {detailTab === 'manage' && (
          <>
            {/* Sub-tabs under Subject Manage: My Grades / Schedule */}
            <div style={{ display: 'flex', gap: 0, marginTop: 12, width: '100%', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
              <button onClick={() => setManageTab('grades')} style={{
                flex: 1, padding: '5px 0', border: 'none', fontSize: 11,
                fontWeight: manageTab === 'grades' ? 600 : 400,
                background: manageTab === 'grades' ? 'var(--primary)' : 'var(--bg2)',
                color: manageTab === 'grades' ? '#fff' : 'var(--text2)',
                cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
              }}>My Grades</button>
              <button onClick={() => setManageTab('schedule')} style={{
                flex: 1, padding: '5px 0', border: 'none', borderLeft: '1px solid var(--border)', fontSize: 11,
                fontWeight: manageTab === 'schedule' ? 600 : 400,
                background: manageTab === 'schedule' ? 'var(--primary)' : 'var(--bg2)',
                color: manageTab === 'schedule' ? '#fff' : 'var(--text2)',
                cursor: 'pointer', fontFamily: 'Inter, sans-serif', transition: 'all 0.15s ease',
              }}>Schedule</button>
            </div>

            {manageTab === 'grades' && (
              <div style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', marginTop: 12 }}>
                <div style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, color: 'var(--text)', background: 'var(--bg1)', borderBottom: '1px solid var(--border)' }}>My Grades</div>
                <div style={{ display: 'flex', background: 'var(--bg2)', borderBottom: '1px solid var(--border)', fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  <div style={{ padding: '8px 14px', flex: 1 }}>Category</div>
                  <div style={{ padding: '8px 14px', width: 140, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center' }}>Grade</div>
                </div>
                {['practical', 'oralExam', 'coursework', 'midterm', 'finalExam'].map((field, fi) => {
                  const maxVals = { practical: 15, oralExam: 10, coursework: 25, midterm: 20, finalExam: 50 };
                  const maxVal = maxVals[field];
                  const labels = { practical: 'Practical', oralExam: 'Oral Exam', coursework: 'Coursework', midterm: 'Midterm Exam', finalExam: 'Final Exam' };
                  const val = subjectGrades[field];
                  const hasVal = val !== undefined && val !== null && val !== '';
                  return (
                    <div key={field} style={{ display: 'flex', alignItems: 'center', fontSize: 13, borderBottom: fi < 4 ? '1px solid var(--border)' : 'none', background: fi % 2 === 0 ? 'var(--bg)' : 'var(--bg1)' }}>
                      <div style={{ padding: '8px 14px', flex: 1, fontWeight: 500 }}>{labels[field]}</div>
                      <div style={{ padding: '8px 14px', width: 140, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'center' }}>
                        <span style={{ color: hasVal ? 'var(--text)' : 'var(--text3)', fontWeight: hasVal ? 600 : 400 }}>
                          {hasVal ? `${val}/${maxVal}` : `0/${maxVal}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {manageTab === 'schedule' && (
              <>
                <div style={{ marginTop: 12, fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8 }}>Schedule</div>
                <div style={{ flex: 1, overflow: 'auto', marginBottom: 16 }}>
                  <ScheduleGrid entries={gridEntries} currentHour={0} nowFraction={0} showNow={false} />
                </div>
              </>
            )}
          </>
        )}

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
                  <div style={{ padding: '8px 12px', flex: 1, borderLeft: '1px solid var(--border)' }}>Name</div>
                  <div style={{ padding: '8px 12px', width: 110, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'right' }}>Actions</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <div style={{ padding: '8px 12px', width: 100, flexShrink: 0, fontWeight: 600, color: 'var(--text1)' }}>Workbook</div>
                  <div style={{ padding: '8px 12px', flex: 1, borderLeft: '1px solid var(--border)' }}>
                    {entries[0]?.books?.workbook?.url ? (
                      <span style={{ fontWeight: 500 }}>{entries[0].books.workbook.name}</span>
                    ) : (
                      <span style={{ color: 'var(--text3)', fontStyle: 'italic' }}>Not uploaded yet</span>
                    )}
                  </div>
                  <div style={{ padding: '8px 12px', width: 110, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {entries[0]?.books?.workbook?.url && (
                      <a href={entries[0].books.workbook.url} download style={{ textDecoration: 'none' }}>
                        <button className="btn btn-ghost btn-sm">Download</button>
                      </a>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', fontSize: 13 }}>
                  <div style={{ padding: '8px 12px', width: 100, flexShrink: 0, fontWeight: 600, color: 'var(--text1)' }}>Textbook</div>
                  <div style={{ padding: '8px 12px', flex: 1, borderLeft: '1px solid var(--border)' }}>
                    {entries[0]?.books?.textbook?.url ? (
                      <span style={{ fontWeight: 500 }}>{entries[0].books.textbook.name}</span>
                    ) : (
                      <span style={{ color: 'var(--text3)', fontStyle: 'italic' }}>Not uploaded yet</span>
                    )}
                  </div>
                  <div style={{ padding: '8px 12px', width: 110, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {entries[0]?.books?.textbook?.url && (
                      <a href={entries[0].books.textbook.url} download style={{ textDecoration: 'none' }}>
                        <button className="btn btn-ghost btn-sm">Download</button>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden', marginTop: 8 }}>
                <div style={{ display: 'flex', background: 'var(--bg1)', borderBottom: '1px solid var(--border)', fontSize: 10, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  <div style={{ padding: '8px 12px', flex: 1 }}>Name</div>
                  <div style={{ padding: '8px 12px', width: 110, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'right' }}>Actions</div>
                </div>
                {(entries[0]?.books?.additionalPdfs || []).length === 0 ? (
                  <div style={{ padding: '12px', color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', textAlign: 'center' }}>
                    No supplementary PDFs uploaded yet.
                  </div>
                ) : (
                  (entries[0]?.books?.additionalPdfs || []).map((pdf, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', fontSize: 13, borderBottom: i < (entries[0]?.books?.additionalPdfs || []).length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <div style={{ padding: '8px 12px', flex: 1, fontWeight: 500 }}>{pdf.name}</div>
                      <div style={{ padding: '8px 12px', width: 110, flexShrink: 0, borderLeft: '1px solid var(--border)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {pdf.url && (
                          <a href={pdf.url} download style={{ textDecoration: 'none' }}>
                            <button className="btn btn-ghost btn-sm">Download</button>
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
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

            {tasksTab === 'sheets' ? (
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {(() => {
                  const sheets = entries[0]?.sheets || [];
                  if (sheets.length === 0) {
                    return <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '16px 0', textAlign: 'center' }}>No sheets available yet for this subject.</div>;
                  }
                  return sheets.map((sheet) => {
                    const existing = existingSheetSubs[sheet.id];
                    const isSubmitted = !!existing;
                    const isPastDeadline = new Date(sheet.deadline) < Date.now();
                    const expired = !isSubmitted && isPastDeadline;
                    const hasPending = pendingSheetFile[sheet.id];
                    return (
                      <div key={sheet.id} style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>{sheet.title}</div>
                          {isSubmitted ? (
                            <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'rgba(45,138,78,0.1)', color: 'var(--accent3)' }}>
                              {existing.grade != null ? `Graded: ${existing.grade}/${existing.maxGrade}` : 'Submitted'}
                            </span>
                          ) : expired ? (
                            <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'rgba(197,48,48,0.1)', color: 'var(--danger)' }}>
                              Expired
                            </span>
                          ) : (
                            <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'var(--bg3)', color: 'var(--text3)' }}>
                              Pending
                            </span>
                          )}
                        </div>

                        {sheet.instructionText && (
                          <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 6 }}>{sheet.instructionText}</div>
                        )}

                        <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--text3)', marginBottom: 8 }}>
                          <span>Max Grade: <strong>{sheet.maxGrade}</strong></span>
                          <span>Deadline: <strong>{new Date(sheet.deadline).toLocaleString()}</strong></span>
                        </div>

                        {sheet.fileUrl && (
                          <div style={{ marginBottom: 8 }}>
                            <button className="btn btn-ghost btn-sm" onClick={() => setViewingStudentSheetFile(sheet.fileUrl)}>
                              View Teacher Sheet
                            </button>
                          </div>
                        )}

                        {isSubmitted && existing.fileUrl && (
                          <div style={{ marginBottom: 8 }}>
                            <button className="btn btn-ghost btn-sm" onClick={() => setViewingStudentSheetFile(existing.fileUrl)}>
                              View Your Submission
                            </button>
                          </div>
                        )}

                        {isSubmitted && existing.grade != null && (
                          <div style={{ padding: '8px 12px', background: 'var(--bg3)', borderRadius: 6, border: '1px solid var(--border)', fontSize: 13, marginBottom: 8 }}>
                            <span style={{ fontWeight: 600 }}>Grade: </span>
                            <span style={{ fontWeight: 700, color: existing.grade >= existing.maxGrade / 2 ? 'var(--accent3)' : 'var(--danger)' }}>
                              {existing.grade} / {existing.maxGrade}
                            </span>
                            {existing.gradedAt && (
                              <span style={{ fontSize: 11, color: 'var(--text3)', marginLeft: 8 }}>
                                (graded {new Date(existing.gradedAt).toLocaleString()})
                              </span>
                            )}
                          </div>
                        )}

                        {!isSubmitted && !expired && (
                          <div>
                            <input type="file" id={`sheet-upload-${sheet.id}`} style={{ display: 'none' }} accept=".pdf" onChange={e => {
                              const file = e.target.files[0];
                              if (file) setPendingSheetFile(prev => ({ ...prev, [sheet.id]: file }));
                            }} />
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <button className="btn btn-ghost btn-sm" onClick={() => document.getElementById(`sheet-upload-${sheet.id}`)?.click()}>
                                {hasPending ? pendingSheetFile[sheet.id].name : 'Upload Completed Sheet (PDF)'}
                              </button>
                              {hasPending && (
                                <button className="btn btn-primary btn-sm"
                                  onClick={() => {
                                    const file = pendingSheetFile[sheet.id];
                                    if (!file) return;
                                    const reader = new FileReader();
                                    reader.onload = (e2) => {
                                      const fileUrl = e2.target.result;
                                      guestClient.sendSheetSubmission(subjectId, sheet.id, fileUrl, file.name);
                                      setPendingSheetFile(prev => {
                                        const next = { ...prev };
                                        delete next[sheet.id];
                                        return next;
                                      });
                                      // Optimistically show as submitted
                                      setExistingSheetSubs(prev => ({
                                        ...prev,
                                        [sheet.id]: { sheetId: sheet.id, fileUrl, fileName: file.name, grade: null, maxGrade: null, submittedAt: Date.now() },
                                      }));
                                    };
                                    reader.readAsDataURL(file);
                                  }}
                                >Submit</button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            ) : (quizData.tasks || []).length === 0 ? (
              <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '16px 0', textAlign: 'center' }}>
                No tasks available yet for this subject.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 12 }}>
                {(quizData.tasks || []).map((task) => {
                  const isActive = activeTaskId === task.id;
                  const isSubmitted = taskSubmitted[task.id];
                  const isExpired = task.expiresAt && new Date(task.expiresAt) < Date.now() && !isSubmitted;
                  const ttl = taskTimeLeft[task.id];
                  const result = taskResults[task.id];

                  return (
                    <div key={task.id} style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{task.title}</div>
                        {isSubmitted ? (
                          <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'rgba(45,138,78,0.1)', color: 'var(--accent3)' }}>
                            Submitted
                          </span>
                        ) : isExpired ? (
                          <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'rgba(197,48,48,0.1)', color: 'var(--danger)' }}>
                            Expired
                          </span>
                        ) : isActive ? (
                          <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'rgba(74,158,255,0.1)', color: 'var(--primary)' }}>
                            In Progress
                          </span>
                        ) : (
                          <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'var(--bg3)', color: 'var(--text3)' }}>
                            {(task.questions || []).length} question{(task.questions || []).length !== 1 ? 's' : ''}
                          </span>
                        )}
                      </div>

                      {/* Timer & expiration info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 11, color: 'var(--text2)', marginBottom: 8 }}>
                        <span>{Math.round((task.timer || 300) / 60)} min</span>
                        {task.expiresAt && (
                          <span>Ends {new Date(task.expiresAt).toLocaleString()}</span>
                        )}
                      </div>

                      {isActive && !isSubmitted && !isExpired && (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: ttl <= 60 ? 'rgba(197,48,48,0.08)' : 'var(--bg3)', borderRadius: 6, border: `1px solid ${ttl <= 60 ? 'var(--danger)' : 'var(--border)'}`, marginBottom: 12 }}>
                            <Icon name="clock" size={14} />
                            <span style={{ fontWeight: 700, fontSize: 14, fontFamily: 'JetBrains Mono, monospace', color: ttl <= 60 ? 'var(--danger)' : 'var(--text)' }}>
                              {Math.floor(ttl / 60)}:{(ttl % 60).toString().padStart(2, '0')}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text2)' }}>remaining</span>
                            <div style={{ flex: 1 }} />
                            <button className="btn btn-primary btn-sm" onClick={() => handleSubmitTask(task.id)}>Submit</button>
                          </div>

                          {(task.questions || []).map((q, qi) => (
                            <div key={q.id} style={{ background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 8, padding: 10, marginBottom: 6 }}>
                              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>{qi + 1}. {q.question}</div>
                              {q.options.map(o => {
                                const selected = quizAnswers[q.id] === o.id;
                                return (
                                  <div key={o.id}
                                    onClick={() => handleSelectAnswer(q.id, o.id)}
                                    style={{
                                      display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px',
                                      marginBottom: 3, borderRadius: 6, cursor: 'pointer',
                                      background: selected ? 'rgba(74,158,255,0.1)' : 'transparent',
                                      border: `1px solid ${selected ? 'var(--primary)' : 'transparent'}`,
                                      fontSize: 12, transition: 'all 0.1s ease',
                                    }}
                                  >
                                    <span style={{
                                      width: 12, height: 12, borderRadius: '50%', flexShrink: 0, display: 'flex',
                                      alignItems: 'center', justifyContent: 'center', fontSize: 7, fontWeight: 700,
                                      background: selected ? 'var(--primary)' : 'var(--border)',
                                      color: selected ? '#fff' : 'transparent',
                                    }}>
                                      {selected ? '✓' : ''}
                                    </span>
                                    <span style={{ fontWeight: selected ? 600 : 400 }}>{o.text}</span>
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </>
                      )}

                      {isSubmitted && result && (
                        <div style={{ marginTop: 4 }}>
                          <div
                            onClick={() => setExpandedSubmitted(prev => ({ ...prev, [task.id]: !prev[task.id] }))}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none',
                              padding: '6px 10px', borderRadius: 6,
                              background: expandedSubmitted[task.id] ? 'var(--bg3)' : 'transparent',
                              border: `1px solid ${expandedSubmitted[task.id] ? 'var(--border)' : 'transparent'}`,
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <span style={{
                              display: 'inline-block',
                              transform: expandedSubmitted[task.id] ? 'rotate(90deg)' : 'rotate(0deg)',
                              transition: 'transform 0.15s ease',
                              fontSize: 10, color: 'var(--text3)', flexShrink: 0,
                            }}>▶</span>
                            <span style={{ fontSize: 13, fontWeight: 600, color: result.score >= result.total / 2 ? 'var(--accent3)' : 'var(--danger)' }}>
                              {result.score} / {result.total}
                            </span>
                            <span style={{ fontSize: 11, color: 'var(--text3)' }}>
                              Quiz Final Grade: <strong style={{ color: 'var(--text)' }}>{result.score}</strong> / <strong>{result.total}</strong> pts
                            </span>
                          </div>

                          {expandedSubmitted[task.id] && (
                            <div style={{ marginTop: 8 }}>
                              {(task.questions || []).map((q, qi) => {
                                const r = result.results.find(res => res.questionId === q.id);
                                return (
                                  <div key={q.id} style={{ background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 6, padding: 8, marginTop: 6 }}>
                                    <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4 }}>{qi + 1}. {q.question} <span style={{ fontWeight: 400, fontSize: 10, color: 'var(--text3)' }}>({q.points || 1} pt{q.points !== 1 ? 's' : ''})</span></div>
                                    {q.options.map(o => {
                                      const isSelected = r?.selected === o.id;
                                      const isCorrectAnswer = o.correct;
                                      let bg = 'transparent';
                                      let borderColor = 'transparent';
                                      if (isCorrectAnswer) { bg = 'rgba(45,138,78,0.12)'; borderColor = 'var(--accent3)'; }
                                      else if (isSelected && !isCorrectAnswer) { bg = 'rgba(197,48,48,0.1)'; borderColor = 'var(--danger)'; }
                                      return (
                                        <div key={o.id} style={{
                                          display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px',
                                          marginBottom: 2, borderRadius: 4, background: bg,
                                          border: `1px solid ${borderColor}`, fontSize: 12,
                                        }}>
                                          <span style={{
                                            width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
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
                          )}
                        </div>
                      )}

                      {!isActive && !isSubmitted && !isExpired && (
                        <button className="btn btn-primary btn-sm" onClick={() => handleStartTask(task.id)}>
                          Start Task
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
    </>
  );
}

export default function StudentScheduleTab({ navigateToSubjectId, onSubjectNavigated }) {
  const [allSubjects, setAllSubjects] = useState([]);
  const [enrolledIds, setEnrolledIds] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [timetableOpen, setTimetableOpen] = useState(true);

  useEffect(() => {
    if (navigateToSubjectId && allSubjects.some(s => s.subjectId === navigateToSubjectId)) {
      setSelectedSubject(navigateToSubjectId);
      onSubjectNavigated?.();
    }
  }, [navigateToSubjectId, allSubjects]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const currentHour = new Date(now).getHours() + new Date(now).getMinutes() / 60;
  const nowFraction = currentHour - Math.floor(currentHour);

  useEffect(() => {
    setAllSubjects(guestClient.allSubjects || []);
    setEnrolledIds(guestClient.enrolledIds || []);

    const onAllSubjects = (e) => setAllSubjects(e.detail.subjects || []);
    const onEnrollment = (e) => setEnrolledIds(e.detail.enrolledIds || []);

    guestClient.addEventListener('all_subjects_updated', onAllSubjects);
    guestClient.addEventListener('enrollment_updated', onEnrollment);
    return () => {
      guestClient.removeEventListener('all_subjects_updated', onAllSubjects);
      guestClient.removeEventListener('enrollment_updated', onEnrollment);
    };
  }, []);

  const uniqueSubjects = allSubjects.filter((s, i, arr) => arr.findIndex(x => x.subjectId === s.subjectId) === i);
  const enrolledSubjectIds = new Set(
    allSubjects.filter(s => enrolledIds.includes(s._id)).map(s => s.subjectId)
  );

  const handleToggleSubject = (entry, doEnroll) => {
    const allEntries = allSubjects.filter(s => s.subjectId === entry.subjectId);
    allEntries.forEach(s => {
      if (doEnroll) guestClient.enrollSubject(s._id);
      else guestClient.unenrollSubject(s._id);
    });
  };

  const enrolledSubjects = allSubjects.filter(s => enrolledIds.includes(s._id));

  const gridEntries = [];
  for (const entry of enrolledSubjects) {
    const start = timeToDecimal(entry.startTime);
    const end = timeToDecimal(entry.endTime);
    gridEntries.push({ ...entry, start, end, duration: end - start });
  }

  if (selectedSubject) {
    return (
      <SubjectDetail
        subjectId={selectedSubject}
        allSubjects={allSubjects}
        enrolledIds={enrolledIds}
        onBack={() => setSelectedSubject(null)}
      />
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{
        padding: '16px 24px', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0,
      }}>
        <div>
           <h3 style={{ fontSize: 18, fontWeight: 700 }}>Subjects</h3>
          <p style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>
            Browse and manage your subject enrollment
          </p>
        </div>
      </div>

      <div style={{ padding: '0 24px', marginTop: 16, flexShrink: 0 }}>
        {/* Available Subjects */}
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8, letterSpacing: '0.03em' }}>
          Available Subjects ({uniqueSubjects.filter(s => !enrolledSubjectIds.has(s.subjectId)).length})
        </div>
        {(() => {
          const available = uniqueSubjects.filter(s => !enrolledSubjectIds.has(s.subjectId));
          return available.length === 0 ? (
            <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '8px 0' }}>
              {uniqueSubjects.length > 0 ? 'You are enrolled in all available subjects.' : 'No subjects available yet. Teachers will add subjects here.'}
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: 28,
              marginBottom: 12,
            }}>
              {available.map(s => (
                <div key={s.subjectId} style={{
                  position: 'relative',
                  background: 'var(--bg2)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: '32px 14px 14px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                }}>
                  <div style={{ pointerEvents: 'auto' }} onClick={e => e.stopPropagation()}>
                    <button
                      onClick={() => handleToggleSubject(s, true)}
                      title="Enroll"
                      style={{
                        position: 'absolute', top: 8, left: 8, zIndex: 1,
                        background: 'rgba(45,138,78,0.12)',
                        border: '1px solid rgba(45,138,78,0.2)',
                        borderRadius: '50%', cursor: 'pointer',
                        color: 'var(--accent3)',
                        width: 28, height: 28,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: 0, lineHeight: 1,
                        transition: 'all 0.15s ease',
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(45,138,78,0.2)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(45,138,78,0.12)'; }}
                    >
                      <Icon name="plus" size={13} />
                    </button>
                  </div>
                  <div style={{
                    position: 'absolute', top: -22, left: '50%',
                    transform: 'translateX(-50%)',
                    width: 44, height: 44, boxSizing: 'border-box',
                    borderRadius: '50%',
                    border: '3px solid var(--primary)',
                    background: 'rgba(74,158,255,0.1)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 18, fontWeight: 700,
                    color: 'var(--primary)',
                    pointerEvents: 'none',
                  }}>
                    {s.subjectName.charAt(0)}
                  </div>
                  <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--text2)', marginTop: 6 }}>
                    {s.teacherName}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text3)', textAlign: 'center', marginTop: 4 }}>
                    {DAYS[s.day].slice(0, 3)} {fmtTimeAMPM(s.startTime)}-{fmtTimeAMPM(s.endTime)}{s.place ? ` · ${s.place}` : ''}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10 }}>
                    <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>{s.subjectName}</span>
                    <span style={{ fontWeight: 600, fontSize: 11, color: 'var(--text2)' }}>{s.grade || '—'}</span>
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Enrolled Subjects */}
        <hr style={{ margin: '16px 0', border: 'none', borderTop: '1px solid var(--border)' }} />
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8, letterSpacing: '0.03em' }}>
            Enrolled Subjects ({uniqueSubjects.filter(s => enrolledSubjectIds.has(s.subjectId)).length})
          </div>
          {(() => {
            const enrolled = uniqueSubjects.filter(s => enrolledSubjectIds.has(s.subjectId));
            return enrolled.length === 0 ? (
              <div style={{ color: 'var(--text3)', fontSize: 13, fontStyle: 'italic', padding: '8px 0' }}>
                You are not enrolled in any subjects yet.
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                gap: 28,
              }}>
                {enrolled.map(s => (
                  <div key={s.subjectId} onClick={() => setSelectedSubject(s.subjectId)} style={{
                    position: 'relative',
                    background: 'var(--bg2)',
                    border: '1px solid rgba(45,138,78,0.2)',
                    borderRadius: 12,
                    padding: '32px 14px 14px',
                    cursor: 'pointer',
                    boxShadow: '0 1px 4px rgba(45,138,78,0.08)',
                  }}>
                    <div style={{ pointerEvents: 'auto' }} onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => handleToggleSubject(s, false)}
                        title="Unenroll"
                        style={{
                          position: 'absolute', top: 8, left: 8, zIndex: 1,
                          background: 'rgba(197,48,48,0.1)',
                          border: '1px solid rgba(197,48,48,0.2)',
                          borderRadius: '50%', cursor: 'pointer',
                          color: 'var(--danger)',
                          width: 28, height: 28,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          padding: 0, lineHeight: 1,
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(197,48,48,0.2)'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'rgba(197,48,48,0.1)'; }}
                      >
                        <Icon name="x" size={13} />
                      </button>
                    </div>
                    <div style={{
                      position: 'absolute', top: -22, left: '50%',
                      transform: 'translateX(-50%)',
                      width: 44, height: 44, boxSizing: 'border-box',
                      borderRadius: '50%',
                      border: '3px solid rgba(45,138,78,0.9)',
                      background: 'rgba(45,138,78,0.12)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 18, fontWeight: 700,
                      color: 'var(--accent3)',
                      pointerEvents: 'none',
                    }}>
                      {s.subjectName.charAt(0)}
                    </div>
                    <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--text2)', marginTop: 6 }}>
                      {s.teacherName}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text3)', textAlign: 'center', marginTop: 4 }}>
                      {DAYS[s.day].slice(0, 3)} {fmtTimeAMPM(s.startTime)}-{fmtTimeAMPM(s.endTime)}{s.place ? ` · ${s.place}` : ''}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10 }}>
                      <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>{s.subjectName}</span>
                      <span style={{ fontWeight: 600, fontSize: 11, color: 'var(--text2)' }}>{s.grade || '—'}</span>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>

      <hr style={{ margin: '12px 24px', border: 'none', borderTop: '1px solid var(--border)', flexShrink: 0 }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '0 24px 24px' }}>
        <div
          onClick={() => setTimetableOpen(o => !o)}
          style={{
            fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 8,
            letterSpacing: '0.03em', cursor: 'pointer', userSelect: 'none',
            display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
          }}
        >
          <span style={{
            display: 'inline-block',
            transform: timetableOpen ? 'rotate(90deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s ease',
            fontSize: 10,
          }}>▶</span>
          Weekly Timetable
        </div>
        {timetableOpen && (
          <div style={{ flex: 1, overflow: 'auto' }}>
            <ScheduleGrid entries={gridEntries} currentHour={currentHour} nowFraction={nowFraction} showNow={true} />
          </div>
        )}
      </div>
    </div>
  );
}
