"use client";

import { ChatMessage } from "./ChatPanel";

interface Suggestion {
  type: string;
  title: string;
  preview: string;
}

interface SuggestionBatch {
  suggestions: Suggestion[];
  timestamp: string;
}

interface TranscriptEntry {
  text: string;
  timestamp: string;
}

interface ExportButtonProps {
  transcript: TranscriptEntry[];
  suggestionBatches: SuggestionBatch[];
  chatMessages: ChatMessage[];
}

export default function ExportButton({
  transcript,
  suggestionBatches,
  chatMessages,
}: ExportButtonProps) {
  const handleExport = () => {
    const exportData = {
      exportedAt: new Date().toISOString(),
      transcript: transcript.map((e) => ({
        timestamp: e.timestamp,
        text: e.text,
      })),
      suggestions: suggestionBatches.map((b) => ({
        timestamp: b.timestamp,
        suggestions: b.suggestions,
      })),
      chat: chatMessages.map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
      })),
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `twinmind-session-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasData = transcript.length > 0 || suggestionBatches.length > 0 || chatMessages.length > 0;

  return (
    <button
      onClick={handleExport}
      disabled={!hasData}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-white/10 text-slate-200 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
    >
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      Export
    </button>
  );
}
