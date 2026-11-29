"""Seed 14 realistic Mumbai gig-worker shifts into RiderLedgerShifts DynamoDB table."""

from __future__ import annotations

import argparse
from decimal import Decimal
import sys
import boto3
from botocore.exceptions import ClientError

TABLE_NAME = "RiderLedgerShifts"
DRIVER_ID = "demo_ravi_mumbai"

VEHICLE_COSTS = {
    "petrol_bike": {"fuel_per_km": 3.0, "maint_per_km": 1.0},
    "ev_scooter": {"fuel_per_km": 0.45, "maint_per_km": 0.55},
    "cng_auto": {"fuel_per_km": 2.8, "maint_per_km": 1.2},
    "cab": {"fuel_per_km": 6.5, "maint_per_km": 2.0},
}

RAW_SHIFTS = [
    {
        "date": "2026-11-18",
        "shift_slot": "AFTERNOON",
        "zone": "Malad Outer",
        "platform": "Swiggy",
        "vehicle_type": "petrol_bike",
        "hours_online": 4.0,
        "km_driven": 44.0,
        "trips": 7,
        "gross_payout": 296.0,
    },
    {
        "date": "2026-11-18",
        "shift_slot": "DINNER",
        "zone": "Andheri West",
        "platform": "Swiggy",
        "vehicle_type": "petrol_bike",
        "hours_online": 4.0,
        "km_driven": 24.0,
        "trips": 14,
        "gross_payout": 780.0,
    },
    {
        "date": "2026-11-19",
        "shift_slot": "MORNING",
        "zone": "Andheri West",
        "platform": "Uber",
        "vehicle_type": "petrol_bike",
        "hours_online": 3.5,
        "km_driven": 28.0,
        "trips": 9,
        "gross_payout": 430.0,
    },
    {
        "date": "2026-11-20",
        "shift_slot": "DINNER",
        "zone": "Bandra",
        "platform": "Zomato",
        "vehicle_type": "petrol_bike",
        "hours_online": 4.5,
        "km_driven": 26.0,
        "trips": 16,
        "gross_payout": 860.0,
    },
    {
        "date": "2026-11-20",
        "shift_slot": "LATE_NIGHT",
        "zone": "Bandra",
        "platform": "Uber",
        "vehicle_type": "petrol_bike",
        "hours_online": 3.0,
        "km_driven": 26.0,
        "trips": 7,
        "gross_payout": 518.0,
    },
    {
        "date": "2026-11-21",
        "shift_slot": "AFTERNOON",
        "zone": "Malad Outer",
        "platform": "Zomato",
        "vehicle_type": "petrol_bike",
        "hours_online": 3.5,
        "km_driven": 40.0,
        "trips": 6,
        "gross_payout": 255.0,
    },
    {
        "date": "2026-11-22",
        "shift_slot": "DINNER",
        "zone": "Powai",
        "platform": "Swiggy",
        "vehicle_type": "petrol_bike",
        "hours_online": 4.0,
        "km_driven": 22.0,
        "trips": 13,
        "gross_payout": 748.0,
    },
    {
        "date": "2026-11-23",
        "shift_slot": "MORNING",
        "zone": "Powai",
        "platform": "Rapido",
        "vehicle_type": "petrol_bike",
        "hours_online": 3.0,
        "km_driven": 25.0,
        "trips": 8,
        "gross_payout": 365.0,
    },
    {
        "date": "2026-11-24",
        "shift_slot": "AFTERNOON",
        "zone": "Malad Outer",
        "platform": "Rapido",
        "vehicle_type": "petrol_bike",
        "hours_online": 4.0,
        "km_driven": 48.0,
        "trips": 8,
        "gross_payout": 288.0,
    },
    {
        "date": "2026-11-25",
        "shift_slot": "DINNER",
        "zone": "Andheri West",
        "platform": "Zomato",
        "vehicle_type": "petrol_bike",
        "hours_online": 4.0,
        "km_driven": 21.0,
        "trips": 15,
        "gross_payout": 804.0,
    },
    {
        "date": "2026-11-26",
        "shift_slot": "MORNING",
        "zone": "Bandra",
        "platform": "Zomato",
        "vehicle_type": "petrol_bike",
        "hours_online": 3.5,
        "km_driven": 24.0,
        "trips": 10,
        "gross_payout": 446.0,
    },
    {
        "date": "2026-11-27",
        "shift_slot": "AFTERNOON",
        "zone": "Malad Outer",
        "platform": "Uber",
        "vehicle_type": "petrol_bike",
        "hours_online": 3.5,
        "km_driven": 36.0,
        "trips": 5,
        "gross_payout": 270.0,
    },
    {
        "date": "2026-11-28",
        "shift_slot": "DINNER",
        "zone": "Bandra",
        "platform": "Swiggy",
        "vehicle_type": "petrol_bike",
        "hours_online": 4.5,
        "km_driven": 25.0,
        "trips": 17,
        "gross_payout": 885.0,
    },
    {
        "date": "2026-11-29",
        "shift_slot": "LATE_NIGHT",
        "zone": "Andheri West",
        "platform": "Zomato",
        "vehicle_type": "petrol_bike",
        "hours_online": 3.0,
        "km_driven": 22.0,
        "trips": 9,
        "gross_payout": 460.0,
    },
]


def classify_hourly(net_hourly: float) -> str:
    """Classify hourly net profit rate."""
    if net_hourly < 65.0:
        return "LOSS_TRAP"
    if net_hourly <= 110.0:
        return "MODERATE"
    return "HIGH_PROFIT"


def dec(value: float) -> Decimal:
    """Convert numeric value to DynamoDB-safe Decimal."""
    return Decimal(str(round(value, 2)))


def build_shift_item(raw: dict) -> dict:
    """Compute operating costs, net profit, and return DynamoDB item."""
    rates = VEHICLE_COSTS[raw["vehicle_type"]]
    fuel_cost = round(raw["km_driven"] * rates["fuel_per_km"], 2)
    maint_cost = round(raw["km_driven"] * rates["maint_per_km"], 2)
    total_cost = round(fuel_cost + maint_cost, 2)
    net_profit = round(raw["gross_payout"] - total_cost, 2)
    net_hourly = round(net_profit / raw["hours_online"], 2)
    gross_hourly = round(raw["gross_payout"] / raw["hours_online"], 2)
    efficiency_pct = round((net_profit / raw["gross_payout"]) * 100.0, 1)

    return {
        "driver_id": DRIVER_ID,
        "shift_id": f"{raw['date']}#{raw['shift_slot']}",
        "date": raw["date"],
        "shift_slot": raw["shift_slot"],
        "zone": raw["zone"],
        "platform": raw["platform"],
        "vehicle_type": raw["vehicle_type"],
        "hours_online": dec(raw["hours_online"]),
        "km_driven": dec(raw["km_driven"]),
        "trips": int(raw["trips"]),
        "gross_payout": dec(raw["gross_payout"]),
        "fuel_cost": dec(fuel_cost),
        "maintenance_cost": dec(maint_cost),
        "total_cost": dec(total_cost),
        "net_profit": dec(net_profit),
        "net_hourly": dec(net_hourly),
        "gross_hourly": dec(gross_hourly),
        "efficiency_pct": Decimal(str(efficiency_pct)),
        "verdict": classify_hourly(net_hourly),
        "source": "seed",
        "created_at": f"{raw['date']}T23:55:00+05:30",
    }


def seed_shifts(profile: str, region: str, table_name: str) -> int:
    """Write all demo shifts to DynamoDB using batch_writer."""
    session = boto3.Session(profile_name=profile, region_name=region)
    dynamodb = session.resource("dynamodb")
    table = dynamodb.Table(table_name)

    items = [build_shift_item(row) for row in RAW_SHIFTS]
    with table.batch_writer() as batch:
        for item in items:
            batch.put_item(Item=item)

    print(f"Seeded {len(items)} shifts for driver_id={DRIVER_ID} into {table_name} ({region}).")
    return len(items)


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed RiderLedger demo shifts")
    parser.add_argument("--profile", default="default", help="AWS CLI profile name")
    parser.add_argument("--region", default="ap-southeast-2", help="AWS region")
    parser.add_argument("--table", default=TABLE_NAME, help="DynamoDB table name")
    args = parser.parse_args()

    try:
        seed_shifts(args.profile, args.region, args.table)
        return 0
    except ClientError as exc:
        print(f"AWS error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
