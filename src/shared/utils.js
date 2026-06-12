// Shared utilities used by both host server and client

/**
 * Generate a short establishment code (6 chars, uppercase alphanumeric)
 */
export function generateEstablishmentCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * Generate a user code from user info.
 * Format: 3-letter name prefix + 4-digit derived number
 * e.g., "JOH-4821"
 */
export function generateUserCode(name, identifier, gradeOrYear) {
  const namePrefix = name
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .substring(0, 3)
    .padEnd(3, 'X');

  // Simple deterministic hash from identifier + grade
  const raw = `${identifier}${gradeOrYear}${name}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) & 0xffff;
  }
  const numPart = String(hash % 10000).padStart(4, '0');

  return `${namePrefix}-${numPart}`;
}

/**
 * Format timestamp for display
 */
export function formatTime(date = new Date()) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Message types for WebSocket protocol
 */
export const MSG = {
  // Guest → Host
  JOIN_REQUEST: 'JOIN_REQUEST',
  GUEST_MESSAGE: 'GUEST_MESSAGE',
  GUEST_LEAVE: 'GUEST_LEAVE',

  // Host → Guest
  JOIN_ACCEPTED: 'JOIN_ACCEPTED',
  JOIN_REJECTED: 'JOIN_REJECTED',
  HOST_BROADCAST: 'HOST_BROADCAST',
  HOST_MESSAGE: 'HOST_MESSAGE',
  GUEST_LIST_UPDATE: 'GUEST_LIST_UPDATE',
  KICK_GUEST: 'KICK_GUEST',
  REMOVE_MESSAGE: 'REMOVE_MESSAGE',
  MUTE_USER: 'MUTE_USER',
  UNMUTE_USER: 'UNMUTE_USER',
  SET_ROLE: 'SET_ROLE',
  SUBJECTS_SYNC: 'SUBJECTS_SYNC',
  ALL_SUBJECTS: 'ALL_SUBJECTS',
  ENROLLMENT_SYNC: 'ENROLLMENT_SYNC',
  HOST_SHUTDOWN: 'HOST_SHUTDOWN',

  // Bidirectional
  PING: 'PING',
  PONG: 'PONG',
  UPDATE_SUBJECTS: 'UPDATE_SUBJECTS',
  ENROLL_SUBJECT: 'ENROLL_SUBJECT',
  UNENROLL_SUBJECT: 'UNENROLL_SUBJECT',
  MARK_READ: 'MARK_READ',
  NOTIFICATION: 'NOTIFICATION',
  USERS_LIST: 'USERS_LIST',
  QUIZ_SUBMIT: 'QUIZ_SUBMIT',
  QUIZ_SUBMIT_RESULT: 'QUIZ_SUBMIT_RESULT',

  // Sheets
  SHEET_SUBMIT: 'SHEET_SUBMIT',
  SHEET_SUBMIT_RESULT: 'SHEET_SUBMIT_RESULT',
  SHEET_GRADE: 'SHEET_GRADE',
  SHEET_GRADE_RESULT: 'SHEET_GRADE_RESULT',
  PRACTICAL_GRADE_UPDATE: 'PRACTICAL_GRADE_UPDATE',
  COURSEWORK_GRADE_UPDATE: 'COURSEWORK_GRADE_UPDATE',
  QUIZ_SUBMISSIONS_SYNC: 'QUIZ_SUBMISSIONS_SYNC',
  SHEET_SUBMISSIONS_SYNC: 'SHEET_SUBMISSIONS_SYNC',
  GRADES_SYNC: 'GRADES_SYNC',
};

export const ROLES = {
  HOST: 'host',
  STUDENT: 'student',
  TEACHER: 'teacher',
  MANAGER: 'manager',
};
