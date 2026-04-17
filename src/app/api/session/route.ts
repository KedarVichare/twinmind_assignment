import { NextRequest, NextResponse } from "next/server";
import { createSession } from "@/lib/sessionStore";

async function validateGroqKey(apiKey: string): Promise<boolean> {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const { apiKey } = await req.json();

    if (!apiKey || typeof apiKey !== "string" || apiKey.trim().length < 10) {
      return NextResponse.json(
        { error: "Invalid API key" },
        { status: 400 }
      );
    }

    const trimmedKey = apiKey.trim();

    const isValid = await validateGroqKey(trimmedKey);
    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid Groq API key. Please check and try again." },
        { status: 401 }
      );
    }

    const sessionId = createSession(trimmedKey);

    const response = NextResponse.json({ success: true });
    response.cookies.set("session_id", sessionId, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: 86400,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Failed to create session" },
      { status: 500 }
    );
  }
}
