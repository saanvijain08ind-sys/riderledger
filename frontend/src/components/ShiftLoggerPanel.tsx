import { useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  ScanText,
  Sparkles,
  UploadCloud,
  Zap,
} from "lucide-react";
import { analyzeShift, createPresignedUpload, uploadFileToS3 } from "../api";
import type {
  AnalyzeShiftResponse,
  LanguageCode,
  ShiftSlot,
  VehicleType,
} from "../types";

interface ShiftLoggerPanelProps {
  driverId: string;
  lang: LanguageCode;
  onShiftLogged: () => Promise<void>;
}

interface SamplePreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: string;
  platform: string;
  zone: string;
  shift_slot: ShiftSlot;
  vehicle_type: VehicleType;
  km_driven: number;
  gross_payout: number;
  hours_online: number;
  trips: number;
}

const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "swiggy-bandra",
    title: "1. Swiggy Dinner Rush – Bandra",
    subtitle: "₹840 gross • 4 hrs • 16 trips • 22 km (Petrol Bike)",
    badge: "HIGH PROFIT",
    badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
    platform: "Swiggy",
    zone: "Bandra",
    shift_slot: "DINNER",
    vehicle_type: "petrol_bike",
    km_driven: 22,
    gross_payout: 840,
    hours_online: 4,
    trips: 16,
  },
  {
    id: "zomato-malad",
    title: "2. Zomato Afternoon Loss-Trap – Malad Outer",
    subtitle: "₹270 gross • 4 hrs • 6 trips • 45 km (Petrol Bike)",
    badge: "LOSS TRAP",
    badgeColor: "bg-rose-100 text-rose-800 border-rose-200",
    platform: "Zomato",
    zone: "Malad Outer",
    shift_slot: "AFTERNOON",
    vehicle_type: "petrol_bike",
    km_driven: 45,
    gross_payout: 270,
    hours_online: 4,
    trips: 6,
  },
  {
    id: "uber-powai",
    title: "3. Uber Airport Deadhead – Powai",
    subtitle: "₹740 gross • 4 hrs • 4 trips • 48 km (Cab ₹8.5/km)",
    badge: "DEADHEAD",
    badgeColor: "bg-amber-100 text-amber-800 border-amber-200",
    platform: "Uber",
    zone: "Powai",
    shift_slot: "AFTERNOON",
    vehicle_type: "cab",
    km_driven: 48,
    gross_payout: 740,
    hours_online: 4,
    trips: 4,
  },
];

export function ShiftLoggerPanel({
  driverId,
  lang,
  onShiftLogged,
}: ShiftLoggerPanelProps) {
  const isHinglish = lang === "hinglish";

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [platform, setPlatform] = useState("Swiggy");
  const [zone, setZone] = useState("Andheri West");
  const [shiftSlot, setShiftSlot] = useState<ShiftSlot>("DINNER");
  const [vehicleType, setVehicleType] = useState<VehicleType>("petrol_bike");
  const [kmDriven, setKmDriven] = useState("24");

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [stepMessage, setStepMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<AnalyzeShiftResponse | null>(null);

  async function handleSampleClick(preset: SamplePreset) {
    setErrorMsg(null);
    setLastResult(null);
    setBusyAction(preset.id);
    setStepMessage(
      isHinglish
        ? `Analyzing ${preset.platform} shift forensics...`
        : `Running cost forensics for ${preset.platform} (${preset.zone})...`
    );

    try {
      const today = new Date().toISOString().slice(0, 10);
      const uniqueSuffix = Date.now().toString().slice(-4);
      const res = await analyzeShift({
        driver_id: driverId,
        shift_id: `${today}#${preset.shift_slot}#${uniqueSuffix}`,
        date: today,
        platform: preset.platform,
        zone: preset.zone,
        shift_slot: preset.shift_slot,
        vehicle_type: preset.vehicle_type,
        km_driven: preset.km_driven,
        gross_payout: preset.gross_payout,
        hours_online: preset.hours_online,
        trips: preset.trips,
      });
      setLastResult(res);
      setStepMessage(null);
      await onShiftLogged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to analyze shift");
      setStepMessage(null);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleOcrUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg(
        isHinglish
          ? "Pehle ek payout screenshot select karein."
          : "Please choose a payout screenshot image first."
      );
      return;
    }
    const km = Number(kmDriven);
    if (Number.isNaN(km) || km < 0) {
      setErrorMsg("Enter a valid non-negative km driven.");
      return;
    }

    setErrorMsg(null);
    setLastResult(null);
    setBusyAction("ocr-upload");

    try {
      setStepMessage("1/3 Requesting S3 presigned upload URL...");
      const contentType = selectedFile.type || "image/jpeg";
      const presign = await createPresignedUpload({
        driver_id: driverId,
        filename: selectedFile.name,
        content_type: contentType,
      });

      setStepMessage("2/3 Uploading screenshot directly to Amazon S3...");
      await uploadFileToS3(presign.upload_url, selectedFile);

      setStepMessage("3/3 Running Amazon Textract OCR & net-profit forensics...");
      const today = new Date().toISOString().slice(0, 10);
      const uniqueSuffix = Date.now().toString().slice(-4);
      const res = await analyzeShift({
        driver_id: driverId,
        shift_id: `${today}#${shiftSlot}#${uniqueSuffix}`,
        date: today,
        s3_key: presign.s3_key,
        platform,
        zone,
        shift_slot: shiftSlot,
        vehicle_type: vehicleType,
        km_driven: km,
      });

      setLastResult(res);
      setSelectedFile(null);
      setStepMessage(null);
      await onShiftLogged();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "OCR upload failed. Ensure the screenshot clearly shows ₹ payout and hours."
      );
      setStepMessage(null);
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
            <ScanText className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isHinglish
                ? "Scan Payout Screenshot / Shift Log Karein"
                : "Scan Payout / Log Shift"}
            </h2>
            <p className="text-xs text-slate-500">
              {isHinglish
                ? "S3 Presigned Upload + Amazon Textract OCR ya 1-Click Sample Test chalayein"
                : "Live S3 Presigned Upload + Amazon Textract OCR, or 1-Click Sample Payouts"}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
          <Camera className="h-3 w-3" />
          Amazon Textract Ready
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Screenshot Upload -> S3 -> Textract */}
        <form onSubmit={handleOcrUpload} className="space-y-4 lg:col-span-6">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition hover:border-emerald-500 hover:bg-emerald-50/30">
            <UploadCloud className="h-7 w-7 text-slate-500" />
            <span className="mt-2 text-xs font-bold text-slate-800">
              {selectedFile
                ? selectedFile.name
                : isHinglish
                ? "Swiggy / Zomato / Uber / Rapido screenshot upload karein"
                : "Click to upload Swiggy, Zomato, Uber, or Rapido payout screenshot"}
            </span>
            <span className="mt-1 text-[11px] text-slate-500">
              PNG or JPG • Direct S3 upload (1-day auto-expiry) + Textract OCR
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/jpg"
              className="hidden"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Platform
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
              >
                <option value="Swiggy">Swiggy</option>
                <option value="Zomato">Zomato</option>
                <option value="Uber">Uber</option>
                <option value="Rapido">Rapido</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Mumbai Zone
              </label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
              >
                <option value="Andheri West">Andheri West</option>
                <option value="Bandra">Bandra</option>
                <option value="Powai">Powai</option>
                <option value="Malad Outer">Malad Outer</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Shift Slot
              </label>
              <select
                value={shiftSlot}
                onChange={(e) => setShiftSlot(e.target.value as ShiftSlot)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
              >
                <option value="MORNING">MORNING</option>
                <option value="AFTERNOON">AFTERNOON</option>
                <option value="DINNER">DINNER</option>
                <option value="LATE_NIGHT">LATE_NIGHT</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Vehicle
              </label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-emerald-500 focus:outline-none"
              >
                <option value="petrol_bike">Petrol Bike (₹4/km)</option>
                <option value="ev_scooter">EV Scooter (₹1/km)</option>
                <option value="cng_auto">CNG Auto (₹4/km)</option>
                <option value="cab">Cab (₹8.5/km)</option>
              </select>
            </div>

            <div className="col-span-2 sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Distance Driven (km)
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={kmDriven}
                onChange={(e) => setKmDriven(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busyAction !== null}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busyAction === "ocr-upload" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ScanText className="h-4 w-4 text-emerald-400" />
            )}
            {isHinglish
              ? "Upload & Scan with Amazon Textract"
              : "Upload & Analyze with Amazon Textract"}
          </button>
        </form>

        {/* Right: 3 One-Click Sample Payout Buttons */}
        <div className="flex flex-col justify-between lg:col-span-6">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              {isHinglish
                ? "Try Sample Payout (1-Click Live Test)"
                : "Try Sample Payout (1-Click Live Demo)"}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {isHinglish
                ? "Bina screenshot upload kiye turant DynamoDB + Bedrock forensics dekhein"
                : "Submits directly to POST /analyze-shift and refreshes live metrics"}
            </p>

            <div className="mt-3 space-y-2.5">
              {SAMPLE_PRESETS.map((preset) => {
                const isBusy = busyAction === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleSampleClick(preset)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-slate-400 hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {preset.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600">
                        {preset.subtitle}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${preset.badgeColor}`}
                      >
                        {preset.badge}
                      </span>
                      {isBusy && (
                        <Loader2 className="h-4 w-4 animate-spin text-slate-700" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status / Error / Result Feedback */}
          <div className="mt-4 space-y-2">
            {stepMessage && (
              <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-800">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{stepMessage}</span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                {errorMsg}
              </div>
            )}

            {lastResult && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Saved {lastResult.shift.platform} ({lastResult.shift.zone})
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-800 shadow-sm">
                    <Sparkles className="h-3 w-3 text-emerald-600" />
                    {lastResult.shift.verdict}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-slate-700">
                  <div>
                    Gross:{" "}
                    <strong className="tabular-nums">
                      ₹{lastResult.shift.gross_payout}
                    </strong>
                  </div>
                  <div>
                    Fuel+Maint:{" "}
                    <strong className="tabular-nums text-rose-700">
                      -₹{lastResult.shift.total_cost}
                    </strong>
                  </div>
                  <div>
                    Net:{" "}
                    <strong className="tabular-nums text-emerald-700">
                      ₹{lastResult.shift.net_profit} (₹{lastResult.shift.net_hourly}/hr)
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
