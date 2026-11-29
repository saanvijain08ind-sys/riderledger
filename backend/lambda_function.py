"""RiderLedger serverless API Lambda handler (Function URL + S3 + DynamoDB + Textract + Bedrock)."""

from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json
import os
import re
import statistics
from typing import Any
import uuid

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

TABLE_NAME = os.environ.get("TABLE_NAME", "RiderLedgerShifts")
BUCKET_NAME = os.environ.get("BUCKET_NAME", "")
BEDROCK_MODEL_ID = os.environ.get("BEDROCK_MODEL_ID", "apac.amazon.nova-lite-v1:0")

IST = timezone(timedelta(hours=5, minutes=30))

VEHICLE_COSTS: dict[str, dict[str, Any]] = {
    "petrol_bike": {"fuel_per_km": 3.0, "maint_per_km": 1.0, "label": "Petrol Bike"},
    "ev_scooter": {"fuel_per_km": 0.45, "maint_per_km": 0.55, "label": "EV Scooter"},
    "cng_auto": {"fuel_per_km": 2.8, "maint_per_km": 1.2, "label": "CNG Auto"},
    "cab": {"fuel_per_km": 6.5, "maint_per_km": 2.0, "label": "Cab"},
}

SLOT_ORDER = {"MORNING": 0, "AFTERNOON": 1, "DINNER": 2, "LATE_NIGHT": 3}

AWS_REGION = os.environ.get("AWS_REGION", "ap-southeast-2")
dynamodb = boto3.resource("dynamodb", region_name=AWS_REGION)
table = dynamodb.Table(TABLE_NAME)
s3_client = boto3.client(
    "s3",
    region_name=AWS_REGION,
    endpoint_url=f"https://s3.{AWS_REGION}.amazonaws.com",
    config=Config(signature_version="s3v4"),
)
textract_client = boto3.client("textract", region_name=AWS_REGION)
bedrock_client = boto3.client(
    "bedrock-runtime",
    region_name=AWS_REGION,
    config=Config(retries={"max_attempts": 3, "mode": "adaptive"}),
)


class DecimalEncoder(json.JSONEncoder):
    """JSON encoder that converts DynamoDB Decimal values to int or float."""

    def default(self, obj: Any) -> Any:
        if isinstance(obj, Decimal):
            return int(obj) if obj % 1 == 0 else float(obj)
        return super().default(obj)


def _to_native(value: Any) -> Any:
    """Recursively convert Decimal values inside dicts/lists to int/float."""
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, list):
        return [_to_native(v) for v in value]
    if isinstance(value, dict):
        return {k: _to_native(v) for k, v in value.items()}
    return value


def _dec(value: float) -> Decimal:
    """Convert float to DynamoDB-safe Decimal rounded to 2 decimal places."""
    return Decimal(str(round(float(value), 2)))


def _response(status_code: int, payload: dict[str, Any]) -> dict[str, Any]:
    """Build Lambda Function URL JSON response without duplicate CORS headers."""
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(payload, cls=DecimalEncoder),
    }


def _parse_body(event: dict[str, Any]) -> dict[str, Any]:
    """Parse JSON request body from Function URL event."""
    raw_body = event.get("body")
    if not raw_body:
        return {}
    if event.get("isBase64Encoded"):
        raw_body = base64.b64decode(raw_body).decode("utf-8")
    if isinstance(raw_body, dict):
        return raw_body
    try:
        parsed = json.loads(raw_body)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError as exc:
        raise ValueError("Invalid JSON request body") from exc


def _classify_hourly(net_hourly: float) -> str:
    """Flag hourly rate as LOSS_TRAP (<65), MODERATE (65-110), or HIGH_PROFIT (>110)."""
    if net_hourly < 65.0:
        return "LOSS_TRAP"
    if net_hourly <= 110.0:
        return "MODERATE"
    return "HIGH_PROFIT"


def _query_driver_shifts(driver_id: str) -> list[dict[str, Any]]:
    """Query all shifts for a driver_id from DynamoDB with pagination."""
    items: list[dict[str, Any]] = []
    kwargs: dict[str, Any] = {
        "KeyConditionExpression": boto3.dynamodb.conditions.Key("driver_id").eq(driver_id)
    }
    while True:
        resp = table.query(**kwargs)
        items.extend(_to_native(item) for item in resp.get("Items", []))
        last_key = resp.get("LastEvaluatedKey")
        if not last_key:
            break
        kwargs["ExclusiveStartKey"] = last_key

    items.sort(
        key=lambda s: (
            str(s.get("date", "")),
            SLOT_ORDER.get(str(s.get("shift_slot", "")).upper(), 99),
            str(s.get("shift_id", "")),
        )
    )
    return items


def _aggregate_group(shifts: list[dict[str, Any]], key_field: str) -> list[dict[str, Any]]:
    """Compute hourly net profit and status grouped by shift_slot or zone."""
    buckets: dict[str, dict[str, float]] = {}
    for shift in shifts:
        group_name = str(shift.get(key_field) or "UNKNOWN")
        bucket = buckets.setdefault(
            group_name,
            {
                "shifts_count": 0,
                "total_gross": 0.0,
                "total_cost": 0.0,
                "total_net": 0.0,
                "total_hours": 0.0,
                "total_km": 0.0,
                "total_trips": 0,
            },
        )
        bucket["shifts_count"] += 1
        bucket["total_gross"] += float(shift.get("gross_payout", 0))
        bucket["total_cost"] += float(shift.get("total_cost", 0))
        bucket["total_net"] += float(shift.get("net_profit", 0))
        bucket["total_hours"] += float(shift.get("hours_online", 0))
        bucket["total_km"] += float(shift.get("km_driven", 0))
        bucket["total_trips"] += int(shift.get("trips", 0))

    results: list[dict[str, Any]] = []
    for name, b in buckets.items():
        hours = b["total_hours"]
        avg_net_hourly = round(b["total_net"] / hours, 2) if hours > 0 else 0.0
        avg_gross_hourly = round(b["total_gross"] / hours, 2) if hours > 0 else 0.0
        results.append(
            {
                key_field: name,
                "shifts_count": int(b["shifts_count"]),
                "total_gross": round(b["total_gross"], 2),
                "total_cost": round(b["total_cost"], 2),
                "total_net": round(b["total_net"], 2),
                "total_hours": round(hours, 2),
                "total_km": round(b["total_km"], 2),
                "total_trips": int(b["total_trips"]),
                "avg_net_hourly": avg_net_hourly,
                "avg_gross_hourly": avg_gross_hourly,
                "status": _classify_hourly(avg_net_hourly),
            }
        )

    if key_field == "shift_slot":
        results.sort(key=lambda r: SLOT_ORDER.get(r[key_field], 99))
    else:
        results.sort(key=lambda r: r["avg_net_hourly"], reverse=True)
    return results


def _compute_loan_readiness(
    shifts: list[dict[str, Any]],
    total_gross: float,
    total_net: float,
) -> dict[str, Any]:
    """Compute 0-100 Loan-Readiness Score from 4 financial stability factors."""
    if not shifts:
        return {
            "score": 0,
            "tier": "NO_DATA",
            "active_days": 0,
            "projected_monthly_net": 0.0,
            "breakdown": {
                "active_days_score": 0.0,
                "efficiency_score": 0.0,
                "consistency_score": 0.0,
                "projected_income_score": 0.0,
            },
        }

    unique_days = len({str(s.get("date") or str(s.get("shift_id", "")).split("#")[0]) for s in shifts})
    net_to_gross_pct = (total_net / total_gross * 100.0) if total_gross > 0 else 0.0

    # 1. Active days (0-25): 14 active days in period = full 25 pts
    active_days_score = round(min(25.0, (unique_days / 14.0) * 25.0), 1)

    # 2. Net-to-gross efficiency (0-25): 85%+ retained after vehicle costs = full 25 pts
    efficiency_score = round(min(25.0, max(0.0, (net_to_gross_pct / 85.0) * 25.0)), 1)

    # 3. Net income consistency (0-25): lower coefficient of variation across shifts = higher score
    hourly_rates = [float(s.get("net_hourly", 0)) for s in shifts if float(s.get("hours_online", 0)) > 0]
    if len(hourly_rates) >= 2 and statistics.mean(hourly_rates) > 0:
        cv = statistics.stdev(hourly_rates) / statistics.mean(hourly_rates)
        consistency_score = round(max(0.0, min(25.0, 25.0 * (1.0 - min(1.0, cv)))), 1)
    elif len(hourly_rates) == 1 and hourly_rates[0] > 0:
        consistency_score = 15.0
    else:
        consistency_score = 0.0

    # 4. Projected monthly net income (0-25): 26 working days/month, Rs 25,000+ net = full 25 pts
    daily_avg_net = total_net / max(unique_days, 1)
    projected_monthly_net = round(daily_avg_net * 26.0, 2)
    projected_income_score = round(min(25.0, max(0.0, (projected_monthly_net / 25000.0) * 25.0)), 1)

    total_score = int(
        max(0, min(100, round(active_days_score + efficiency_score + consistency_score + projected_income_score)))
    )
    if total_score >= 75:
        tier = "PRIME_ELIGIBLE"
    elif total_score >= 55:
        tier = "NEAR_PRIME"
    else:
        tier = "BUILDING"

    return {
        "score": total_score,
        "tier": tier,
        "active_days": unique_days,
        "projected_monthly_net": projected_monthly_net,
        "breakdown": {
            "active_days_score": active_days_score,
            "efficiency_score": efficiency_score,
            "consistency_score": consistency_score,
            "projected_income_score": projected_income_score,
        },
    }


def _fallback_coaching_tips(
    summary: dict[str, Any],
    by_slot: list[dict[str, Any]],
    by_zone: list[dict[str, Any]],
    lang: str,
) -> list[str]:
    """Generate deterministic rupee-quantified coaching tips when Bedrock is unavailable."""
    if not by_slot or not by_zone:
        if lang == "hinglish":
            return [
                "Apni pehli shift upload karein taaki fuel aur maintenance ke baad asli hourly kamai dikh sake.",
                "Peak dinner slots (7-11 PM) mein high-density hubs par focus karein jahan Rs 150+/hr mil sakta hai.",
                "Daily km track karein taaki dead-mile fuel kharch kam ho aur loan score badhe.",
            ]
        return [
            "Log your first shift to uncover true hourly net profit after fuel and maintenance costs.",
            "Focus on dense dinner hubs (7-11 PM) where net earnings typically exceed Rs 150/hr.",
            "Track daily km closely to cut dead-mile fuel burn and strengthen your loan-readiness score.",
        ]

    best_slot = max(by_slot, key=lambda x: x["avg_net_hourly"])
    worst_slot = min(by_slot, key=lambda x: x["avg_net_hourly"])
    best_zone = max(by_zone, key=lambda x: x["avg_net_hourly"])
    worst_zone = min(by_zone, key=lambda x: x["avg_net_hourly"])

    hourly_gain = round(max(0.0, best_slot["avg_net_hourly"] - worst_slot["avg_net_hourly"]), 0)
    shift_gain_4h = round(hourly_gain * 4.0, 0)
    monthly_shift_uplift = round(shift_gain_4h * 16.0, 0)
    avg_cost_per_shift = round(summary["total_operating_cost"] / max(summary["total_shifts"], 1), 0)

    if lang == "hinglish":
        return [
            f"{worst_zone['zone']} mein {worst_slot['shift_slot']} shifts (sirf Rs {worst_slot['avg_net_hourly']:.0f}/hr net) band karein aur {best_zone['zone']} mein {best_slot['shift_slot']} shifts (Rs {best_slot['avg_net_hourly']:.0f}/hr) pakdein — har 4h shift mein Rs {shift_gain_4h:.0f} extra bachenge.",
            f"Har shift mein fuel aur maintenance par avg Rs {avg_cost_per_shift:.0f} kharch ho raha hai; {worst_zone['zone']} ke lambe empty return trips chhodkar Rs {monthly_shift_uplift:.0f}/mahina tak net profit badhaya ja sakta hai.",
            f"Aapki projected monthly net kamai Rs {summary['projected_monthly_net']:.0f} hai; 14+ active din aur consistent {best_slot['shift_slot']} slots rakhne se NBFC loan approval chances tez honge.",
        ]

    return [
        f"Drop {worst_slot['shift_slot']} shifts in {worst_zone['zone']} (netting just Rs {worst_slot['avg_net_hourly']:.0f}/hr) and shift those hours to {best_slot['shift_slot']} in {best_zone['zone']} (Rs {best_slot['avg_net_hourly']:.0f}/hr) to gain Rs {shift_gain_4h:.0f} per 4-hour shift.",
        f"Operating costs average Rs {avg_cost_per_shift:.0f} per shift; cutting low-density dead-mile runs in {worst_zone['zone']} can add up to Rs {monthly_shift_uplift:.0f}/month in retained net income.",
        f"At Rs {summary['projected_monthly_net']:.0f}/month projected net income, staying active 14+ days in {best_slot['shift_slot']} dense hubs will lift your consistency and loan-readiness score.",
    ]


def _get_bedrock_coaching(
    summary: dict[str, Any],
    by_slot: list[dict[str, Any]],
    by_zone: list[dict[str, Any]],
    lang: str,
) -> tuple[list[str], str]:
    """Call Amazon Bedrock Converse API for 3 short rupee-quantified tips with fallback."""
    if not summary.get("total_shifts"):
        return _fallback_coaching_tips(summary, by_slot, by_zone, lang), "fallback"

    language_instruction = (
        "Write in conversational Hinglish (Hindi+English in Roman/Latin script, e.g., 'Malad Outer mein Afternoon shifts chhod dein')."
        if lang == "hinglish"
        else "Write in clear, crisp Indian English."
    )
    prompt = (
        "You are RiderLedger AI, a financial forensics coach for Indian delivery and cab partners.\n"
        f"{language_instruction}\n"
        "Give exactly 3 short, actionable, rupee-quantified (use Rs or INR numbers from the data) shift coaching tips "
        "based strictly on this driver's metrics:\n"
        f"- Total shifts: {summary['total_shifts']}, Gross: Rs {summary['total_gross_payout']}, "
        f"Fuel+Maint Cost: Rs {summary['total_operating_cost']}, Net Profit: Rs {summary['total_net_profit']}, "
        f"Avg Net/hr: Rs {summary['avg_net_hourly']}, Projected Monthly Net: Rs {summary['projected_monthly_net']}\n"
        f"- By Slot: {json.dumps(by_slot)}\n"
        f"- By Zone: {json.dumps(by_zone)}\n"
        'Return ONLY a valid JSON array of 3 strings, e.g. ["tip 1", "tip 2", "tip 3"]. No markdown fences.'
    )

    try:
        resp = bedrock_client.converse(
            modelId=BEDROCK_MODEL_ID,
            messages=[{"role": "user", "content": [{"text": prompt}]}],
            inferenceConfig={"maxTokens": 350, "temperature": 0.4},
        )
        raw_text = resp["output"]["message"]["content"][0]["text"].strip()
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.IGNORECASE | re.DOTALL).strip()
        match = re.search(r"\[.*\]", cleaned, flags=re.DOTALL)
        if match:
            cleaned = match.group(0)
        tips = json.loads(cleaned)
        if isinstance(tips, list):
            parsed_tips = [str(t).strip() for t in tips if str(t).strip()][:3]
            if len(parsed_tips) == 3:
                return parsed_tips, "bedrock"
    except Exception as exc:
        print(f"Bedrock fallback triggered: {type(exc).__name__}: {exc}")

    return _fallback_coaching_tips(summary, by_slot, by_zone, lang), "fallback"


def _handle_dashboard(params: dict[str, str]) -> dict[str, Any]:
    """Handle GET /dashboard."""
    driver_id = (params.get("driver_id") or "demo_ravi_mumbai").strip()
    lang = (params.get("lang") or "en").strip().lower()
    if lang not in {"en", "hinglish"}:
        lang = "en"

    shifts = _query_driver_shifts(driver_id)
    total_gross = round(sum(float(s.get("gross_payout", 0)) for s in shifts), 2)
    total_fuel = round(sum(float(s.get("fuel_cost", 0)) for s in shifts), 2)
    total_maint = round(sum(float(s.get("maintenance_cost", 0)) for s in shifts), 2)
    total_cost = round(total_fuel + total_maint, 2)
    total_net = round(sum(float(s.get("net_profit", 0)) for s in shifts), 2)
    total_hours = round(sum(float(s.get("hours_online", 0)) for s in shifts), 2)
    total_km = round(sum(float(s.get("km_driven", 0)) for s in shifts), 2)
    total_trips = int(sum(int(s.get("trips", 0)) for s in shifts))

    avg_net_hourly = round(total_net / total_hours, 2) if total_hours > 0 else 0.0
    avg_gross_hourly = round(total_gross / total_hours, 2) if total_hours > 0 else 0.0
    net_to_gross_pct = round((total_net / total_gross) * 100.0, 1) if total_gross > 0 else 0.0

    by_slot = _aggregate_group(shifts, "shift_slot")
    by_zone = _aggregate_group(shifts, "zone")
    loan_readiness = _compute_loan_readiness(shifts, total_gross, total_net)

    summary = {
        "driver_id": driver_id,
        "total_shifts": len(shifts),
        "total_gross_payout": total_gross,
        "total_fuel_cost": total_fuel,
        "total_maintenance_cost": total_maint,
        "total_operating_cost": total_cost,
        "total_net_profit": total_net,
        "total_hours": total_hours,
        "total_km": total_km,
        "total_trips": total_trips,
        "avg_net_hourly": avg_net_hourly,
        "avg_gross_hourly": avg_gross_hourly,
        "net_to_gross_pct": net_to_gross_pct,
        "overall_status": _classify_hourly(avg_net_hourly) if shifts else "NO_DATA",
        "projected_monthly_net": loan_readiness["projected_monthly_net"],
    }

    coaching_tips, coach_source = _get_bedrock_coaching(summary, by_slot, by_zone, lang)

    return _response(
        200,
        {
            "driver_id": driver_id,
            "lang": lang,
            "summary": summary,
            "loan_readiness": loan_readiness,
            "by_slot": by_slot,
            "by_zone": by_zone,
            "coaching_tips": coaching_tips,
            "coach_source": coach_source,
            "shifts": shifts,
        },
    )


def _handle_presign(body: dict[str, Any]) -> dict[str, Any]:
    """Handle POST /presign to generate an S3 PUT presigned URL."""
    if not BUCKET_NAME:
        return _response(500, {"error": "BUCKET_NAME environment variable is not configured"})

    driver_id = re.sub(r"[^a-zA-Z0-9_-]", "_", str(body.get("driver_id") or "anonymous"))
    raw_filename = str(body.get("filename") or "shift_screenshot.jpg")
    safe_filename = re.sub(r"[^a-zA-Z0-9._-]", "_", os.path.basename(raw_filename)) or "shift_screenshot.jpg"
    content_type = str(body.get("content_type") or "image/jpeg")

    s3_key = f"uploads/{driver_id}/{uuid.uuid4().hex}_{safe_filename}"
    upload_url = s3_client.generate_presigned_url(
        "put_object",
        Params={"Bucket": BUCKET_NAME, "Key": s3_key, "ContentType": content_type},
        ExpiresIn=300,
    )
    return _response(
        200,
        {
            "upload_url": upload_url,
            "s3_key": s3_key,
            "content_type": content_type,
            "expires_in": 300,
        },
    )


def _extract_metrics_from_textract(s3_key: str) -> tuple[dict[str, Any], list[str]]:
    """Run Amazon Textract DetectDocumentText on an S3 image and parse gig-app metrics."""
    resp = textract_client.detect_document_text(
        Document={"S3Object": {"Bucket": BUCKET_NAME, "Name": s3_key}}
    )
    lines = [
        block["Text"].strip()
        for block in resp.get("Blocks", [])
        if block.get("BlockType") == "LINE" and block.get("Text")
    ]
    joined = "\n".join(lines)

    # Extract gross payout (look for currency symbols or payout keywords)
    gross_payout: float | None = None
    payout_patterns = [
        r"(?:total\s*earnings?|payout|earned|earnings?|net\s*fare|total\s*fare|fare)\D{0,15}(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)",
        r"(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)",
    ]
    for pattern in payout_patterns:
        matches = re.findall(pattern, joined, flags=re.IGNORECASE)
        if matches:
            candidates = [float(m.replace(",", "")) for m in matches if float(m.replace(",", "")) > 0]
            if candidates:
                gross_payout = max(candidates)
                break

    # Extract hours online (e.g. "4h 30m", "4.5 hrs", "Online: 5 hrs")
    hours_online: float | None = None
    hm_match = re.search(r"(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\s*(\d+)\s*m", joined, flags=re.IGNORECASE)
    if hm_match:
        hours_online = round(float(hm_match.group(1)) + float(hm_match.group(2)) / 60.0, 2)
    else:
        hr_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr)\b", joined, flags=re.IGNORECASE)
        if hr_match:
            hours_online = round(float(hr_match.group(1)), 2)

    # Extract trips / orders / rides
    trips: int | None = None
    trip_patterns = [
        r"(\d+)\s*(?:trips?|orders?|deliveries|rides?)\b",
        r"(?:trips?|orders?|deliveries|rides?)\D{0,10}(\d+)",
    ]
    for pattern in trip_patterns:
        t_match = re.search(pattern, joined, flags=re.IGNORECASE)
        if t_match:
            trips = int(t_match.group(1))
            break

    return {
        "gross_payout": gross_payout,
        "hours_online": hours_online,
        "trips": trips,
    }, lines


def _handle_analyze_shift(body: dict[str, Any]) -> dict[str, Any]:
    """Handle POST /analyze-shift for OCR or direct numeric entries."""
    driver_id = str(body.get("driver_id") or "").strip()
    platform = str(body.get("platform") or "").strip()
    zone = str(body.get("zone") or "").strip()
    shift_slot = str(body.get("shift_slot") or "").strip().upper()
    vehicle_type = str(body.get("vehicle_type") or "").strip().lower()

    if not driver_id or not platform or not zone or not shift_slot or not vehicle_type:
        return _response(
            400,
            {"error": "Missing required fields: driver_id, platform, zone, shift_slot, vehicle_type"},
        )
    if vehicle_type not in VEHICLE_COSTS:
        return _response(
            400,
            {"error": f"Unsupported vehicle_type '{vehicle_type}'. Must be one of: {list(VEHICLE_COSTS.keys())}"},
        )

    try:
        km_driven = float(body["km_driven"])
    except (KeyError, TypeError, ValueError):
        return _response(400, {"error": "Valid numeric km_driven is required"})

    if km_driven < 0:
        return _response(400, {"error": "km_driven cannot be negative"})

    ocr_info: dict[str, Any] | None = None
    source = "manual"
    s3_key = body.get("s3_key")

    gross_payout = body.get("gross_payout")
    hours_online = body.get("hours_online")
    trips = body.get("trips")

    if s3_key:
        if not BUCKET_NAME:
            return _response(500, {"error": "BUCKET_NAME environment variable is not configured"})
        extracted, ocr_lines = _extract_metrics_from_textract(str(s3_key))
        source = "ocr"
        ocr_info = {"s3_key": str(s3_key), "extracted": extracted, "raw_lines": ocr_lines[:25]}
        if gross_payout is None:
            gross_payout = extracted.get("gross_payout")
        if hours_online is None:
            hours_online = extracted.get("hours_online")
        if trips is None:
            trips = extracted.get("trips")

    if gross_payout is None or hours_online is None:
        return _response(
            422 if s3_key else 400,
            {
                "error": "Could not determine gross_payout and hours_online",
                "ocr_info": ocr_info,
            },
        )

    try:
        gross_val = float(gross_payout)
        hours_val = float(hours_online)
        trips_val = int(trips) if trips is not None else 0
    except (TypeError, ValueError):
        return _response(400, {"error": "gross_payout, hours_online, and trips must be numeric"})

    if hours_val <= 0 or gross_val < 0 or trips_val < 0:
        return _response(400, {"error": "hours_online must be > 0 and gross_payout/trips >= 0"})

    rates = VEHICLE_COSTS[vehicle_type]
    fuel_cost = round(km_driven * rates["fuel_per_km"], 2)
    maint_cost = round(km_driven * rates["maint_per_km"], 2)
    total_cost = round(fuel_cost + maint_cost, 2)
    net_profit = round(gross_val - total_cost, 2)
    net_hourly = round(net_profit / hours_val, 2)
    gross_hourly = round(gross_val / hours_val, 2)
    efficiency_pct = round((net_profit / gross_val) * 100.0, 1) if gross_val > 0 else 0.0
    verdict = _classify_hourly(net_hourly)

    now_ist = datetime.now(IST)
    shift_date = str(body.get("date") or now_ist.strftime("%Y-%m-%d"))
    shift_id = str(body.get("shift_id") or f"{shift_date}#{shift_slot}")

    item = {
        "driver_id": driver_id,
        "shift_id": shift_id,
        "date": shift_date,
        "shift_slot": shift_slot,
        "zone": zone,
        "platform": platform,
        "vehicle_type": vehicle_type,
        "hours_online": _dec(hours_val),
        "km_driven": _dec(km_driven),
        "trips": trips_val,
        "gross_payout": _dec(gross_val),
        "fuel_cost": _dec(fuel_cost),
        "maintenance_cost": _dec(maint_cost),
        "total_cost": _dec(total_cost),
        "net_profit": _dec(net_profit),
        "net_hourly": _dec(net_hourly),
        "gross_hourly": _dec(gross_hourly),
        "efficiency_pct": Decimal(str(efficiency_pct)),
        "verdict": verdict,
        "source": source,
        "created_at": now_ist.isoformat(timespec="seconds"),
    }
    if s3_key:
        item["s3_key"] = str(s3_key)

    table.put_item(Item=item)

    payload: dict[str, Any] = {
        "status": "saved",
        "shift": _to_native(item),
        "cost_breakdown": {
            "vehicle_type": vehicle_type,
            "vehicle_label": rates["label"],
            "km_driven": round(km_driven, 2),
            "fuel_rate_per_km": rates["fuel_per_km"],
            "maint_rate_per_km": rates["maint_per_km"],
            "fuel_cost": fuel_cost,
            "maintenance_cost": maint_cost,
            "total_cost": total_cost,
        },
    }
    if ocr_info is not None:
        payload["ocr"] = ocr_info

    return _response(200, payload)


def lambda_handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """AWS Lambda Function URL entrypoint."""
    http_ctx = event.get("requestContext", {}).get("http", {})
    method = (http_ctx.get("method") or event.get("httpMethod") or "GET").upper()
    raw_path = event.get("rawPath") or event.get("path") or "/"
    path = raw_path.rstrip("/") or "/"

    if method == "OPTIONS":
        return {"statusCode": 204, "body": ""}

    try:
        if method == "GET" and path == "/dashboard":
            params = event.get("queryStringParameters") or {}
            return _handle_dashboard(params)

        if method == "POST" and path == "/presign":
            body = _parse_body(event)
            return _handle_presign(body)

        if method == "POST" and path == "/analyze-shift":
            body = _parse_body(event)
            return _handle_analyze_shift(body)

        return _response(404, {"error": f"Route not found: {method} {path}"})
    except ValueError as exc:
        return _response(400, {"error": str(exc)})
    except ClientError as exc:
        return _response(502, {"error": "AWS service error", "detail": str(exc)})
    except Exception as exc:
        return _response(500, {"error": "Internal server error", "detail": str(exc)})
