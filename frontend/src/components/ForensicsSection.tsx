import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, BarChart3, MapPin } from "lucide-react";
import type { DashboardResponse, LanguageCode, ProfitStatus } from "../types";

interface ForensicsSectionProps {
  data: DashboardResponse;
  lang: LanguageCode;
}

function heatTileClasses(status: ProfitStatus): {
  card: string;
  badge: string;
  rateText: string;
} {
  if (status === "LOSS_TRAP") {
    return {
      card: "border-rose-300 bg-rose-50/90",
      badge: "bg-rose-600 text-white",
      rateText: "text-rose-700",
    };
  }
  if (status === "MODERATE") {
    return {
      card: "border-amber-300 bg-amber-50/80",
      badge: "bg-amber-500 text-slate-950",
      rateText: "text-amber-700",
    };
  }
  return {
    card: "border-emerald-300 bg-emerald-50/80",
    badge: "bg-emerald-600 text-white",
    rateText: "text-emerald-700",
  };
}

export function ForensicsSection({ data, lang }: ForensicsSectionProps) {
  const [chartMode, setChartMode] = useState<"slot" | "shifts">("slot");
  const isHinglish = lang === "hinglish";

  const slotChartData = data.by_slot.map((item) => ({
    name: item.shift_slot.replace("_", " "),
    "Gross Payout": Math.round(item.total_gross),
    "True Net Profit": Math.round(item.total_net),
    avgNetHourly: item.avg_net_hourly,
  }));

  const shiftChartData = data.shifts.slice(-10).map((s) => ({
    name: `${s.date.slice(5)} ${s.shift_slot.slice(0, 3)}`,
    "Gross Payout": Math.round(s.gross_payout),
    "True Net Profit": Math.round(s.net_profit),
    avgNetHourly: s.net_hourly,
  }));

  const chartData = chartMode === "slot" ? slotChartData : shiftChartData;
  const lossTrapSlots = data.by_slot.filter((s) => s.status === "LOSS_TRAP");
  const lossTrapZones = data.by_zone.filter((z) => z.status === "LOSS_TRAP");

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Recharts Grouped Bar Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-slate-700" />
              <h2 className="text-base font-bold text-slate-900">
                {isHinglish
                  ? "Gross Payout vs. Asli Net Profit"
                  : "Gross Payout vs. True Net Profit"}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {isHinglish
                ? "Har slot aur shift mein fuel + maintenance katne ke baad bacha paisa"
                : "Actual take-home remaining after Indian per-km fuel & maintenance"}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setChartMode("slot")}
              className={`rounded-md px-2.5 py-1 transition ${
                chartMode === "slot"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {isHinglish ? "By Slot" : "By Shift Slot"}
            </button>
            <button
              type="button"
              onClick={() => setChartMode("shifts")}
              className={`rounded-md px-2.5 py-1 transition ${
                chartMode === "shifts"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {isHinglish ? "Recent Shifts" : "Recent Shifts"}
            </button>
          </div>
        </div>

        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              barGap={6}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: "#475569" }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#475569" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `₹${v}`}
              />
              <Tooltip
                formatter={(value: number, name: string) => [
                  `₹${Number(value).toLocaleString("en-IN")}`,
                  name,
                ]}
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid #E2E8F0",
                  boxShadow: "0 10px 15px -3px rgba(15, 23, 42, 0.1)",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Bar
                dataKey="Gross Payout"
                fill="#94A3B8"
                radius={[6, 6, 0, 0]}
                maxBarSize={38}
              />
              <Bar
                dataKey="True Net Profit"
                fill="#059669"
                radius={[6, 6, 0, 0]}
                maxBarSize={38}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Right: Shift & Zone Profitability Heatmap */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-rose-600" />
              <h2 className="text-base font-bold text-slate-900">
                {isHinglish
                  ? "Slot & Zone Profit Heatmap"
                  : "Shift & Zone Profitability Heatmap"}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {isHinglish
                ? "Red (< ₹65/hr) nuksan wale slots dikhata hai"
                : "Exposes hidden fuel-burn traps vs. high-yield hubs"}
            </p>
          </div>
        </div>

        {(lossTrapSlots.length > 0 || lossTrapZones.length > 0) && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>
              <strong>{isHinglish ? "Loss Trap Alert:" : "Loss Trap Exposed:"}</strong>{" "}
              {lossTrapSlots.map((s) => `${s.shift_slot} (₹${s.avg_net_hourly}/hr)`).join(", ")}
              {lossTrapZones.length > 0
                ? ` • ${lossTrapZones.map((z) => `${z.zone} (₹${z.avg_net_hourly}/hr)`).join(", ")}`
                : ""}
            </span>
          </div>
        )}

        {/* By Shift Slot */}
        <div className="mt-4">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {isHinglish ? "Time Slots (Net ₹/hr)" : "Time Slots (Net ₹/hr)"}
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {data.by_slot.map((slot) => {
              const cls = heatTileClasses(slot.status);
              return (
                <div
                  key={slot.shift_slot}
                  className={`rounded-xl border p-3 transition ${cls.card}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900">
                      {slot.shift_slot.replace("_", " ")}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${cls.badge}`}
                    >
                      {slot.status === "LOSS_TRAP"
                        ? "TRAP"
                        : slot.status === "MODERATE"
                        ? "MOD"
                        : "HIGH"}
                    </span>
                  </div>
                  <div className={`mt-1.5 tabular-nums text-lg font-extrabold ${cls.rateText}`}>
                    ₹{slot.avg_net_hourly.toFixed(0)}/hr
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    {slot.shifts_count} shifts • Net ₹{Math.round(slot.total_net)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* By Mumbai Zone */}
        <div className="mt-4">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {isHinglish ? "Mumbai Zones (Net ₹/hr)" : "Mumbai Zones (Net ₹/hr)"}
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {data.by_zone.map((zone) => {
              const cls = heatTileClasses(zone.status);
              return (
                <div
                  key={zone.zone}
                  className={`rounded-xl border p-3 transition ${cls.card}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {zone.zone}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${cls.badge}`}
                    >
                      {zone.status === "LOSS_TRAP"
                        ? "TRAP"
                        : zone.status === "MODERATE"
                        ? "MOD"
                        : "HIGH"}
                    </span>
                  </div>
                  <div className={`mt-1.5 tabular-nums text-lg font-extrabold ${cls.rateText}`}>
                    ₹{zone.avg_net_hourly.toFixed(0)}/hr
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    {zone.total_km} km • Cost ₹{Math.round(zone.total_cost)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
