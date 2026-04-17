import { NextResponse } from "next/server";
import { requireApiKey } from "@/lib/apiKey";

export async function GET() {
  try {
    await requireApiKey();
    return NextResponse.json({ valid: true });
  } catch {
    return NextResponse.json({ valid: false }, { status: 401 });
  }
}
