import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { fetchDashboard } from "./api";
import { AiCoachCard } from "./components/AiCoachCard";
import { ForensicsSection } from "./components/ForensicsSection";
import { HeroKpis } from "./components/HeroKpis";
import { RecentShiftsTable } from "./components/RecentShiftsTable";
import { ShiftLoggerPanel } from "./components/ShiftLoggerPanel";
import { TopBar } from "./components/TopBar";
import { exportLoanReadinessPdf } from "./pdfExport";
import type { DashboardResponse, LanguageCode } from "./types";

const DRIVER_ID = "demo_ravi_mumbai";

export function App() {
  const [lang, setLang] = useState<LanguageCode>("en");
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (targetLang: LanguageCode) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboard(DRIVER_ID, targetLang);
      setDashboard(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load RiderLedger dashboard from AWS Lambda"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(lang);
  }, [lang, loadDashboard]);

  function handleLanguageChange(nextLang: LanguageCode) {
    if (nextLang !== lang) {
      setLang(nextLang);
    }
  }

  function handleDownloadPdf() {
    if (dashboard) {
      exportLoanReadinessPdf(dashboard);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        lang={lang}
        onToggleLang={handleLanguageChange}
        loading={loading}
        dashboard={dashboard}
        onDownloadPdf={handleDownloadPdf}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadDashboard(lang)}
              className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-500"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !dashboard ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-8">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
            <p className="text-sm font-medium text-slate-600">
              Loading live earnings forensics from AWS Lambda &amp; Bedrock...
            </p>
          </div>
        ) : (
          dashboard && (
            <>
              <HeroKpis
                data={dashboard}
                lang={lang}
                onDownloadPdf={handleDownloadPdf}
              />

              <AiCoachCard
                tips={dashboard.coaching_tips}
                coachSource={dashboard.coach_source}
                lang={lang}
                loading={loading}
                onRefresh={() => void loadDashboard(lang)}
              />

              <ForensicsSection data={dashboard} lang={lang} />

              <ShiftLoggerPanel
                driverId={DRIVER_ID}
                lang={lang}
                onShiftLogged={() => loadDashboard(lang)}
              />

              <RecentShiftsTable shifts={dashboard.shifts} lang={lang} />
            </>
          )
        )}
      </main>
    </div>
  );
}

export default App;
