import { MSG } from '../shared/utils';
import RelayClient from '../shared/RelayClient';

class GuestClient extends EventTarget {
  constructor() {
    super();
    this.userCode = null;
    this.establishmentCode = null;
    this.userInfo = null;
    this.establishmentName = null;
    this.isConnected = false;
    this.messages = [];
    this.mutedUntil = null;
    this.role = 'student';
    this.subjects = [];
    this.allSubjects = [];
    this.enrolledIds = [];
    this.readStates = {};
    this.existingSubmissions = {};
    this.existingSheetSubmissions = {};
    this.quizSubmissionsBySubject = {};
    this.sheetSubmissionsBySubject = {};
    this.practicalGrades = {};
    this.courseworkGrades = {};
    this.subjectGrades = {};
    this.usersList = [];
    this._pingInterval = null;
    this.relay = null;
  }

  connect(establishmentCode, userCode, relayUrl) {
    this.establishmentCode = establishmentCode.toUpperCase().trim();
    this.userCode = userCode.toUpperCase().trim();

    // Clear previous session data; host will replay stored messages on join
    this.messages = [];
    this.userInfo = null;
    this.establishmentName = null;

    this.relay = new RelayClient();
    this.relay.on('REGISTERED', () => {
      this.relay.send({
        type: MSG.JOIN_REQUEST,
        payload: {
          establishmentCode: this.establishmentCode,
          userCode: this.userCode,
        },
      });

      this._connectTimeout = setTimeout(() => {
        if (!this.isConnected) {
          this._emit('connect_error', { reason: 'No host found. Make sure the establishment code is correct and the host is running.' });
          this.disconnect();
        }
      }, 5000);
    });
    this.relay.on('message', (data) => this._handleMessage(data));
    this.relay.connect('guest', this.establishmentCode, relayUrl);
  }

  disconnect() {
    if (this.isConnected) {
      this._send({
        type: MSG.GUEST_LEAVE,
        payload: { userCode: this.userCode },
      });
    }
    this._cleanup();
    this._emit('disconnected', {});
  }

  sendMessage(message, subjectId) {
    if (!this.isConnected) return;
    this._send({
      type: MSG.GUEST_MESSAGE,
      payload: { userCode: this.userCode, message, subjectId: subjectId || null },
    });
  }

  sendSubjects(subjects) {
    if (!this.isConnected) return;
    this._send({
      type: MSG.UPDATE_SUBJECTS,
      payload: { teacherCode: this.userCode, subjects },
    });
    this.subjects = subjects;
  }

  enrollSubject(scheduleEntryId) {
    if (!this.isConnected) return;
    this._send({
      type: MSG.ENROLL_SUBJECT,
      payload: { studentCode: this.userCode, scheduleEntryId },
    });
  }

  unenrollSubject(scheduleEntryId) {
    if (!this.isConnected) return;
    this._send({
      type: MSG.UNENROLL_SUBJECT,
      payload: { studentCode: this.userCode, scheduleEntryId },
    });
  }

  sendQuizSubmission(subjectId, taskId, answers, score, total) {
    if (!this.isConnected) return;
    this._send({
      type: MSG.QUIZ_SUBMIT,
      payload: { studentCode: this.userCode, subjectId, taskId, answers, score, total, submittedAt: Date.now() },
    });
  }

  sendSheetSubmission(subjectId, sheetId, fileUrl, fileName) {
    if (!this.isConnected) return;
    this._send({
      type: MSG.SHEET_SUBMIT,
      payload: { studentCode: this.userCode, subjectId, sheetId, fileUrl, fileName, submittedAt: Date.now() },
    });
  }

  sendSheetGrade(subjectId, sheetId, studentCode, grade, maxGrade) {
    if (!this.isConnected) return;
    this._send({
      type: MSG.SHEET_GRADE,
      payload: { teacherCode: this.userCode, subjectId, sheetId, studentCode, grade, maxGrade },
    });
  }

  markRead(chatKey, lastReadTimestamp) {
    if (!this.isConnected) return;
    this._send({
      type: MSG.MARK_READ,
      payload: { userCode: this.userCode, chatKey, lastReadTimestamp },
    });
    this.readStates = { ...this.readStates, [chatKey]: lastReadTimestamp };
  }

  _handleMessage(data) {
    if (!data || data._from !== 'host') return;
    if (data._to && data._to !== this.userCode) return;

    switch (data.type) {
      case MSG.JOIN_ACCEPTED: {
        clearTimeout(this._connectTimeout);
        this.isConnected = true;
        this.userInfo = data.payload.userInfo;
        this.role = (data.payload.userInfo && data.payload.userInfo.role) || 'student';
        this.establishmentName = data.payload.establishmentName;
        this.enrolledIds = data.payload.enrolledIds || [];
        this.readStates = data.payload.readStates || {};
        this._emit('connected', {
          userInfo: this.userInfo,
          establishmentName: this.establishmentName,
          enrolledIds: this.enrolledIds,
        });
        this._emit('read_states_updated', { readStates: this.readStates });
        this._startPing();
        break;
      }

      case MSG.JOIN_REJECTED: {
        clearTimeout(this._connectTimeout);
        this._emit('connect_error', { reason: data.payload.reason });
        this._cleanup();
        break;
      }

      case MSG.HOST_BROADCAST: {
        const msg = { ...data.payload, isHost: true, timestamp: data.payload.timestamp || Date.now() };
        if (data.payload.isRemoved) {
          msg.isHost = false;
        }
        if (data.payload._isSystem) {
          msg.isSystem = true;
        }
        if (data.payload._isSelf) {
          msg.isSelf = true;
          msg.isHost = false;
        }
        if (data.payload._fromGuest) {
          msg.isHost = false;
          msg.isSelf = data.payload.userCode === this.userCode;
        }
        this.messages.push(msg);
        this._emit('message', msg);
        break;
      }

      case MSG.HOST_MESSAGE: {
        const msg = { ...data.payload, isHost: true, isDirect: true, timestamp: data.payload.timestamp || Date.now() };
        this.messages.push(msg);
        this._emit('message', msg);
        break;
      }

      case MSG.GUEST_LIST_UPDATE: {
        this._emit('guest_list_update', data.payload);
        break;
      }

      case MSG.KICK_GUEST:
      case MSG.HOST_SHUTDOWN: {
        this._emit('kicked', { reason: data.payload ? data.payload.reason : 'Host has shut down the establishment.' });
        this._cleanup();
        break;
      }

      case MSG.REMOVE_MESSAGE: {
        const removeId = data.payload._id;
        this.messages = this.messages.filter(m => m._id !== removeId);
        this._emit('message_removed', { _id: removeId });
        break;
      }

      case MSG.MUTE_USER: {
        this.mutedUntil = data.payload.mutedUntil;
        this._emit('muted', { durationMinutes: data.payload.durationMinutes, mutedUntil: data.payload.mutedUntil });
        break;
      }

      case MSG.UNMUTE_USER: {
        this.mutedUntil = null;
        this._emit('unmuted', {});
        break;
      }

      case MSG.SET_ROLE: {
        this.role = data.payload.role;
        this._emit('role_changed', { role: data.payload.role });
        break;
      }

      case MSG.SUBJECTS_SYNC: {
        this.subjects = data.payload.subjects || [];
        this._emit('subjects_synced', { subjects: this.subjects });
        break;
      }

      case MSG.ALL_SUBJECTS: {
        this.allSubjects = data.payload.subjects || [];
        this._emit('all_subjects_updated', { subjects: this.allSubjects });
        break;
      }

      case MSG.ENROLLMENT_SYNC: {
        this.enrolledIds = data.payload.enrolledIds || [];
        this._emit('enrollment_updated', { enrolledIds: this.enrolledIds });
        break;
      }

      case MSG.NOTIFICATION: {
        this._emit('notification', data.payload);
        break;
      }

      case MSG.USERS_LIST: {
        this.usersList = data.payload.users || [];
        this._emit('users_list_updated', data.payload);
        break;
      }

      case MSG.PING: {
        this._send({ type: MSG.PONG, payload: { userCode: this.userCode } });
        break;
      }

      case MSG.PONG: {
        this._emit('ping_ok', {});
        break;
      }

      case MSG.QUIZ_SUBMIT_RESULT: {
        if (data.payload.existingSubmissions) {
          this.existingSubmissions = { ...this.existingSubmissions, ...data.payload.existingSubmissions };
        }
        this._emit('existing_submissions_updated', { existingSubmissions: this.existingSubmissions });
        break;
      }

      case MSG.SHEET_SUBMIT_RESULT: {
        if (data.payload.existingSubmissions) {
          this.existingSheetSubmissions = { ...this.existingSheetSubmissions, ...data.payload.existingSubmissions };
        } else if (data.payload.sheetId) {
          // Single submission acknowledgement
          this.existingSheetSubmissions = {
            ...this.existingSheetSubmissions,
            [data.payload.sheetId]: { sheetId: data.payload.sheetId, fileUrl: data.payload.fileUrl, fileName: data.payload.fileName, grade: data.payload.grade, maxGrade: data.payload.maxGrade, submittedAt: data.payload.submittedAt },
          };
        }
        this._emit('sheet_submissions_updated', { existingSubmissions: this.existingSheetSubmissions });
        break;
      }

      case MSG.SHEET_GRADE_RESULT: {
        const { sheetId, grade, maxGrade, gradedAt } = data.payload;
        if (this.existingSheetSubmissions[sheetId]) {
          this.existingSheetSubmissions = {
            ...this.existingSheetSubmissions,
            [sheetId]: { ...this.existingSheetSubmissions[sheetId], grade, maxGrade, gradedAt },
          };
        }
        this._emit('sheet_grade_updated', { sheetId, grade, maxGrade, gradedAt });
        this._emit('sheet_submissions_updated', { existingSubmissions: this.existingSheetSubmissions });
        break;
      }

      case MSG.PRACTICAL_GRADE_UPDATE: {
        const { subjectId, practicalGrade, practicalMax } = data.payload;
        this.practicalGrades = {
          ...this.practicalGrades,
          [subjectId]: { grade: practicalGrade, max: practicalMax },
        };
        this._emit('practical_grade_updated', { subjectId, practicalGrade, practicalMax });
        break;
      }

      case MSG.COURSEWORK_GRADE_UPDATE: {
        const cw = data.payload;
        this.courseworkGrades = {
          ...this.courseworkGrades,
          [cw.subjectId]: { grade: cw.courseworkGrade, max: cw.courseworkMax },
        };
        this._emit('coursework_grade_updated', cw);
        break;
      }

      case MSG.QUIZ_SUBMISSIONS_SYNC: {
        const { subjectId, submissions } = data.payload;
        this.quizSubmissionsBySubject = {
          ...this.quizSubmissionsBySubject,
          [subjectId]: submissions || [],
        };
        this._emit('quiz_submissions_synced', { subjectId, submissions });
        break;
      }

      case MSG.SHEET_SUBMISSIONS_SYNC: {
        const subjId = data.payload.subjectId;
        this.sheetSubmissionsBySubject = {
          ...this.sheetSubmissionsBySubject,
          [subjId]: data.payload.submissions || [],
        };
        this._emit('sheet_submissions_synced', { subjectId: subjId, submissions: data.payload.submissions });
        break;
      }

      case MSG.GRADES_SYNC: {
        const { subjectId: gSubjectId, grades } = data.payload;
        this.subjectGrades = {
          ...this.subjectGrades,
          [gSubjectId]: grades || {},
        };
        this._emit('grades_synced', { subjectId: gSubjectId, grades });
        break;
      }
    }
  }

  _send(msg) {
    if (this.relay) this.relay.send(msg);
  }

  _startPing() {
    this._pingInterval = setInterval(() => {
      this._send({ type: MSG.PING, payload: { userCode: this.userCode } });
    }, 30000);
  }

  _cleanup() {
    clearTimeout(this._connectTimeout);
    clearInterval(this._pingInterval);
    this.isConnected = false;
    this.existingSubmissions = {};
    this.practicalGrades = {};
    this.courseworkGrades = {};
    this.subjectGrades = {};
    this.quizSubmissionsBySubject = {};
    this.sheetSubmissionsBySubject = {};
    this.usersList = [];
    if (this.relay) {
      this.relay.disconnect();
      this.relay = null;
    }
  }

  _emit(event, detail) {
    this.dispatchEvent(new CustomEvent(event, { detail }));
  }
}

export const guestClient = new GuestClient();