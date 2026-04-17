"use client";

interface Suggestion {
  type: string;
  title: string;
  preview: string;
}

interface SuggestionBatch {
  suggestions: Suggestion[];
  timestamp: string;
}

interface SuggestionsPanelProps {
  batches: SuggestionBatch[];
  onSuggestionClick: (suggestion: Suggestion) => void;
  onRefresh: () => void;
  isLoading: boolean;
  hasTranscript: boolean;
}

const TYPE_STYLES: Record<string, { bg: string; border: string; badge: string; title: string; label: string }> = {
  question: { bg: "bg-purple-50", border: "border-purple-200", badge: "bg-purple-100 text-purple-700", title: "text-purple-900", label: "Question" },
  talking_point: { bg: "bg-emerald-50", border: "border-emerald-200", badge: "bg-emerald-100 text-emerald-700", title: "text-emerald-900", label: "Talking Point" },
  answer: { bg: "bg-blue-50", border: "border-blue-200", badge: "bg-blue-100 text-blue-700", title: "text-blue-900", label: "Answer" },
  fact_check: { bg: "bg-amber-50", border: "border-amber-200", badge: "bg-amber-100 text-amber-700", title: "text-amber-900", label: "Fact Check" },
  clarification: { bg: "bg-sky-50", border: "border-sky-200", badge: "bg-sky-100 text-sky-700", title: "text-sky-900", label: "Clarification" },
};

function getTypeStyle(type: string) {
  return TYPE_STYLES[type] || { bg: "bg-gray-50", border: "border-gray-200", badge: "bg-gray-100 text-gray-700", title: "text-gray-900", label: type };
}

export default function SuggestionsPanel({
  batches,
  onSuggestionClick,
  onRefresh,
  isLoading,
  hasTranscript,
}: SuggestionsPanelProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-indigo-50/50">
        <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          Suggestions
        </h2>
        <button
          onClick={onRefresh}
          disabled={isLoading || !hasTranscript}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-500 shadow-sm shadow-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
        >
          <svg
            className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
            />
          </svg>
          Refresh
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {batches.length === 0 ? (
          <p className="text-sm text-slate-400 text-center mt-12">
            {hasTranscript
              ? "Generating suggestions..."
              : "Suggestions will appear once transcript is available"}
          </p>
        ) : (
          batches.map((batch, batchIdx) => (
            <div key={batchIdx} className="space-y-2.5">
              <span className="text-[11px] text-slate-400 font-mono">
                {batch.timestamp}
              </span>
              {batch.suggestions.map((suggestion, sIdx) => {
                const style = getTypeStyle(suggestion.type);
                return (
                  <button
                    key={sIdx}
                    onClick={() => onSuggestionClick(suggestion)}
                    className={`w-full text-left p-3.5 rounded-xl border ${style.border} hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 ${style.bg}`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${style.badge}`}
                      >
                        {style.label}
                      </span>
                    </div>
                    <p className={`text-sm font-semibold ${style.title}`}>
                      {suggestion.title}
                    </p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {suggestion.preview}
                    </p>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
