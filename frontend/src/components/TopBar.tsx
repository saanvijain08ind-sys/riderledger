import {
  FileDown,
  Languages,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { DashboardResponse, LanguageCode } from "../types";

interface TopBarProps {
  lang: LanguageCode;
  onToggleLang: (next: LanguageCode) => void;
  loading: boolean;
  dashboard: DashboardResponse | null;
  onDownloadPdf: () => void;
}

export function TopBar({
  lang,
  onToggleLang,
  loading,
  dashboard,
  onDownloadPdf,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 text-white backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Brand + Driver Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-white">
                  RiderLedger
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  AWS Serverless Live
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {lang === "hinglish"
                  ? "Gig-Worker Asli Kamai & Loan Forensics"
                  : "Gig-Worker Net-Earnings & Loan-Readiness Forensics"}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-200 lg:hidden">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Ravi Kumar • Mumbai • Petrol Bike
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="hidden items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 lg:inline-flex">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Ravi Kumar • Mumbai • Petrol Bike
          </div>

          {/* English / Hinglish Toggle */}
          <div
            className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 p-0.5"
            role="group"
            aria-label="Language toggle"
          >
            <span className="px-2 text-slate-400">
              <Languages className="h-3.5 w-3.5" />
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => onToggleLang("en")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                lang === "en"
                  ? "bg-white text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              English
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onToggleLang("hinglish")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                lang === "hinglish"
                  ? "bg-amber-400 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Hinglish
            </button>
          </div>

          <button
            type="button"
            disabled={!dashboard || loading}
            onClick={onDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {lang === "hinglish"
                ? "Verified Net-Income PDF"
                : "Download Verified Net-Income PDF"}
            </span>
            <span className="sm:hidden">PDF Statement</span>
          </button>

          {dashboard?.coach_source === "bedrock" && (
            <span className="hidden items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] font-medium text-indigo-300 xl:inline-flex">
              <Sparkles className="h-3 w-3" />
              Nova Lite
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
