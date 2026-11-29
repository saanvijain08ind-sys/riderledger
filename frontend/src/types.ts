export type ProfitStatus = "LOSS_TRAP" | "MODERATE" | "HIGH_PROFIT" | "NO_DATA";
export type LanguageCode = "en" | "hinglish";
export type VehicleType = "petrol_bike" | "ev_scooter" | "cng_auto" | "cab";
export type ShiftSlot = "MORNING" | "AFTERNOON" | "DINNER" | "LATE_NIGHT";

export interface DashboardSummary {
  driver_id: string;
  total_shifts: number;
  total_gross_payout: number;
  total_fuel_cost: number;
  total_maintenance_cost: number;
  total_operating_cost: number;
  total_net_profit: number;
  total_hours: number;
  total_km: number;
  total_trips: number;
  avg_net_hourly: number;
  avg_gross_hourly: number;
  net_to_gross_pct: number;
  overall_status: ProfitStatus;
  projected_monthly_net: number;
}

export interface LoanReadiness {
  score: number;
  tier: "PRIME_ELIGIBLE" | "NEAR_PRIME" | "BUILDING" | "NO_DATA";
  active_days: number;
  projected_monthly_net: number;
  breakdown: {
    active_days_score: number;
    efficiency_score: number;
    consistency_score: number;
    projected_income_score: number;
  };
}

export interface SlotAggregate {
  shift_slot: ShiftSlot | string;
  shifts_count: number;
  total_gross: number;
  total_cost: number;
  total_net: number;
  total_hours: number;
  total_km: number;
  total_trips: number;
  avg_net_hourly: number;
  avg_gross_hourly: number;
  status: ProfitStatus;
}

export interface ZoneAggregate {
  zone: string;
  shifts_count: number;
  total_gross: number;
  total_cost: number;
  total_net: number;
  total_hours: number;
  total_km: number;
  total_trips: number;
  avg_net_hourly: number;
  avg_gross_hourly: number;
  status: ProfitStatus;
}

export interface ShiftItem {
  driver_id: string;
  shift_id: string;
  date: string;
  shift_slot: ShiftSlot | string;
  zone: string;
  platform: string;
  vehicle_type: VehicleType | string;
  hours_online: number;
  km_driven: number;
  trips: number;
  gross_payout: number;
  fuel_cost: number;
  maintenance_cost: number;
  total_cost: number;
  net_profit: number;
  net_hourly: number;
  gross_hourly: number;
  efficiency_pct: number;
  verdict: ProfitStatus;
  source: string;
  created_at: string;
  s3_key?: string;
}

export interface DashboardResponse {
  driver_id: string;
  lang: LanguageCode;
  summary: DashboardSummary;
  loan_readiness: LoanReadiness;
  by_slot: SlotAggregate[];
  by_zone: ZoneAggregate[];
  coaching_tips: string[];
  coach_source: "bedrock" | "fallback";
  shifts: ShiftItem[];
}

export interface PresignResponse {
  upload_url: string;
  s3_key: string;
  content_type: string;
  expires_in: number;
}

export interface AnalyzeShiftRequest {
  driver_id: string;
  platform: string;
  zone: string;
  shift_slot: ShiftSlot;
  vehicle_type: VehicleType;
  km_driven: number;
  s3_key?: string;
  gross_payout?: number;
  hours_online?: number;
  trips?: number;
  date?: string;
  shift_id?: string;
}

export interface AnalyzeShiftResponse {
  status: string;
  shift: ShiftItem;
  cost_breakdown: {
    vehicle_type: string;
    vehicle_label: string;
    km_driven: number;
    fuel_rate_per_km: number;
    maint_rate_per_km: number;
    fuel_cost: number;
    maintenance_cost: number;
    total_cost: number;
  };
  ocr?: {
    s3_key: string;
    extracted: {
      gross_payout: number | null;
      hours_online: number | null;
      trips: number | null;
    };
    raw_lines: string[];
  };
}
