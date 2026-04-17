import { NextRequest, NextResponse } from "next/server";
import { requireApiKey } from "@/lib/apiKey";
import { chatCompletion } from "@/lib/groq";
import { DEFAULT_SUGGESTIONS_PROMPT } from "@/lib/prompts";

export const runtime = "edge";

export interface Suggestion {
  type: string;
  title: string;
  preview: string;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = await requireApiKey();
    const { transcript, previousSuggestions, customPrompt } = await req.json();

    if (!transcript || typeof transcript !== "string" || transcript.trim().length < 10) {
      return NextResponse.json(
        { error: "Insufficient transcript content" },
        { status: 400 }
      );
    }

    const promptTemplate = customPrompt || DEFAULT_SUGGESTIONS_PROMPT;
    const prevSuggestionsText = previousSuggestions?.length
      ? previousSuggestions.map((s: string) => `- ${s}`).join("\n")
      : "None yet";

    const prompt = promptTemplate
      .replace("{transcript}", transcript)
      .replace("{previousSuggestions}", prevSuggestionsText);

    const result = await chatCompletion(apiKey, [
      { role: "user", content: prompt },
    ], { maxTokens: 2048 });

    const content = result as string;

    // Parse JSON from response — handle markdown fencing, leading text, etc.
    let jsonStr = content.trim();
    const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) {
      jsonStr = fenceMatch[1].trim();
    }
    // Also try extracting a JSON array if there's extra text around it
    const arrayMatch = jsonStr.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      jsonStr = arrayMatch[0];
    }

    let suggestions: Suggestion[];
    try {
      suggestions = JSON.parse(jsonStr);
    } catch {
      console.error("Failed to parse suggestions JSON:", content);
      throw new Error("Model returned invalid JSON");
    }

    if (!Array.isArray(suggestions)) {
      console.error("Suggestions is not an array:", content);
      throw new Error("Model did not return an array");
    }

    // Accept 1-5 suggestions, take the first 3
    suggestions = suggestions
      .filter((s) => s.type && s.title && s.preview)
      .slice(0, 3);

    if (suggestions.length < 3) {
      console.error("Too few valid suggestions:", content);
      throw new Error("Model returned fewer than 3 valid suggestions");
    }

    return NextResponse.json({ suggestions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate suggestions";
    console.error("Suggestions route error:", message);
    const status = message.includes("No session") || message.includes("expired") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
