import { MSG, ROLES, generateEstablishmentCode } from '../shared/utils';
import RelayClient from '../shared/RelayClient';
import EstablishmentStore from '../shared/EstablishmentStore';

class HostServer extends EventTarget {
  constructor() {
    super();
    this.reset();
    this.relay = null;
    this._saveDebounce = null;
    this._nextMsgId = 1;
    this._syncInterval = null;
    this._hostPingInterval = null;
  }

  reset() {
    if (this._syncInterval) {
      clearInterval(this._syncInterval);
      this._syncInterval = null;
    }
    if (this._hostPingInterval) {
      clearInterval(this._hostPingInterval);
      this._hostPingInterval = null;
    }
    this.establishmentCode = null;
    this.establishmentName = null;
    this.users = new Map();
    this.connectedGuests = new Map();
    this.logs = [];
    this.messages = [];
    this.teacherSubjects = new Map();
    this.enrollments = new Map();
    this.isRunning = false;
    this.createdAt = null;
    this.localIP = 'localhost';
    this.readStates = new Map();
    this._msgVersion = 0;
    this._subjVersion = 0;
    this._lastMsgTimes = new Map();
    this.quizSubmissions = new Map();
    this.sheetSubmissions = new Map();
  }

  _nextId() {
    return this._nextMsgId++;
  }

  broadcastMessage(message, subjectId) {
    const _id = this._nextId();
    this._broadcast({
      type: MSG.HOST_BROADCAST,
      payload: { _id, message, from: 'HOST', timestamp: Date.now(), subjectId: subjectId || null },
    });
    this.messages.push({ _id, message, from: 'HOST', timestamp: Date.now(), isHost: true, subjectId: subjectId || null });
    this._msgVersion++;
    this._addLog(`Broadcast: ${message}`, 'broadcast');
    this._emit('message_sent', { message, from: 'HOST', timestamp: Date.now() });
    this._emit('messages_updated', {});
    this._save();
  }

  sendToGuest(userCode, message, subjectId) {
    const _id = this._nextId();
    this._sendTo(userCode, {
      type: MSG.HOST_MESSAGE,
      payload: { _id, message, from: 'HOST', timestamp: Date.now(), subjectId: subjectId || null },
    });
    this.messages.push({ _id, message, from: 'HOST', timestamp: Date.now(), isHost: true, to: userCode, subjectId: subjectId || null });
    this._msgVersion++;
    this._emit('messages_updated', {});
    this._save();
  }

  removeMessage(msg) {
    const _id = msg && msg._id;
    if (_id == null) return;
    this.messages = this.messages.filter(m => m._id !== _id);
    this._msgVersion++;
    this._broadcast({ type: MSG.REMOVE_MESSAGE, payload: { _id } });
    if (!msg.isHost) {
      this._addLog(`Message from ${msg.from || 'guest'} removed`, 'moderation');
    }
    this._emit('messages_updated', {});
    this._saveNow();
  }

  markRead(userCode, chatKey, lastReadTimestamp) {
    if (!this.readStates.has(userCode)) {
      this.readStates.set(userCode, {});
    }
    this.readStates.get(userCode)[chatKey] = lastReadTimestamp;
    this._save();
  }

  muteUser(userCode, minutes) {
    const user = this.users.get(userCode);
    if (!user || user.role === ROLES.HOST) return;
    user.mutedUntil = Date.now() + minutes * 60 * 1000;
    this._sendTo(userCode, {
      type: MSG.MUTE_USER,
      payload: { durationMinutes: minutes, mutedUntil: user.mutedUntil },
    });
    this._emit('users_updated', { users: this._getUserList() });
    this._addLog(`${user.name} muted for ${minutes} min`, 'moderation');
    this._save();
  }

  unmuteUser(userCode) {
    const user = this.users.get(userCode);
    if (!user || user.role === ROLES.HOST) return;
    user.mutedUntil = null;
    this._sendTo(userCode, { type: MSG.UNMUTE_USER, payload: {} });
    this._emit('users_updated', { users: this._getUserList() });
    this._addLog(`${user.name} unmuted`, 'moderation');
    this._save();
  }

  setUserRole(userCode, role) {
    const user = this.users.get(userCode);
    if (!user || user.role === ROLES.HOST) return;
    user.role = role;
    if (this.connectedGuests.has(userCode)) {
      this._sendTo(userCode, { type: MSG.SET_ROLE, payload: { role } });
    }
    this._emit('users_updated', { users: this._getUserList() });
    this._broadcastGuestList();
    this._addLog(`${user.name} role set to ${role}`, 'moderation');
    this._save();
  }

  setTeacherSubjects(teacherCode, subjects) {
    const oldSubjects = this.teacherSubjects.get(teacherCode) || [];
    this.teacherSubjects.set(teacherCode, subjects);
    if (this.connectedGuests.has(teacherCode)) {
      this._sendTo(teacherCode, {
        type: MSG.SUBJECTS_SYNC,
        payload: { subjects },
      });
    }

    this._cleanupStaleSubmissions();

    // Recalculate practical/coursework grades for all affected students
    for (const subj of subjects) {
      const prefix = `${subj._id}_`;
      const seen = new Set();
      for (const [key] of this.quizSubmissions) {
        if (key.startsWith(prefix)) {
          const studentCode = key.split('_')[1];
          if (!seen.has(studentCode)) {
            seen.add(studentCode);
            this._updatePracticalGrade(studentCode, subj._id, teacherCode);
          }
        }
      }
      const seenSheets = new Set();
      for (const [key] of this.sheetSubmissions) {
        if (key.startsWith(prefix)) {
          const studentCode = key.split('_')[1];
          if (!seenSheets.has(studentCode)) {
            seenSheets.add(studentCode);
            this._updateCourseworkGrade(studentCode, subj._id);
          }
        }
      }
    }

    // Sync cleaned-up submissions to the subject teacher
    for (const subj of subjects) {
      if (this.connectedGuests.has(teacherCode)) {
        this._sendQuizSubmissionsToTeacher(teacherCode, subj._id);
        this._sendSheetSubmissionsToTeacher(teacherCode, subj._id);
      }
    }

    this._subjVersion++;
    this._broadcastAllSubjects();
    this._save();
    // Send full grades to all enrolled students for each subject
    for (const subj of subjects) {
      const subjectPrefix = `${teacherCode}_${subj._id}_`;
      for (const [studentCode, ids] of this.enrollments) {
        if (ids.some(eid => eid.startsWith(subjectPrefix))) {
          this._sendFullGradesToStudent(studentCode, subj._id);
        }
      }
    }
    this._notifyScheduleChanges(teacherCode, oldSubjects, subjects);
  }

  _notifyScheduleChanges(teacherCode, oldSubjects, newSubjects) {
    const user = this.users.get(teacherCode);
    const teacherName = user ? user.name : teacherCode;
    for (const newSubj of newSubjects) {
      const oldSubj = oldSubjects.find(s => s._id === newSubj._id);
      if (!oldSubj) {
        // new subject added — skip notification
        continue;
      }
      // Detect what changed
      let changed = [];
      const oldSchedule = JSON.stringify(oldSubj.schedule || []);
      const newSchedule = JSON.stringify(newSubj.schedule || []);
      if (oldSchedule !== newSchedule) {
        changed.push('schedule');
      }
      const oldQuizTasks = JSON.stringify(oldSubj.quiz?.tasks || []);
      const newQuizTasks = JSON.stringify(newSubj.quiz?.tasks || []);
      if (oldQuizTasks !== newQuizTasks) {
        changed.push('quiz');
      }
      const oldSheets = JSON.stringify(oldSubj.sheets || []);
      const newSheets = JSON.stringify(newSubj.sheets || []);
      if (oldSheets !== newSheets) {
        changed.push('sheets');
      }
      const oldBooks = JSON.stringify(oldSubj.books || {});
      const newBooks = JSON.stringify(newSubj.books || {});
      if (oldBooks !== newBooks) {
        changed.push('materials');
      }
      // If nothing user-facing changed (e.g. only grades), skip
      if (changed.length === 0) continue;
      const subjectPrefix = `${teacherCode}_${newSubj._id}`;
      const enrolledStudents = [];
      for (const [studentCode, entryIds] of this.enrollments) {
        if (entryIds.some(id => id.startsWith(subjectPrefix))) {
          enrolledStudents.push(studentCode);
        }
      }
      if (enrolledStudents.length === 0) continue;
      // Build message based on what changed
      const parts = [];
      if (changed.includes('schedule')) parts.push('schedule');
      if (changed.includes('quiz')) parts.push('quiz');
      if (changed.includes('sheets')) parts.push('sheets');
      if (changed.includes('materials')) parts.push('materials');
      const message = parts.length > 0
        ? `${newSubj.name} ${parts.join(' and ')} ${parts.length > 1 ? 'have' : 'has'} been updated`
        : `${newSubj.name} schedule has been updated`;
      const payload = {
        subjectId: newSubj._id,
        subjectName: newSubj.name,
        teacherName,
        message,
      };
      for (const studentCode of enrolledStudents) {
        if (this.connectedGuests.has(studentCode)) {
          this._sendTo(studentCode, {
            type: MSG.NOTIFICATION,
            payload,
          });
        }
      }
    }
  }

  _getSubjectPermissions(subjectId) {
    for (const [, subjects] of this.teacherSubjects) {
      for (const subj of subjects) {
        if (subj._id === subjectId) {
          return subj.permissions || {};
        }
      }
    }
    return null;
  }

  _flattenSubjects() {
    const entries = [];
    for (const [teacherCode, subjects] of this.teacherSubjects) {
      const user = this.users.get(teacherCode);
      const teacherName = user ? user.name : teacherCode;
      for (const subj of subjects) {
        for (const sched of subj.schedule) {
          entries.push({
            _id: `${teacherCode}_${subj._id}_${entries.length}`,
            teacherCode,
            teacherName,
            subjectId: subj._id,
            subjectName: subj.name,
            day: sched.day,
            startTime: sched.startTime,
            endTime: sched.endTime,
            place: sched.place,
            permissions: subj.permissions || {},
            books: subj.books || [],
            quiz: subj.quiz || { tasks: [] },
            sheets: subj.sheets || [],
            grade: subj.grade || '',
          });
        }
      }
    }
    return entries;
  }

  _broadcastAllSubjects() {
    const allSubjects = this._flattenSubjects();
    this._broadcast({ type: MSG.ALL_SUBJECTS, payload: { subjects: allSubjects } });
  }

  enrollStudent(studentCode, scheduleEntryId) {
    if (!this.enrollments.has(studentCode)) {
      this.enrollments.set(studentCode, []);
    }
    const list = this.enrollments.get(studentCode);
    if (!list.includes(scheduleEntryId)) {
      list.push(scheduleEntryId);
    }
    if (this.connectedGuests.has(studentCode)) {
      this._sendTo(studentCode, {
        type: MSG.ENROLLMENT_SYNC,
        payload: { enrolledIds: list },
      });
    }
    this._emit('users_updated', { users: this._getUserList() });
    this._broadcast({ type: MSG.USERS_LIST, payload: { users: this._getUserList() } });
    this._broadcastGuestList();
    this._save();
  }

  unenrollStudent(studentCode, scheduleEntryId) {
    if (!this.enrollments.has(studentCode)) return;
    const list = this.enrollments.get(studentCode);
    this.enrollments.set(studentCode, list.filter(id => id !== scheduleEntryId));
    if (this.connectedGuests.has(studentCode)) {
      this._sendTo(studentCode, {
        type: MSG.ENROLLMENT_SYNC,
        payload: { enrolledIds: this.enrollments.get(studentCode) },
      });
    }
    this._emit('users_updated', { users: this._getUserList() });
    this._broadcast({ type: MSG.USERS_LIST, payload: { users: this._getUserList() } });
    this._broadcastGuestList();
    this._save();
  }

  loadFromStore(code) {
    const data = EstablishmentStore.load(code);
    if (!data) return false;

    this.establishmentCode = data.establishmentCode;
    this.establishmentName = data.establishmentName;
    this.createdAt = data.createdAt;
    this.logs = (data.logs || []).map(l => ({ ...l }));
    this.messages = (data.messages || []).map(m => ({ ...m, _id: m._id || this._nextId() }));
    this._msgVersion++;

    this.teacherSubjects = new Map();
    if (data.teacherSubjects) {
      for (const [code, subjects] of Object.entries(data.teacherSubjects)) {
        this.teacherSubjects.set(code, subjects);
      }
    }

    this.enrollments = new Map();
    if (data.enrollments) {
      for (const [code, ids] of Object.entries(data.enrollments)) {
        this.enrollments.set(code, ids);
      }
    }

    this.readStates = new Map();
    if (data.readStates) {
      for (const [code, states] of Object.entries(data.readStates)) {
        this.readStates.set(code, states);
      }
    }

    this.quizSubmissions = new Map();
    if (data.quizSubmissions) {
      for (const [key, sub] of Object.entries(data.quizSubmissions)) {
        this.quizSubmissions.set(key, sub);
      }
    }

    this.sheetSubmissions = new Map();
    if (data.sheetSubmissions) {
      for (const [key, sub] of Object.entries(data.sheetSubmissions)) {
        this.sheetSubmissions.set(key, sub);
      }
    }

    this.users.clear();
    for (const u of (data.users || [])) {
      this.users.set(u.userCode, { ...u, status: 'offline' });
    }

    this._emit('users_updated', { users: this._getUserList() });
    // Clean up stale submissions (tasks/sheets that were deleted before save)
    this._cleanupStaleSubmissions();
    return true;
  }

  _cleanupStaleSubmissions() {
    // Build set of all valid task IDs and sheet IDs across all subjects
    const validTaskIds = new Set();
    const validSheetIds = new Set();
    const subjectPrefixes = new Set();
    for (const [, subjects] of this.teacherSubjects) {
      for (const subj of subjects) {
        subjectPrefixes.add(`${subj._id}_`);
        for (const t of (subj.quiz?.tasks || [])) validTaskIds.add(t.id);
        for (const sh of (subj.sheets || [])) validSheetIds.add(sh.id);
      }
    }

    // Remove quiz submissions for tasks that no longer exist
    for (const [key, sub] of this.quizSubmissions) {
      let matchesSubject = false;
      for (const prefix of subjectPrefixes) {
        if (key.startsWith(prefix)) { matchesSubject = true; break; }
      }
      if (matchesSubject && !validTaskIds.has(sub.taskId)) {
        this.quizSubmissions.delete(key);
      } else if (!matchesSubject) {
        // Submission belongs to a deleted subject entirely
        this.quizSubmissions.delete(key);
      }
    }

    // Remove sheet submissions for sheets that no longer exist
    for (const [key, sub] of this.sheetSubmissions) {
      let matchesSubject = false;
      for (const prefix of subjectPrefixes) {
        if (key.startsWith(prefix)) { matchesSubject = true; break; }
      }
      if (matchesSubject && !validSheetIds.has(sub.sheetId)) {
        this.sheetSubmissions.delete(key);
      } else if (!matchesSubject) {
        this.sheetSubmissions.delete(key);
      }
    }
  }

  _cleanupStudentSubmissions(studentCode) {
    const enrolledIds = this.enrollments.get(studentCode) || [];
    if (enrolledIds.length === 0) return;

    // Build valid task/sheet ID sets for subjects this student is enrolled in
    const validTasks = {};
    const validSheets = {};
    for (const [tCode, subjects] of this.teacherSubjects) {
      for (const subj of subjects) {
        const prefix = `${tCode}_${subj._id}_`;
        if (enrolledIds.some(eid => eid.startsWith(prefix))) {
          validTasks[subj._id] = new Set((subj.quiz?.tasks || []).map(t => t.id));
          validSheets[subj._id] = new Set((subj.sheets || []).map(sh => sh.id));
        }
      }
    }

    // Remove stale quiz submissions for this student
    for (const [key, sub] of this.quizSubmissions) {
      if (sub.studentCode === studentCode) {
        const taskIds = validTasks[sub.subjectId];
        if (taskIds && !taskIds.has(sub.taskId)) {
          this.quizSubmissions.delete(key);
        }
      }
    }

    // Remove stale sheet submissions for this student
    for (const [key, sub] of this.sheetSubmissions) {
      if (sub.studentCode === studentCode) {
        const sheetIds = validSheets[sub.subjectId];
        if (sheetIds && !sheetIds.has(sub.sheetId)) {
          this.sheetSubmissions.delete(key);
        }
      }
    }
  }

  getSaveData() {
    const guestSessions = {};
    for (const [code, session] of this.connectedGuests) {
      guestSessions[code] = { ...session };
    }
    const teacherSubjects = {};
    for (const [code, subjects] of this.teacherSubjects) {
      teacherSubjects[code] = subjects;
    }
    const enrollments = {};
    for (const [code, ids] of this.enrollments) {
      enrollments[code] = ids;
    }
    const readStates = {};
    for (const [code, states] of this.readStates) {
      readStates[code] = states;
    }
    return {
      establishmentCode: this.establishmentCode,
      establishmentName: this.establishmentName,
      createdAt: this.createdAt,
      users: Array.from(this.users.values()),
      logs: this.logs,
      messages: this.messages,
      guestSessions,
      teacherSubjects,
      enrollments,
      readStates,
      quizSubmissions: Object.fromEntries(this.quizSubmissions),
      sheetSubmissions: Object.fromEntries(this.sheetSubmissions),
    };
  }

  _save() {
    clearTimeout(this._saveDebounce);
    this._saveDebounce = setTimeout(() => {
      this._saveNow();
    }, 300);
  }

  _saveNow() {
    if (this.establishmentCode) {
      const data = this.getSaveData();
      EstablishmentStore.save(data);
      if (this.relay) {
        this.relay.send({ type: 'SAVE_HOST_DATA', payload: data });
      }
    }
  }

  _handleMessage(data) {
    if (!data || !data.type) return;

    switch (data.type) {
      case 'CONNECTED_GUESTS': {
        const connected = new Set(data.payload.userCodes || []);
        let changed = false;
        // Remove stale online users (relay says they're gone)
        for (const [userCode, user] of this.users) {
          if (user.role === ROLES.HOST) continue;
          if (user.status === 'online' && !connected.has(userCode)) {
            user.status = 'offline';
            this.connectedGuests.delete(userCode);
            changed = true;
          }
        }
        // Re-add users the relay confirms as connected but we missed
        for (const userCode of connected) {
          if (userCode === 'HOST') continue;
          if (!this.connectedGuests.has(userCode)) {
            const user = this.users.get(userCode);
            if (user) {
              user.status = 'online';
              this.connectedGuests.set(userCode, { userCode, connectedAt: Date.now() });
              changed = true;
            }
          }
        }
        if (changed) {
          this._emit('users_updated', { users: this._getUserList() });
          this._broadcastGuestList();
          this._save();
        }
        break;
      }

      case MSG.JOIN_REQUEST: {
        const { userCode, establishmentCode } = data.payload;
        if (establishmentCode !== this.establishmentCode) return;

        const user = this.users.get(userCode);
        if (!user) {
          this._sendTo(userCode, {
            type: MSG.JOIN_REJECTED,
            payload: { reason: 'User code not recognized. Contact the host.' },
          });
          return;
        }

        this.connectedGuests.set(userCode, { userCode, connectedAt: Date.now() });
        user.status = 'online';
        user.joinedAt = Date.now();

        this._sendTo(userCode, {
          type: MSG.JOIN_ACCEPTED,
          payload: {
            establishmentName: this.establishmentName,
            userInfo: user,
            enrolledIds: this.enrollments.get(userCode) || [],
            readStates: this.readStates.get(userCode) || {},
          },
        });

        // Replay all stored messages to the rejoining guest
        for (const msg of this.messages) {
          const _id = msg._id;
          const sid = msg.subjectId || null;
          if (msg.isRemoved) {
            this._sendTo(userCode, {
              type: MSG.HOST_BROADCAST,
              payload: { _id, message: msg.message, timestamp: msg.timestamp, isRemoved: true, subjectId: sid },
            });
            continue;
          }
          if (msg.isHost) {
            if (msg.to && msg.to !== userCode) continue;
            this._sendTo(userCode, {
              type: msg.to ? MSG.HOST_MESSAGE : MSG.HOST_BROADCAST,
              payload: { _id, message: msg.message, from: 'HOST', timestamp: msg.timestamp || Date.now(), subjectId: sid },
            });
          } else if (msg.userCode === userCode) {
            // Replay the guest's own previous messages as self messages
            this._sendTo(userCode, {
              type: MSG.HOST_BROADCAST,
              payload: { _id, message: msg.message, from: msg.from || 'You', timestamp: msg.timestamp || Date.now(), _isSelf: true, subjectId: sid },
            });
          } else {
            // Replay messages from other guests
            this._sendTo(userCode, {
              type: MSG.HOST_BROADCAST,
              payload: { _id, message: msg.message, from: msg.from || 'Unknown', userCode: msg.userCode, timestamp: msg.timestamp || Date.now(), _fromGuest: true, subjectId: sid },
            });
          }
        }

        this._emit('guest_joined', { user });
        this._emit('users_updated', { users: this._getUserList() });
        this._broadcastGuestList();
        // Also send user lists directly to the joining user (broadcast may not reach them yet)
        const onlineUsers = this._getUserList().filter((u) => u.status === 'online');
        this._sendTo(userCode, { type: MSG.GUEST_LIST_UPDATE, payload: { guests: onlineUsers } });
        this._sendTo(userCode, { type: MSG.USERS_LIST, payload: { users: this._getUserList() } });
        this._addLog(`${user.name} joined`, 'join');
        this._save();

        // Send all subjects to every joining guest
        const allSubjects = this._flattenSubjects();
        this._sendTo(userCode, {
          type: MSG.ALL_SUBJECTS,
          payload: { subjects: allSubjects },
        });

        // Replay teacher subjects on reconnect
        if (user.role === 'teacher' || user.role === 'manager') {
          const subjects = this.teacherSubjects.get(userCode) || [];
          this._sendTo(userCode, {
            type: MSG.SUBJECTS_SYNC,
            payload: { subjects },
          });
          // Send existing quiz and sheet submissions for each subject
          for (const subj of subjects) {
            this._sendQuizSubmissionsToTeacher(userCode, subj._id);
            this._sendSheetSubmissionsToTeacher(userCode, subj._id);
          }
        }

        // Replay enrollments for students
        if (user.role === 'student') {
          const enrolledIds = this.enrollments.get(userCode) || [];
          this._sendTo(userCode, {
            type: MSG.ENROLLMENT_SYNC,
            payload: { enrolledIds },
          });
        }

        // When a teacher connects, clean stale submissions for all enrolled students
        if (user.role === 'teacher' || user.role === 'manager') {
          this._cleanupStaleSubmissions();
          // Recalculate grades for enrolled students across all this teacher's subjects
          const subjects = this.teacherSubjects.get(userCode) || [];
          for (const subj of subjects) {
            const prefix = `${userCode}_${subj._id}_`;
            const enrolledStudents = [];
            for (const [sCode, ids] of this.enrollments) {
              if (ids.some(eid => eid.startsWith(prefix))) {
                enrolledStudents.push(sCode);
              }
            }
            for (const sCode of enrolledStudents) {
              this._updatePracticalGrade(sCode, subj._id, userCode);
              this._updateCourseworkGrade(sCode, subj._id);
            }
          }
        } else {
          // For students: clean only their own submissions
          this._cleanupStudentSubmissions(userCode);
          const enrolledIds = this.enrollments.get(userCode) || [];
          for (const [tCode, subjects] of this.teacherSubjects) {
            for (const subj of subjects) {
              const prefix = `${tCode}_${subj._id}_`;
              if (enrolledIds.some(eid => eid.startsWith(prefix))) {
                this._updatePracticalGrade(userCode, subj._id, tCode);
                this._updateCourseworkGrade(userCode, subj._id);
              }
            }
          }
        }

        // Send existing sheet submissions so the student sees already-submitted sheets
        const existingSheets = {};
        for (const [subKey, sub] of this.sheetSubmissions) {
          if (sub.studentCode === userCode) {
            existingSheets[sub.sheetId] = { sheetId: sub.sheetId, fileUrl: sub.fileUrl, fileName: sub.fileName, grade: sub.grade, maxGrade: sub.maxGrade, submittedAt: sub.submittedAt, gradedAt: sub.gradedAt };
          }
        }
        this._sendTo(userCode, {
          type: MSG.SHEET_SUBMIT_RESULT,
          payload: { existingSubmissions: existingSheets },
        });

        // Send existing quiz submissions so the student sees already-submitted tasks
        const existingSubmissions = {};
        const subjectPractical = {};
        for (const [subKey, sub] of this.quizSubmissions) {
          if (sub.studentCode === userCode) {
            existingSubmissions[sub.taskId] = { taskId: sub.taskId, score: sub.score, total: sub.total, answers: sub.answers, submittedAt: sub.submittedAt };
            subjectPractical[sub.subjectId] = (subjectPractical[sub.subjectId] || 0) + sub.score;
          }
        }
        this._sendTo(userCode, {
          type: MSG.QUIZ_SUBMIT_RESULT,
          payload: { existingSubmissions },
        });
        // Send existing practical grades (capped at 15) to the student
        const practicalMax = 15;
        for (const [subjectId, earned] of Object.entries(subjectPractical)) {
          this._sendTo(userCode, {
            type: MSG.PRACTICAL_GRADE_UPDATE,
            payload: { subjectId, practicalGrade: Math.min(practicalMax, earned), practicalMax },
          });
        }
        // Send full grades for each enrolled subject
        const studentEnrolledIds = this.enrollments.get(userCode) || [];
        for (const [tCode, subjects] of this.teacherSubjects) {
          for (const subj of subjects) {
            const prefix = `${tCode}_${subj._id}_`;
            if (studentEnrolledIds.some(eid => eid.startsWith(prefix))) {
              this._sendFullGradesToStudent(userCode, subj._id);
            }
          }
        }
        break;
      }

      case MSG.GUEST_MESSAGE: {
        const { userCode, message, subjectId } = data.payload;
        const user = this.users.get(userCode);
        if (!user || !this.connectedGuests.has(userCode)) return;

        // Check mute
        if (user.mutedUntil && user.mutedUntil > Date.now()) {
          this._sendTo(userCode, {
            type: MSG.HOST_BROADCAST,
            payload: { message: 'You are muted and cannot send messages.', from: 'HOST', timestamp: Date.now(), _isSelf: true },
          });
          return;
        }

        const msgSubjectId = subjectId || null;

        // Subject chat permission checks
        if (msgSubjectId) {
          const perms = this._getSubjectPermissions(msgSubjectId);
          if (perms) {
            // Check if sender is the subject teacher
            let isTeacher = false;
            for (const [tCode, subjs] of this.teacherSubjects) {
              if (subjs.some(s => s._id === msgSubjectId)) {
                if (tCode === userCode) isTeacher = true;
                break;
              }
            }

            if (perms.allowChat === false && !isTeacher) {
              this._sendTo(userCode, {
                type: MSG.HOST_BROADCAST,
                payload: { _id: `sys_${this._nextId()}`, message: 'Chat is disabled for this subject.', from: 'HOST', timestamp: Date.now(), _isSelf: true, _isSystem: true, subjectId: msgSubjectId },
              });
              return;
            }
            if (perms.teacherOnlyChat && !isTeacher) {
              this._sendTo(userCode, {
                type: MSG.HOST_BROADCAST,
                payload: { _id: `sys_${this._nextId()}`, message: 'Only the subject teacher can send messages here.', from: 'HOST', timestamp: Date.now(), _isSelf: true, _isSystem: true, subjectId: msgSubjectId },
              });
              return;
            }
            if ((perms.messageCooldown || 0) > 0) {
              const key = `${userCode}:${msgSubjectId}`;
              const last = this._lastMsgTimes.get(key) || 0;
              const elapsed = Date.now() - last;
              if (elapsed < perms.messageCooldown * 1000) {
                const wait = Math.ceil((perms.messageCooldown * 1000 - elapsed) / 1000);
                this._sendTo(userCode, {
                  type: MSG.HOST_BROADCAST,
                  payload: { _id: `sys_${this._nextId()}`, message: `Please wait ${wait}s before sending another message.`, from: 'HOST', timestamp: Date.now(), _isSelf: true, _isSystem: true, subjectId: msgSubjectId },
                });
                return;
              }
            }
          }
        }

        const _id = this._nextId();
        this.messages.push({ _id, message, from: user.name, userCode, timestamp: Date.now(), isHost: false, subjectId: msgSubjectId });
        this._msgVersion++;
        this._emit('guest_message', { userCode, user, message, timestamp: Date.now() });
        this._emit('messages_updated', {});
        this._addLog(`${user.name}: ${message}`, 'message');

        // Record message time for cooldown
        if (msgSubjectId && (this._getSubjectPermissions(msgSubjectId)?.messageCooldown || 0) > 0) {
          this._lastMsgTimes.set(`${userCode}:${msgSubjectId}`, Date.now());
        }

        this._save();

        // Broadcast to ALL connected guests including sender (with _isSelf for sender)
        for (const [code] of this.connectedGuests) {
          this._sendTo(code, {
            type: MSG.HOST_BROADCAST,
            payload: { _id, message, from: user.name, userCode, timestamp: Date.now(), _fromGuest: true, _isSelf: code === userCode, subjectId: msgSubjectId },
          });
        }
        break;
      }

      case MSG.GUEST_LEAVE: {
        const { userCode } = data.payload;
        const user = this.users.get(userCode);
        if (user) {
          user.status = 'offline';
          this.connectedGuests.delete(userCode);
          this._emit('guest_left', { user });
          this._emit('users_updated', { users: this._getUserList() });
          this._broadcastGuestList();
          this._addLog(`${user.name} left`, 'leave');
          this._save();
        }
        break;
      }

      case MSG.UPDATE_SUBJECTS: {
        const { teacherCode, subjects } = data.payload;
        this.setTeacherSubjects(teacherCode, subjects);
        break;
      }

      case MSG.ENROLL_SUBJECT: {
        const { studentCode, scheduleEntryId } = data.payload;
        this.enrollStudent(studentCode, scheduleEntryId);
        break;
      }

      case MSG.UNENROLL_SUBJECT: {
        const { studentCode: sc, scheduleEntryId: seId } = data.payload;
        this.unenrollStudent(sc, seId);
        break;
      }

      case MSG.MARK_READ: {
        const { userCode: ru, chatKey, lastReadTimestamp } = data.payload;
        this.markRead(ru, chatKey, lastReadTimestamp);
        break;
      }

      case MSG.PING: {
        this._sendTo(data.payload.userCode, { type: MSG.PONG, payload: {} });
        break;
      }

      case MSG.QUIZ_SUBMIT: {
        const { studentCode, subjectId, taskId, answers, score: clientScore, total: clientTotal, submittedAt } = data.payload;

        const key = `${subjectId}_${studentCode}_${taskId}`;

        // Reject duplicate submission — student has already taken this task
        if (this.quizSubmissions.has(key)) {
          const existing = this.quizSubmissions.get(key);
          this._sendTo(studentCode, {
            type: MSG.HOST_BROADCAST,
            payload: {
              _id: `sys_${this._nextId()}`,
              message: 'You have already submitted this task. You cannot take it again.',
              from: 'HOST',
              timestamp: Date.now(),
              _isSelf: true,
              _isSystem: true,
              subjectId,
              _existingSub: { taskId, score: existing.score, total: existing.total, answers: existing.answers, submittedAt: existing.submittedAt },
            },
          });
          return;
        }

        // Find the task questions to calculate actual score based on per-question points
        let actualScore = 0;
        let actualTotal = 0;
        let teacherCode = null;

        for (const [tCode, subjects] of this.teacherSubjects) {
          for (const subj of subjects) {
            if (subj._id === subjectId) {
              teacherCode = tCode;
              const task = (subj.quiz?.tasks || []).find(t => t.id === taskId);
              if (task) {
                for (const q of (task.questions || [])) {
                  const points = q.points || 1;
                  actualTotal += points;
                  const correctOpt = q.options.find(o => o.correct);
                  if (correctOpt && answers[q.id] === correctOpt.id) {
                    actualScore += points;
                  }
                }
              }
              break;
            }
          }
          if (teacherCode) break;
        }

        // Fall back to client values if task couldn't be found server-side
        if (!teacherCode) {
          actualScore = clientScore;
          actualTotal = clientTotal;
        }

        this.quizSubmissions.set(key, { studentCode, subjectId, taskId, answers, score: actualScore, total: actualTotal, submittedAt: submittedAt || Date.now() });

        // Notify the student of their submission result
        this._sendTo(studentCode, {
          type: MSG.QUIZ_SUBMIT_RESULT,
          payload: {
            existingSubmissions: {
              [taskId]: { taskId, score: actualScore, total: actualTotal, answers, submittedAt: submittedAt || Date.now() },
            },
          },
        });

        // Recalculate practical grade for this student + subject
        if (teacherCode) {
          this._updatePracticalGrade(studentCode, subjectId, teacherCode);
          // Send updated quiz submissions to the subject teacher
          this._sendQuizSubmissionsToTeacher(teacherCode, subjectId);
        }

        this._emit('quiz_submissions_updated', { subjectId, submissions: this.getQuizSubmissions(subjectId) });
        this._addLog(`Quiz submitted: ${studentCode} scored ${actualScore}/${actualTotal} (subject: ${subjectId})`, 'quiz');
        this._save();
        break;
      }

      case MSG.SHEET_SUBMIT: {
        const { studentCode, subjectId, sheetId, fileUrl, fileName, submittedAt } = data.payload;
        const sheetKey = `${subjectId}_${studentCode}_${sheetId}`;

        // Reject duplicate submission
        if (this.sheetSubmissions.has(sheetKey)) {
          const existing = this.sheetSubmissions.get(sheetKey);
          this._sendTo(studentCode, {
            type: MSG.HOST_BROADCAST,
            payload: {
              _id: `sys_${this._nextId()}`,
              message: 'You have already submitted this sheet. You cannot submit again.',
              from: 'HOST', timestamp: Date.now(),
              _isSelf: true, _isSystem: true,
              subjectId,
            },
          });
          return;
        }

        this.sheetSubmissions.set(sheetKey, { studentCode, subjectId, sheetId, fileUrl, fileName, grade: null, maxGrade: null, submittedAt: submittedAt || Date.now(), gradedAt: null });

        // Find the subject's teacher
        let sheetTeacherCode = null;
        for (const [tCode, subjects] of this.teacherSubjects) {
          if (subjects.some(s => s._id === subjectId)) {
            sheetTeacherCode = tCode;
            break;
          }
        }
        if (sheetTeacherCode) {
          this._sendSheetSubmissionsToTeacher(sheetTeacherCode, subjectId);
        }

        this._emit('sheet_submissions_updated', { subjectId, submissions: this.getSheetSubmissions(subjectId) });
        this._addLog(`Sheet submitted: ${studentCode} (subject: ${subjectId}, sheet: ${sheetId})`, 'sheet');
        this._save();

        // Acknowledge to student
        this._sendTo(studentCode, {
          type: MSG.SHEET_SUBMIT_RESULT,
          payload: {
            sheetId, fileUrl, fileName,
            grade: null, maxGrade: null,
            submittedAt: submittedAt || Date.now(),
          },
        });
        break;
      }

      case MSG.SHEET_GRADE: {
        const { teacherCode, subjectId, sheetId, studentCode, grade, maxGrade } = data.payload;
        const gKey = `${subjectId}_${studentCode}_${sheetId}`;
        const existingSub = this.sheetSubmissions.get(gKey);
        if (!existingSub) {
          this._sendTo(teacherCode, {
            type: MSG.HOST_BROADCAST,
            payload: {
              _id: `sys_${this._nextId()}`,
              message: 'Sheet submission not found for grading.',
              from: 'HOST', timestamp: Date.now(),
              _isSelf: true, _isSystem: true,
              subjectId,
            },
          });
          return;
        }

        existingSub.grade = grade;
        existingSub.maxGrade = maxGrade;
        existingSub.gradedAt = Date.now();
        this.sheetSubmissions.set(gKey, existingSub);

        // Update coursework grade for this student + subject
        this._updateCourseworkGrade(studentCode, subjectId);

        this._sendSheetSubmissionsToTeacher(teacherCode, subjectId);

        this._emit('sheet_submissions_updated', { subjectId, submissions: this.getSheetSubmissions(subjectId) });
        this._addLog(`Sheet graded: ${studentCode} got ${grade}/${maxGrade} (subject: ${subjectId}, sheet: ${sheetId})`, 'sheet');
        this._save();

        // Notify student of their grade
        this._sendTo(studentCode, {
          type: MSG.SHEET_GRADE_RESULT,
          payload: { sheetId, grade, maxGrade, gradedAt: existingSub.gradedAt },
        });
        break;
      }
    }
  }

  getSheetSubmissions(subjectId) {
    const result = [];
    for (const [key, sub] of this.sheetSubmissions) {
      if (key.startsWith(`${subjectId}_`)) {
        result.push(sub);
      }
    }
    return result;
  }

  getQuizSubmissions(subjectId) {
    const result = [];
    for (const [key, sub] of this.quizSubmissions) {
      if (key.startsWith(`${subjectId}_`)) {
        result.push(sub);
      }
    }
    return result;
  }

  _updatePracticalGrade(studentCode, subjectId, teacherCode) {
    const subjects = this.teacherSubjects.get(teacherCode);
    if (!subjects) return;

    const subj = subjects.find(s => s._id === subjectId);
    if (!subj) return;

    // Sum quiz points only for tasks that still exist in the subject's quiz
    const validTaskIds = new Set((subj.quiz?.tasks || []).map(t => t.id));
    const subs = this.getQuizSubmissions(subjectId).filter(s => s.studentCode === studentCode && validTaskIds.has(s.taskId));
    let totalEarned = 0;
    for (const sub of subs) {
      totalEarned += sub.score;
    }

    // Cap at practical max (15)
    const practicalMax = 15;
    totalEarned = Math.min(practicalMax, totalEarned);

    // Update the grade in the subject data
    if (!subj.grades) subj.grades = {};
    if (!subj.grades[studentCode]) subj.grades[studentCode] = {};
    subj.grades[studentCode].practical = totalEarned;

    // Sync updated subjects back to the teacher so they see the change
    if (this.connectedGuests.has(teacherCode)) {
      this._sendTo(teacherCode, {
        type: MSG.SUBJECTS_SYNC,
        payload: { subjects },
      });
    }

    // Notify the student of their updated practical grade
    if (this.connectedGuests.has(studentCode)) {
      this._sendTo(studentCode, {
        type: MSG.PRACTICAL_GRADE_UPDATE,
        payload: { subjectId, practicalGrade: totalEarned, practicalMax },
      });
    }

    // Send full grades to student
    this._sendFullGradesToStudent(studentCode, subjectId);

    this._addLog(`Practical grade updated: ${studentCode} = ${totalEarned}/${practicalMax} (${subj.name})`, 'grade');
  }

  _updateCourseworkGrade(studentCode, subjectId) {
    // Find which teacher owns this subject
    let teacherCode = null;
    for (const [tCode, subjects] of this.teacherSubjects) {
      if (subjects.some(s => s._id === subjectId)) {
        teacherCode = tCode;
        break;
      }
    }
    if (!teacherCode) return;

    const subjects = this.teacherSubjects.get(teacherCode);
    const subj = subjects?.find(s => s._id === subjectId);
    if (!subj) return;

    // Sum sheet grades only for sheets that still exist in the subject
    const validSheetIds = new Set((subj.sheets || []).map(sh => sh.id));
    const subs = this.getSheetSubmissions(subjectId).filter(s => s.studentCode === studentCode && s.grade != null && validSheetIds.has(s.sheetId));
    let totalEarned = 0;
    for (const sub of subs) {
      totalEarned += sub.grade;
    }

    // Cap at coursework max (25)
    const courseworkMax = 25;
    totalEarned = Math.min(courseworkMax, totalEarned);

    // Update the grade in the subject data
    if (!subj.grades) subj.grades = {};
    if (!subj.grades[studentCode]) subj.grades[studentCode] = {};
    subj.grades[studentCode].coursework = totalEarned;

    // Sync updated subjects back to the teacher so they see the change
    if (this.connectedGuests.has(teacherCode)) {
      this._sendTo(teacherCode, {
        type: MSG.SUBJECTS_SYNC,
        payload: { subjects },
      });
    }

    // Notify the student of their updated coursework grade
    if (this.connectedGuests.has(studentCode)) {
      this._sendTo(studentCode, {
        type: MSG.COURSEWORK_GRADE_UPDATE,
        payload: { subjectId, courseworkGrade: totalEarned, courseworkMax },
      });
    }

    // Send full grades to student
    this._sendFullGradesToStudent(studentCode, subjectId);

    this._addLog(`Coursework grade updated: ${studentCode} = ${totalEarned}/${courseworkMax} (${subj.name})`, 'grade');
  }

  _sendFullGradesToStudent(studentCode, subjectId) {
    const grades = {};
    for (const [tCode, subjects] of this.teacherSubjects) {
      const subj = subjects.find(s => s._id === subjectId);
      if (subj && subj.grades && subj.grades[studentCode]) {
        Object.assign(grades, subj.grades[studentCode]);
        break;
      }
    }
    if (this.connectedGuests.has(studentCode)) {
      this._sendTo(studentCode, {
        type: MSG.GRADES_SYNC,
        payload: { subjectId, grades },
      });
    }
  }

  _broadcast(msg) {
    if (this.relay) this.relay.send(msg);
  }

  _sendTo(userCode, msg) {
    if (this.relay) this.relay.send({ ...msg, _to: userCode });
  }

  _broadcastGuestList() {
    const onlineUsers = this._getUserList().filter((u) => u.status === 'online');
    this._broadcast({
      type: MSG.GUEST_LIST_UPDATE,
      payload: { guests: onlineUsers },
    });
    const allUsers = this._getUserList();
    this._broadcast({
      type: MSG.USERS_LIST,
      payload: { users: allUsers },
    });
  }

  _sendQuizSubmissionsToTeacher(teacherCode, subjectId) {
    const subs = this.getQuizSubmissions(subjectId);
    this._sendTo(teacherCode, {
      type: MSG.QUIZ_SUBMISSIONS_SYNC,
      payload: { subjectId, submissions: subs },
    });
  }

  _sendSheetSubmissionsToTeacher(teacherCode, subjectId) {
    const subs = this.getSheetSubmissions(subjectId);
    this._sendTo(teacherCode, {
      type: MSG.SHEET_SUBMISSIONS_SYNC,
      payload: { subjectId, submissions: subs },
    });
  }

  _getUserList() {
    return Array.from(this.users.values()).map(u => ({
      ...u,
      enrolledIds: this.enrollments.get(u.userCode) || [],
    }));
  }

  _addLog(message, type = 'info') {
    const entry = { message, type, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), id: Date.now() + Math.random() };
    this.logs.push(entry);
    this._emit('log', entry);
  }

  start(name, existingCode) {
    if (!existingCode) {
      this.reset();
      this.establishmentName = name;
      this.establishmentCode = generateEstablishmentCode();
      this.createdAt = new Date().toISOString();
      this.users.set('HOST', { userCode: 'HOST', name: 'Host', contact: '', grade: '', role: ROLES.HOST, status: 'online', joinedAt: Date.now() });
    }

    this.relay = new RelayClient();
    this.relay.connect('host', this.establishmentCode);

    // Detect local LAN IP for guests to connect to
    if (window.electronAPI?.getLocalIP) {
      window.electronAPI.getLocalIP().then(ip => { this.localIP = ip; });
    }

    this._syncInterval = setInterval(() => {
      if (this.relay) {
        this.relay.send({ type: 'GET_CONNECTED_GUESTS' });
      }
    }, 15000);

    this._hostPingInterval = setInterval(() => {
      if (this.relay && this.connectedGuests.size > 0) {
        for (const [userCode] of this.connectedGuests) {
          this._sendTo(userCode, { type: MSG.PING, payload: {} });
        }
      }
    }, 15000);

    const onRegistered = (data) => {
      if (data.type === 'REGISTERED' && data.role === 'host') {
        this.isRunning = true;
        this._emit('server_started', { establishmentCode: this.establishmentCode });
      }
    };
    this.relay.on('message', onRegistered);

    this.relay.on('message', (data) => {
      if (data.type === 'HOST_DATA_LOAD' && data.payload) {
        this._applyServerData(data.payload);
      } else if (data.type && data.type !== 'REGISTERED') {
        this._handleMessage(data);
      }
    });

    return this.establishmentCode;
  }

  _applyServerData(data) {
    if (data.teacherSubjects) {
      this.teacherSubjects = new Map();
      for (const [code, subjects] of Object.entries(data.teacherSubjects)) {
        this.teacherSubjects.set(code, subjects);
      }
    }
    if (data.enrollments) {
      this.enrollments = new Map();
      for (const [code, ids] of Object.entries(data.enrollments)) {
        this.enrollments.set(code, ids);
      }
    }
    if (data.readStates) {
      this.readStates = new Map();
      for (const [code, states] of Object.entries(data.readStates)) {
        this.readStates.set(code, states);
      }
    }
    if (data.quizSubmissions) {
      this.quizSubmissions = new Map();
      for (const [key, sub] of Object.entries(data.quizSubmissions)) {
        this.quizSubmissions.set(key, sub);
      }
    }
    if (data.sheetSubmissions) {
      this.sheetSubmissions = new Map();
      for (const [key, sub] of Object.entries(data.sheetSubmissions)) {
        this.sheetSubmissions.set(key, sub);
      }
    }
    if (data.users) {
      this.users = new Map();
      for (const u of data.users) {
        this.users.set(u.userCode, { ...u });
      }
      this._emit('users_updated', { users: this._getUserList() });
    }
    if (data.logs) this.logs = data.logs.map(l => ({ ...l }));
    if (data.messages) {
      this.messages = data.messages.map(m => ({ ...m, _id: m._id || this._nextId() }));
      this._msgVersion++;
    }
    if (data.establishmentName) this.establishmentName = data.establishmentName;
    if (data.createdAt) this.createdAt = data.createdAt;
  }

  stop() {
    this.isRunning = false;
    this._broadcastGuestList();
    if (this._hostPingInterval) {
      clearInterval(this._hostPingInterval);
      this._hostPingInterval = null;
    }
    if (this.relay) {
      this.relay.disconnect();
      this.relay = null;
    }
    this._saveNow();
  }

  addUser(userInfo, role = 'student') {
    this.users.set(userInfo.userCode, { ...userInfo, status: 'offline', role, joinedAt: null, mutedUntil: null });
    this._emit('users_updated', { users: this._getUserList() });
    this._addLog(`User created: ${userInfo.name} (${userInfo.userCode})`, 'user');
    this._save();
  }

  promoteGrade(userCode) {
    const user = this.users.get(userCode);
    if (!user || user.role !== 'student') return;
    const gradeNum = parseInt(user.grade.replace('Grade ', ''), 10);
    if (isNaN(gradeNum) || gradeNum >= 5) return;
    user.grade = `Grade ${gradeNum + 1}`;
    this._emit('users_updated', { users: this._getUserList() });
    this._save();
  }

  kickGuest(userCode) {
    const user = this.users.get(userCode);
    if (!user || user.role === ROLES.HOST) return;
    this._broadcast({ type: MSG.KICK_GUEST, payload: { userCode } });
    this.connectedGuests.delete(userCode);
    user.status = 'offline';
    this._emit('guest_left', { user });
    this._emit('users_updated', { users: this._getUserList() });
    this._broadcastGuestList();
    this._addLog(`${user.name} kicked`, 'moderation');
    this._save();
  }

  removeUser(userCode) {
    const user = this.users.get(userCode);
    if (!user || user.role === ROLES.HOST) return;
    if (this.connectedGuests.has(userCode)) {
      this.kickGuest(userCode);
    }
    this.users.delete(userCode);
    this._emit('users_updated', { users: this._getUserList() });
    this._addLog(`User removed: ${user.name}`, 'user');
    this._save();
  }

  _emit(event, detail) {
    this.dispatchEvent(new CustomEvent(event, { detail }));
  }
}

export const hostServer = new HostServer();