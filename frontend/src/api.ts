import type {
  AnalyzeShiftRequest,
  AnalyzeShiftResponse,
  DashboardResponse,
  LanguageCode,
  PresignResponse,
} from "./types";

const DEFAULT_API_URL =
  "https://isqoofwcqg563xylui5c2nw34u0ohmkc.lambda-url.ap-southeast-2.on.aws";

export const API_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  DEFAULT_API_URL
).replace(/\/+$/, "");

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (data as { error?: string; detail?: string }).error ||
      `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchDashboard(
  driverId: string,
  lang: LanguageCode
): Promise<DashboardResponse> {
  const params = new URLSearchParams({ driver_id: driverId, lang });
  const res = await fetch(`${API_URL}/dashboard?${params.toString()}`, {
    method: "GET",
  });
  return handleJsonResponse<DashboardResponse>(res);
}

export async function createPresignedUpload(params: {
  driver_id: string;
  filename: string;
  content_type: string;
}): Promise<PresignResponse> {
  const res = await fetch(`${API_URL}/presign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return handleJsonResponse<PresignResponse>(res);
}

export async function uploadFileToS3(
  uploadUrl: string,
  file: File
): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type || "image/jpeg",
    },
    body: file,
  });
  if (!res.ok) {
    throw new Error(`S3 upload failed with status ${res.status}`);
  }
}

export async function analyzeShift(
  payload: AnalyzeShiftRequest
): Promise<AnalyzeShiftResponse> {
  const res = await fetch(`${API_URL}/analyze-shift`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJsonResponse<AnalyzeShiftResponse>(res);
}
