import { get, set, remove, exists } from './storage';

const INDEX_KEY = 'establishments:index';
const DATA_PREFIX = 'establishment:';

export default class EstablishmentStore {
  static save(est) {
    const data = {
      establishmentCode: est.establishmentCode,
      establishmentName: est.establishmentName,
      createdAt: est.createdAt || new Date().toISOString(),
      lastOpenedAt: new Date().toISOString(),
      users: Array.from((est.users || []).map(u => ({ ...u }))),
      logs: (est.logs || []).map(l => ({ ...l })),
      messages: (est.messages || []).map(m => ({ ...m })),
      guestSessions: est.guestSessions ? Object.fromEntries(
        Object.entries(est.guestSessions).map(([k, v]) => [k, { ...v, messages: [...(v.messages || [])] }])
      ) : {},
      teacherSubjects: est.teacherSubjects || {},
      enrollments: est.enrollments || {},
      readStates: est.readStates || {},
      quizSubmissions: est.quizSubmissions || {},
      sheetSubmissions: est.sheetSubmissions || {},
    };

    set(DATA_PREFIX + est.establishmentCode, data);
    this._addToIndex(est.establishmentCode, est.establishmentName);
    return data;
  }

  static load(code) {
    return get(DATA_PREFIX + code);
  }

  static delete(code) {
    remove(DATA_PREFIX + code);
    this._removeFromIndex(code);
  }

  static listAll() {
    const idx = get(INDEX_KEY) || [];
    return idx.map(entry => {
      const data = get(DATA_PREFIX + entry.code);
      return data ? {
        establishmentCode: data.establishmentCode,
        establishmentName: data.establishmentName,
        createdAt: data.createdAt,
        lastOpenedAt: data.lastOpenedAt,
        userCount: (data.users || []).length,
        logCount: (data.logs || []).length,
      } : entry;
    }).filter(Boolean);
  }

  static exists(code) {
    return exists(DATA_PREFIX + code);
  }

  static _addToIndex(code, name) {
    const idx = get(INDEX_KEY) || [];
    const existing = idx.find(e => e.code === code);
    if (existing) {
      existing.name = name;
    } else {
      idx.push({ code, name, savedAt: new Date().toISOString() });
    }
    set(INDEX_KEY, idx);
  }

  static _removeFromIndex(code) {
    const idx = get(INDEX_KEY) || [];
    set(INDEX_KEY, idx.filter(e => e.code !== code));
  }
}