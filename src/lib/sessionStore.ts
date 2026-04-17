interface SessionData {
  apiKey: string;
  createdAt: number;
}

const sessions = new Map<string, SessionData>();

const SESSION_TTL = 24 * 60 * 60 * 1000; // 24 hours

export function createSession(apiKey: string): string {
  const sessionId = crypto.randomUUID();
  sessions.set(sessionId, { apiKey, createdAt: Date.now() });
  return sessionId;
}

export function getApiKey(sessionId: string): string | null {
  const session = sessions.get(sessionId);
  if (!session) return null;
  if (Date.now() - session.createdAt > SESSION_TTL) {
    sessions.delete(sessionId);
    return null;
  }
  return session.apiKey;
}

export function deleteSession(sessionId: string): void {
  sessions.delete(sessionId);
}
