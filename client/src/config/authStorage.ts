const TOKEN_KEY = "token";
const USER_KEY = "user";

const hasWindow = typeof window !== "undefined";

type AuthChangeListener = () => void;
const listeners = new Set<AuthChangeListener>();

function emitAuthChange() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener errors.
    }
  });
}

const getSessionStorage = () => (hasWindow ? window.sessionStorage : null);
const getLocalStorage = () => (hasWindow ? window.localStorage : null);

function syncLegacySessionItem(key: string) {
  const sessionStorage = getSessionStorage();
  const localStorage = getLocalStorage();

  if (!sessionStorage || !localStorage) return null;

  const existing = localStorage.getItem(key);
  if (existing !== null) return existing;

  const legacy = sessionStorage.getItem(key);
  if (legacy !== null) {
    localStorage.setItem(key, legacy);
    sessionStorage.removeItem(key);
  }

  return legacy;
}

function readItem(key: string) {
  const localStorage = getLocalStorage();
  if (!localStorage) return syncLegacySessionItem(key);
  return localStorage.getItem(key) ?? syncLegacySessionItem(key);
}

function writeItem(key: string, value: string) {
  const sessionStorage = getSessionStorage();
  const localStorage = getLocalStorage();
  localStorage?.setItem(key, value);
  sessionStorage?.removeItem(key);
}

let storageSyncInitialized = false;

function ensureStorageSync() {
  if (!hasWindow || storageSyncInitialized) return;

  window.addEventListener("storage", (event) => {
    if (event.storageArea !== window.localStorage) return;
    if (event.key && event.key !== TOKEN_KEY && event.key !== USER_KEY) return;
    emitAuthChange();
  });

  storageSyncInitialized = true;
}

export type AuthUser = Record<string, any> | null;

export function readAuthState(): { token: string | null; user: AuthUser } {
  const token = readItem(TOKEN_KEY);
  const rawUser = readItem(USER_KEY);

  if (!rawUser) {
    return { token, user: null };
  }

  try {
    return { token, user: JSON.parse(rawUser) };
  } catch {
    return { token, user: null };
  }
}

export const authStorage = {
  getToken() {
    return readAuthState().token;
  },
  setToken(token) {
    writeItem(TOKEN_KEY, token);
    emitAuthChange();
  },
  getUser() {
    return readAuthState().user;
  },
  setUser(user) {
    writeItem(USER_KEY, JSON.stringify(user));
    emitAuthChange();
  },
  clearAuth() {
    const sessionStorage = getSessionStorage();
    const localStorage = getLocalStorage();
    sessionStorage?.removeItem(TOKEN_KEY);
    sessionStorage?.removeItem(USER_KEY);
    localStorage?.removeItem(TOKEN_KEY);
    localStorage?.removeItem(USER_KEY);
    emitAuthChange();
  },
  subscribe(listener: AuthChangeListener) {
    ensureStorageSync();
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
