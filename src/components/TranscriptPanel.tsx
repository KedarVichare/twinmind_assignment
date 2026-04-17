"use client";

import { useEffect, useRef } from "react";

interface TranscriptEntry {
  text: string;
  timestamp: string;
}

interface TranscriptPanelProps {
  entries: TranscriptEntry[];
  isRecording: boolean;
  onStartRecording: () => void;
  onStopRecording: () => void;
  isTranscribing: boolean;
}

export default function TranscriptPanel({
  entries,
  isRecording,
  onStartRecording,
  onStopRecording,
  isTranscribing,
}: TranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
        <h2 className="text-xs font-bold text-indigo-300 uppercase tracking-wider">
          Transcript
        </h2>
        <div className="flex items-center gap-2">
          {isTranscribing && (
            <span className="text-xs text-amber-400 font-medium animate-pulse">
              Transcribing...
            </span>
          )}
          <button
            onClick={isRecording ? onStopRecording : onStartRecording}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold transition-all shadow-sm ${
              isRecording
                ? "bg-red-500 text-white hover:bg-red-600 shadow-red-500/30"
                : "bg-indigo-500 text-white hover:bg-indigo-400 shadow-indigo-500/30"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isRecording ? "bg-white animate-pulse" : "bg-indigo-200"
              }`}
            />
            {isRecording ? "Stop" : "Start Mic"}
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {entries.length === 0 ? (
          <p className="text-sm text-slate-500 text-center mt-12">
            {isRecording
              ? "Listening... transcript will appear here"
              : "Click \"Start Mic\" to begin recording"}
          </p>
        ) : (
          entries.map((entry, i) => (
            <div key={i} className="text-sm border-l-2 border-indigo-500/40 pl-3">
              <span className="text-[11px] text-slate-500 font-mono">
                {entry.timestamp}
              </span>
              <p className="text-slate-200 mt-0.5 leading-relaxed">
                {entry.text}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
