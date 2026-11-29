import type { LanguageCode, ProfitStatus, ShiftItem } from "../types";

interface RecentShiftsTableProps {
  shifts: ShiftItem[];
  lang: LanguageCode;
}

function verdictBadge(verdict: ProfitStatus) {
  if (verdict === "HIGH_PROFIT") {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (verdict === "MODERATE") {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  return "bg-rose-100 text-rose-800 border-rose-200";
}

export function RecentShiftsTable({ shifts, lang }: RecentShiftsTableProps) {
  const isHinglish = lang === "hinglish";
  const ordered = [...shifts].reverse();

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {isHinglish ? "Shift Forensics Ledger" : "Shift Forensics Ledger"}
          </h2>
          <p className="text-xs text-slate-500">
            {ordered.length} {isHinglish ? "verified shifts DynamoDB se" : "shifts verified in DynamoDB"}
          </p>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 pr-3">Date / Slot</th>
              <th className="py-2.5 px-3">Platform • Zone</th>
              <th className="py-2.5 px-3 text-right">Km / Hrs</th>
              <th className="py-2.5 px-3 text-right">Gross</th>
              <th className="py-2.5 px-3 text-right">Fuel + Maint</th>
              <th className="py-2.5 px-3 text-right">True Net</th>
              <th className="py-2.5 px-3 text-right">Net / Hr</th>
              <th className="py-2.5 pl-3 text-right">Verdict</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ordered.map((s) => (
              <tr key={s.shift_id} className="hover:bg-slate-50/80">
                <td className="py-2.5 pr-3">
                  <div className="font-semibold text-slate-900">{s.date}</div>
                  <div className="text-[11px] text-slate-500">{s.shift_slot}</div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-semibold text-slate-900">
                    {s.platform} • {s.zone}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {s.vehicle_type.replace("_", " ")} • {s.trips} trips
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                  {s.km_driven} km / {s.hours_online}h
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums font-medium text-slate-800">
                  ₹{s.gross_payout}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums font-medium text-rose-600">
                  -₹{s.total_cost}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums font-bold text-emerald-700">
                  ₹{s.net_profit}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">
                  ₹{s.net_hourly}/hr
                </td>
                <td className="py-2.5 pl-3 text-right">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${verdictBadge(
                      s.verdict
                    )}`}
                  >
                    {s.verdict.replace("_", " ")}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
