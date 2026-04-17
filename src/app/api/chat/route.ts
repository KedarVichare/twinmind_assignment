import { NextRequest } from "next/server";
import { requireApiKey } from "@/lib/apiKey";
import { chatCompletion, ChatMessage } from "@/lib/groq";
import { DEFAULT_DETAIL_PROMPT, DEFAULT_CHAT_PROMPT } from "@/lib/prompts";

export const runtime = "edge";

interface SuggestionClick {
  type: string;
  title: string;
  preview: string;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = await requireApiKey();
    const {
      transcript,
      message,
      chatHistory,
      suggestion,
      customDetailPrompt,
      customChatPrompt,
    } = await req.json();

    let messages: ChatMessage[];

    if (suggestion) {
      // User clicked a suggestion — use the detail prompt
      const s = suggestion as SuggestionClick;
      const promptTemplate = customDetailPrompt || DEFAULT_DETAIL_PROMPT;
      const systemPrompt = promptTemplate
        .replace("{transcript}", transcript || "")
        .replace("{type}", s.type)
        .replace("{title}", s.title)
        .replace("{preview}", s.preview);

      messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Expand on: ${s.title}\n\n${s.preview}` },
      ];
    } else {
      // User typed a question — use the chat prompt
      const promptTemplate = customChatPrompt || DEFAULT_CHAT_PROMPT;
      const systemPrompt = promptTemplate.replace("{transcript}", transcript || "");

      messages = [{ role: "system", content: systemPrompt }];

      // Append chat history
      if (chatHistory?.length) {
        for (const msg of chatHistory) {
          messages.push({
            role: msg.role as "user" | "assistant",
            content: msg.content,
          });
        }
      }

      messages.push({ role: "user", content: message });
    }

    // Stream the response
    const groqResponse = await chatCompletion(apiKey, messages, {
      stream: true,
    });

    const res = groqResponse as Response;

    return new Response(res.body, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Chat request failed";
    const status =
      message.includes("No session") || message.includes("expired")
        ? 401
        : 500;
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }
}
