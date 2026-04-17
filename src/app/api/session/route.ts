import { NextRequest, NextResponse } from "next/server";
import { encrypt } from "@/lib/crypto";

export const runtime = "edge";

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

    const encryptedKey = await encrypt(trimmedKey);

    const response = NextResponse.json({ success: true });
    response.cookies.set("api_key", encryptedKey, {
      httpOnly: true,
      secure: true,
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
