const NAMESPACE = 'nexus:';

const bus = new EventTarget();

function key(path) {
  return NAMESPACE + path;
}

export const StorageEvents = bus;

export function get(path) {
  try {
    const raw = localStorage.getItem(key(path));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function set(path, value) {
  try {
    localStorage.setItem(key(path), JSON.stringify(value));
    bus.dispatchEvent(new CustomEvent('change', { detail: { path, value } }));
    return true;
  } catch {
    return false;
  }
}

export function remove(path) {
  try {
    localStorage.removeItem(key(path));
    bus.dispatchEvent(new CustomEvent('change', { detail: { path, value: null } }));
    return true;
  } catch {
    return false;
  }
}

export function list(prefix) {
  const results = [];
  const fullPrefix = key(prefix);
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(fullPrefix)) {
      try {
        results.push({
          path: k.slice(NAMESPACE.length),
          value: JSON.parse(localStorage.getItem(k)),
        });
      } catch {
        // skip unparseable
      }
    }
  }
  return results;
}

export function keys(prefix) {
  const fullPrefix = key(prefix);
  const results = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(fullPrefix)) {
      results.push(k.slice(NAMESPACE.length));
    }
  }
  return results;
}

export function exists(path) {
  return localStorage.getItem(key(path)) !== null;
}
