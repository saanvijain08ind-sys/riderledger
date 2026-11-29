import {
  Award,
  Clock,
  FileDown,
  Fuel,
  IndianRupee,
  TrendingUp,
} from "lucide-react";
import type { DashboardResponse, LanguageCode, ProfitStatus } from "../types";

interface HeroKpisProps {
  data: DashboardResponse;
  lang: LanguageCode;
  onDownloadPdf: () => void;
}

function formatRupees(val: number): string {
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

function statusPill(status: ProfitStatus) {
  if (status === "HIGH_PROFIT") {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (status === "MODERATE") {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  if (status === "LOSS_TRAP") {
    return "bg-rose-100 text-rose-800 border-rose-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function tierBadge(tier: string) {
  if (tier === "PRIME_ELIGIBLE") {
    return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  }
  if (tier === "NEAR_PRIME") {
    return "bg-amber-400/15 text-amber-300 border-amber-400/30";
  }
  return "bg-rose-500/15 text-rose-300 border-rose-500/30";
}

export function HeroKpis({ data, lang, onDownloadPdf }: HeroKpisProps) {
  const { summary, loan_readiness } = data;
  const isHinglish = lang === "hinglish";

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. Gross Earnings */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {isHinglish ? "Gross App Payouts" : "Gross Earnings"}
          </span>
          <span className="rounded-lg bg-slate-100 p-2 text-slate-700">
            <IndianRupee className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="tabular-nums text-3xl font-extrabold tracking-tight text-slate-900">
            {formatRupees(summary.total_gross_payout)}
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          {summary.total_shifts} {isHinglish ? "shifts" : "shifts"} •{" "}
          {summary.total_trips} {isHinglish ? "orders/trips" : "trips"} •{" "}
          {summary.total_hours} hrs
        </p>
        <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-rose-600">
          <Fuel className="h-3.5 w-3.5" />
          <span>
            {isHinglish ? "Fuel + Maint kharch:" : "Fuel + Maint deducted:"}{" "}
            <strong className="tabular-nums">
              -{formatRupees(summary.total_operating_cost)}
            </strong>{" "}
            ({summary.total_km} km)
          </span>
        </div>
      </div>

      {/* 2. True Net Profit */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
            {isHinglish ? "Asli Net Profit (Take-Home)" : "True Net Profit"}
          </span>
          <span className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
            <TrendingUp className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="tabular-nums text-3xl font-extrabold tracking-tight text-emerald-700">
            {formatRupees(summary.total_net_profit)}
          </span>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
            {summary.net_to_gross_pct}% retained
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          {isHinglish ? "Fuel:" : "Fuel:"}{" "}
          <span className="tabular-nums font-semibold text-slate-800">
            {formatRupees(summary.total_fuel_cost)}
          </span>{" "}
          • {isHinglish ? "Maint:" : "Maint:"}{" "}
          <span className="tabular-nums font-semibold text-slate-800">
            {formatRupees(summary.total_maintenance_cost)}
          </span>
        </p>
        <p className="mt-3 text-xs font-medium text-slate-700">
          {isHinglish ? "26-day projected:" : "Projected monthly net:"}{" "}
          <strong className="tabular-nums text-emerald-700">
            {formatRupees(loan_readiness.projected_monthly_net)}/mo
          </strong>
        </p>
      </div>

      {/* 3. Real Net Hourly Wage */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {isHinglish ? "Asli Net Hourly Kamai" : "Real Net Hourly Wage"}
          </span>
          <span className="rounded-lg bg-slate-100 p-2 text-slate-700">
            <Clock className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="tabular-nums text-3xl font-extrabold tracking-tight text-slate-900">
            {formatRupees(summary.avg_net_hourly)}
            <span className="text-base font-semibold text-slate-500">/hr</span>
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusPill(
              summary.overall_status
            )}`}
          >
            {summary.overall_status.replace("_", " ")}
          </span>
          <span className="text-xs text-slate-500">
            vs {formatRupees(summary.avg_gross_hourly)}/hr gross
          </span>
        </div>
        <p className="mt-3 text-xs text-slate-600">
          {isHinglish
            ? "Red < ₹65/hr • Amber ₹65–110 • Green > ₹110/hr"
            : "Trap < ₹65/hr • Moderate ₹65–110 • High > ₹110/hr"}
        </p>
      </div>

      {/* 4. Loan-Readiness Score */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            {isHinglish ? "Loan-Readiness Score" : "Loan-Readiness Score"}
          </span>
          <span className="rounded-lg bg-slate-800 p-2 text-emerald-400">
            <Award className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1">
            <span className="tabular-nums text-3xl font-extrabold tracking-tight text-white">
              {loan_readiness.score}
            </span>
            <span className="text-sm font-semibold text-slate-400">/100</span>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tierBadge(
              loan_readiness.tier
            )}`}
          >
            {loan_readiness.tier.replace("_", " ")}
          </span>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(0, loan_readiness.score))}%` }}
          />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            {loan_readiness.active_days} {isHinglish ? "active din" : "active days"} •{" "}
            {summary.net_to_gross_pct}% eff.
          </span>
          <button
            type="button"
            onClick={onDownloadPdf}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/30"
          >
            <FileDown className="h-3 w-3" />
            PDF
          </button>
        </div>
      </div>
    </section>
  );
}
