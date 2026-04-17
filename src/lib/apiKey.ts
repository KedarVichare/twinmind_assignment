import { cookies } from "next/headers";
import { getApiKey } from "./sessionStore";

export async function requireApiKey(): Promise<string> {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("session_id")?.value;
  if (!sessionId) {
    throw new Error("No session");
  }
  const apiKey = getApiKey(sessionId);
  if (!apiKey) {
    throw new Error("Session expired");
  }
  return apiKey;
}
