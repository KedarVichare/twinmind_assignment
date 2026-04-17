import { NextRequest, NextResponse } from "next/server";
import { requireApiKey } from "@/lib/apiKey";
import { transcribeAudio } from "@/lib/groq";

export const runtime = "edge";

export async function POST(req: NextRequest) {
  try {
    const apiKey = await requireApiKey();
    const formData = await req.formData();
    const audioFile = formData.get("audio") as Blob | null;

    if (!audioFile) {
      return NextResponse.json(
        { error: "No audio file provided" },
        { status: 400 }
      );
    }

    console.log(`Transcribe: blob size = ${(audioFile.size / 1024).toFixed(1)} KB`);

    const text = await transcribeAudio(apiKey, audioFile);
    return NextResponse.json({ text });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Transcription failed";
    console.error("Transcribe route error:", message);
    if (err instanceof Error && err.cause) {
      console.error("Cause:", err.cause);
    }
    const status = message.includes("No session") || message.includes("expired") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
