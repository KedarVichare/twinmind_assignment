const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

export async function transcribeAudio(
  apiKey: string,
  audioBlob: Blob
): Promise<string> {
  const retryDelays = [500, 1000, 2000];

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const formData = new FormData();
      formData.append("file", audioBlob, "audio.webm");
      formData.append("model", "whisper-large-v3");
      formData.append("response_format", "text");

      const res = await fetch(`${GROQ_BASE_URL}/audio/transcriptions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: formData,
      });

      if (!res.ok) {
        const error = await res.text();
        throw new Error(`Groq transcription failed (${res.status}): ${error}`);
      }

      return (await res.text()).trim();
    } catch (err) {
      const isRetryable = err instanceof Error &&
        (err.message.includes("fetch failed") || err.message.includes("UND_ERR"));
      if (isRetryable && attempt < retryDelays.length) {
        console.log(`Transcription retry ${attempt + 1}/3 after ${retryDelays[attempt]}ms`);
        await new Promise((r) => setTimeout(r, retryDelays[attempt]));
        continue;
      }
      throw err;
    }
  }

  throw new Error("Transcription failed after retries");
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function chatCompletion(
  apiKey: string,
  messages: ChatMessage[],
  options?: { stream?: boolean; maxTokens?: number }
): Promise<Response | string> {
  const res = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "openai/gpt-oss-120b",
      messages,
      temperature: 0.7,
      max_tokens: options?.maxTokens ?? 1024,
      stream: options?.stream ?? false,
    }),
  });

  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Groq chat failed (${res.status}): ${error}`);
  }

  if (options?.stream) {
    return res;
  }

  const data = await res.json();
  return data.choices[0].message.content;
}
