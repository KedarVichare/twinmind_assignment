"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import TranscriptPanel from "@/components/TranscriptPanel";
import SuggestionsPanel from "@/components/SuggestionsPanel";
import ChatPanel, { ChatMessage } from "@/components/ChatPanel";
import ExportButton from "@/components/ExportButton";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { DEFAULT_SETTINGS, AppSettings } from "@/lib/prompts";

interface TranscriptEntry {
  text: string;
  timestamp: string;
}

interface Suggestion {
  type: string;
  title: string;
  preview: string;
}

interface SuggestionBatch {
  suggestions: Suggestion[];
  timestamp: string;
}

function formatTime(): string {
  return new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function getRecentTranscript(entries: TranscriptEntry[], maxChars: number): string {
  let result = "";
  for (let i = entries.length - 1; i >= 0; i--) {
    const text = entries[i].text;
    if (result.length + text.length + 1 > maxChars) break;
    result = text + (result ? "\n" : "") + result;
  }
  return result;
}

const FILLER_PHRASES = new Set([
  "thank you", "thanks", "ok", "okay", "yes", "yeah", "no", "nah",
  "hmm", "hm", "uh", "um", "ah", "oh", "right", "sure", "bye",
  "hello", "hi", "hey", "yep", "nope", "alright", "got it",
]);

function isMeaningfulChunk(text: string): boolean {
  const trimmed = text.trim();
  const cleaned = trimmed.replace(/[^\w\s]/g, "").trim().toLowerCase();
  if (FILLER_PHRASES.has(cleaned)) return false;
  // At least 2 real words (words longer than 1 character)
  const words = cleaned.split(/\s+/).filter((w) => w.length > 1);
  if (words.length < 2) return false;
  return true;
}

export default function SessionPage() {
  const router = useRouter();
  const [sessionValid, setSessionValid] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/session/validate")
      .then((res) => {
        if (!res.ok) {
          router.push("/");
        } else {
          setSessionValid(true);
        }
      })
      .catch(() => router.push("/"));
  }, [router]);

  // Core state
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [suggestionBatches, setSuggestionBatches] = useState<SuggestionBatch[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // UI state
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSuggestionsLoading, setIsSuggestionsLoading] = useState(false);
  const [isChatStreaming, setIsChatStreaming] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Settings
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS });

  // Refs for accessing latest state in callbacks
  const transcriptRef = useRef(transcript);
  transcriptRef.current = transcript;
  const batchesRef = useRef(suggestionBatches);
  batchesRef.current = suggestionBatches;

  // Track whether we've had new transcript since last suggestions fetch
  const newTranscriptSinceLastSuggestions = useRef(false);
  const fetchSuggestionsRef = useRef<() => void>(() => {});

  const handleAuthError = useCallback(() => {
    router.push("/");
  }, [router]);

  // --- Audio Transcription ---
  const handleAudioChunk = useCallback(
    async (blob: Blob) => {
      // Skip tiny blobs (< 1KB) — these are silence/noise from Stop clicks
      if (blob.size < 1000) return;

      setIsTranscribing(true);
      try {
        const formData = new FormData();
        formData.append("audio", blob);

        const res = await fetch("/api/transcribe", {
          method: "POST",
          body: formData,
        });

        if (res.status === 401) {
          handleAuthError();
          return;
        }
        if (!res.ok) throw new Error("Transcription failed");
        const { text } = await res.json();
        if (text && text.trim()) {
          const trimmed = text.trim();
          setTranscript((prev) => [
            ...prev,
            { text: trimmed, timestamp: formatTime() },
          ]);

          if (isMeaningfulChunk(trimmed)) {
            newTranscriptSinceLastSuggestions.current = true;
            setTimeout(() => fetchSuggestionsRef.current(), 100);
          }
        }
      } catch (err) {
        console.error("Transcription error:", err);
      } finally {
        setIsTranscribing(false);
      }
    },
    [handleAuthError]
  );

  const { isRecording, start: startRecording, stop: stopRecording } = useAudioRecorder({
    chunkIntervalMs: 30000,
    onChunkReady: handleAudioChunk,
  });

  // --- Suggestions ---
  const fetchSuggestions = useCallback(async () => {
    const currentTranscript = transcriptRef.current;
    if (currentTranscript.length === 0) return;
    if (!newTranscriptSinceLastSuggestions.current && batchesRef.current.length > 0) return;
    if (isSuggestionsLoading) return;

    setIsSuggestionsLoading(true);
    try {
      const recentText = getRecentTranscript(currentTranscript, settings.suggestionsContextChars);

      // Collect recent suggestion titles for dedup
      const recentBatches = batchesRef.current.slice(0, 2);
      const previousTitles = recentBatches.flatMap((b) =>
        b.suggestions.map((s) => s.title)
      );

      const res = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: recentText,
          previousSuggestions: previousTitles,
          customPrompt: settings.suggestionsPrompt !== DEFAULT_SETTINGS.suggestionsPrompt
            ? settings.suggestionsPrompt
            : undefined,
        }),
      });

      if (res.status === 401) {
        handleAuthError();
        return;
      }
      if (!res.ok) throw new Error("Failed to fetch suggestions");

      const { suggestions } = await res.json();
      const batch: SuggestionBatch = {
        suggestions,
        timestamp: formatTime(),
      };

      setSuggestionBatches((prev) => [batch, ...prev]);
      newTranscriptSinceLastSuggestions.current = false;
    } catch (err) {
      console.error("Suggestions error:", err);
    } finally {
      setIsSuggestionsLoading(false);
    }
  }, [settings.suggestionsContextChars, settings.suggestionsPrompt, isSuggestionsLoading, handleAuthError]);

  fetchSuggestionsRef.current = fetchSuggestions;

  // Auto-refresh suggestions every 30 seconds while recording
  useAutoRefresh(
    fetchSuggestions,
    30000,
    isRecording
  );

  const handleManualRefresh = useCallback(() => {
    newTranscriptSinceLastSuggestions.current = true;
    fetchSuggestions();
  }, [fetchSuggestions]);

  // --- Chat / Streaming ---
  const parseSSEStream = useCallback(
    async (response: Response): Promise<string> => {
      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let fullContent = "";

      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: "", timestamp: formatTime() },
      ]);

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") continue;
              try {
                const parsed = JSON.parse(data);
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  fullContent += delta;
                  setChatMessages((prev) => {
                    const updated = [...prev];
                    const lastIdx = updated.length - 1;
                    updated[lastIdx] = {
                      ...updated[lastIdx],
                      content: fullContent,
                    };
                    return updated;
                  });
                }
              } catch {
                // skip malformed SSE lines
              }
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      return fullContent;
    },
    []
  );

  const handleSuggestionClick = useCallback(
    async (suggestion: Suggestion) => {
      if (isChatStreaming) return;
      setIsChatStreaming(true);

      const userMsg: ChatMessage = {
        role: "user",
        content: `${suggestion.title}\n${suggestion.preview}`,
        timestamp: formatTime(),
      };
      setChatMessages((prev) => [...prev, userMsg]);

      try {
        const recentText = getRecentTranscript(
          transcriptRef.current,
          settings.detailContextChars
        );

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: recentText,
            suggestion,
            customDetailPrompt:
              settings.detailPrompt !== DEFAULT_SETTINGS.detailPrompt
                ? settings.detailPrompt
                : undefined,
          }),
        });

        if (res.status === 401) {
          handleAuthError();
          return;
        }
        if (!res.ok) throw new Error("Chat request failed");

        await parseSSEStream(res);
      } catch (err) {
        console.error("Chat error:", err);
        setChatMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: "Sorry, something went wrong. Please try again.",
            timestamp: formatTime(),
          },
        ]);
      } finally {
        setIsChatStreaming(false);
      }
    },
    [isChatStreaming, settings.detailContextChars, settings.detailPrompt, parseSSEStream, handleAuthError]
  );

  const handleSendMessage = useCallback(
    async (message: string) => {
      if (isChatStreaming) return;
      setIsChatStreaming(true);

      const userMsg: ChatMessage = {
        role: "user",
        content: message,
        timestamp: formatTime(),
      };
      setChatMessages((prev) => [...prev, userMsg]);

      try {
        const recentText = getRecentTranscript(
          transcriptRef.current,
          settings.chatContextChars
        );

        // Build chat history (without timestamps) for the API
        const history = [...chatMessages, userMsg].map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: recentText,
            message,
            chatHistory: history.slice(-10), // Keep last 10 messages
            customChatPrompt:
              settings.chatPrompt !== DEFAULT_SETTINGS.chatPrompt
                ? settings.chatPrompt
                : undefined,
          }),
        });

        if (res.status === 401) {
          handleAuthError();
          return;
        }
        if (!res.ok) throw new Error("Chat request failed");

        await parseSSEStream(res);
      } catch (err) {
        console.error("Chat error:", err);
        setChatMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: "Sorry, something went wrong. Please try again.",
            timestamp: formatTime(),
          },
        ]);
      } finally {
        setIsChatStreaming(false);
      }
    },
    [isChatStreaming, chatMessages, settings.chatContextChars, settings.chatPrompt, parseSSEStream, handleAuthError]
  );

  if (!sessionValid) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-900">
        <p className="text-slate-400 text-sm">Validating session...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-slate-100">
      {/* Header */}
      <header className="flex items-center justify-between px-5 py-2.5 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 shrink-0 shadow-lg">
        <h1 className="text-base font-semibold text-white tracking-wide">
          TwinMind Live
        </h1>
        <div className="flex items-center gap-2">
          <ExportButton
            transcript={transcript}
            suggestionBatches={suggestionBatches}
            chatMessages={chatMessages}
          />
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-white/10 text-slate-200 hover:bg-white/20 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            Settings
          </button>
        </div>
      </header>

      {/* Settings Panel */}
      {showSettings && (
        <SettingsPanel
          settings={settings}
          onChange={setSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Main 3-column layout */}
      <div className="flex-1 flex min-h-0">
        <div className="w-1/3 border-r border-slate-700 bg-gradient-to-b from-slate-900 via-slate-800 to-indigo-950">
          <TranscriptPanel
            entries={transcript}
            isRecording={isRecording}
            onStartRecording={startRecording}
            onStopRecording={stopRecording}
            isTranscribing={isTranscribing}
          />
        </div>

        <div className="w-1/3 border-r border-slate-200 bg-white">
          <SuggestionsPanel
            batches={suggestionBatches}
            onSuggestionClick={handleSuggestionClick}
            onRefresh={handleManualRefresh}
            isLoading={isSuggestionsLoading}
            hasTranscript={transcript.length > 0}
          />
        </div>

        <div className="w-1/3 bg-gray-950">
          <ChatPanel
            messages={chatMessages}
            onSendMessage={handleSendMessage}
            isStreaming={isChatStreaming}
          />
        </div>
      </div>
    </div>
  );
}

// --- Settings Panel (inline to keep it simple) ---

function SettingsPanel({
  settings,
  onChange,
  onClose,
}: {
  settings: AppSettings;
  onChange: (s: AppSettings) => void;
  onClose: () => void;
}) {
  return (
    <div className="bg-slate-900 border-b border-slate-700 px-4 py-4 shrink-0 max-h-[50vh] overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-200">Settings</h3>
        <button
          onClick={onClose}
          className="text-slate-500 hover:text-slate-300 text-sm"
        >
          Close
        </button>
      </div>

      <div className="flex items-center gap-2 mb-4 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700">
        <span className="w-2 h-2 rounded-full bg-emerald-400" />
        <span className="text-xs font-medium text-slate-300">Groq API Key</span>
        <span className="text-xs text-emerald-400">Connected</span>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            Suggestions Context (chars)
          </label>
          <input
            type="number"
            value={settings.suggestionsContextChars}
            onChange={(e) =>
              onChange({
                ...settings,
                suggestionsContextChars: Number(e.target.value) || 2000,
              })
            }
            className="w-full px-2 py-1.5 text-sm border border-slate-700 rounded bg-slate-800 text-slate-200"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            Detail Answer Context (chars)
          </label>
          <input
            type="number"
            value={settings.detailContextChars}
            onChange={(e) =>
              onChange({
                ...settings,
                detailContextChars: Number(e.target.value) || 6000,
              })
            }
            className="w-full px-2 py-1.5 text-sm border border-slate-700 rounded bg-slate-800 text-slate-200"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            Chat Context (chars)
          </label>
          <input
            type="number"
            value={settings.chatContextChars}
            onChange={(e) =>
              onChange({
                ...settings,
                chatContextChars: Number(e.target.value) || 4000,
              })
            }
            className="w-full px-2 py-1.5 text-sm border border-slate-700 rounded bg-slate-800 text-slate-200"
          />
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            Suggestions Prompt
          </label>
          <textarea
            value={settings.suggestionsPrompt}
            onChange={(e) =>
              onChange({ ...settings, suggestionsPrompt: e.target.value })
            }
            rows={4}
            className="w-full px-2 py-1.5 text-xs font-mono border border-slate-700 rounded bg-slate-800 text-slate-200"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            Detail Answer Prompt
          </label>
          <textarea
            value={settings.detailPrompt}
            onChange={(e) =>
              onChange({ ...settings, detailPrompt: e.target.value })
            }
            rows={4}
            className="w-full px-2 py-1.5 text-xs font-mono border border-slate-700 rounded bg-slate-800 text-slate-200"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            Chat Prompt
          </label>
          <textarea
            value={settings.chatPrompt}
            onChange={(e) =>
              onChange({ ...settings, chatPrompt: e.target.value })
            }
            rows={4}
            className="w-full px-2 py-1.5 text-xs font-mono border border-slate-700 rounded bg-slate-800 text-slate-200"
          />
        </div>
      </div>

      <div className="mt-3 flex justify-end">
        <button
          onClick={() => onChange({ ...DEFAULT_SETTINGS })}
          className="text-xs text-indigo-400 hover:text-indigo-300"
        >
          Reset to defaults
        </button>
      </div>
    </div>
  );
}
