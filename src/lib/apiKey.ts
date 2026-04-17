import { cookies } from "next/headers";
import { decrypt } from "./crypto";

export async function requireApiKey(): Promise<string> {
  const cookieStore = await cookies();
  const encryptedKey = cookieStore.get("api_key")?.value;
  if (!encryptedKey) {
    throw new Error("No session");
  }
  try {
    return await decrypt(encryptedKey);
  } catch {
    throw new Error("Session expired");
  }
}
