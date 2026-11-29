import { Bot, RefreshCw, Sparkles } from "lucide-react";
import type { LanguageCode } from "../types";

interface AiCoachCardProps {
  tips: string[];
  coachSource: "bedrock" | "fallback";
  lang: LanguageCode;
  loading: boolean;
  onRefresh: () => void;
}

export function AiCoachCard({
  tips,
  coachSource,
  lang,
  loading,
  onRefresh,
}: AiCoachCardProps) {
  const isHinglish = lang === "hinglish";

  return (
    <section className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-5 text-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-white">
                {isHinglish
                  ? "AI Shift Coach (Rupee-Quantified Tips)"
                  : "AI Shift Coach"}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-400/30 bg-indigo-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                <Sparkles className="h-3 w-3 text-amber-300" />
                {coachSource === "bedrock"
                  ? "Amazon Bedrock • Nova Lite"
                  : "Amazon Bedrock • Smart Fallback"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-300">
              {isHinglish
                ? "Aapke real shift data se nikaali gayi 3 practical kamai tips (Hinglish)"
                : "3 rupee-quantified coaching actions generated from your live shift ledger"}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {isHinglish ? "Refresh" : "Refresh Tips"}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {tips.map((tip, idx) => (
          <div
            key={`${idx}-${tip.slice(0, 16)}`}
            className="flex flex-col justify-between rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
          >
            <div>
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400/20 text-[11px] font-bold text-emerald-300">
                {idx + 1}
              </span>
              <p className="mt-2 text-xs leading-relaxed text-slate-100">{tip}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
