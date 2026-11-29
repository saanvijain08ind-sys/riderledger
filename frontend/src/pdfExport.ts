import { jsPDF } from "jspdf";
import type { DashboardResponse } from "./types";

function formatInr(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function exportLoanReadinessPdf(data: DashboardResponse): void {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const { summary, loan_readiness, by_slot, coaching_tips } = data;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("RiderLedger", 16, 15);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text(
    "Verified Gig-Worker Net-Income & Credit-Readiness Statement",
    16,
    22
  );

  doc.setFontSize(8.5);
  doc.text(
    `Generated: ${new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })} | Region: ap-southeast-2`,
    16,
    28
  );

  // Loan Readiness Pill on Header Right
  doc.setFillColor(5, 150, 105);
  doc.roundedRect(pageWidth - 58, 8, 42, 18, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`${loan_readiness.score}/100`, pageWidth - 37, 17, {
    align: "center",
  });
  doc.setFontSize(7.5);
  doc.text(loan_readiness.tier.replace("_", " "), pageWidth - 37, 23, {
    align: "center",
  });

  // Driver Profile Box
  let y = 44;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(16, y, pageWidth - 32, 22, 2, 2, "FD");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Partner Profile", 21, y + 8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Driver: Ravi Kumar (${summary.driver_id})   |   City: Mumbai   |   Primary Vehicle: Petrol Bike`,
    21,
    y + 16
  );

  // Gross vs Net Breakdown Section
  y += 30;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text("Verified Earnings & Operating Expense Forensics", 16, y);

  y += 5;
  const rows: Array<[string, string]> = [
    ["Total Shifts Logged", `${summary.total_shifts} shifts (${summary.total_trips} trips, ${summary.total_hours} hrs)`],
    ["Active Working Days", `${loan_readiness.active_days} days`],
    ["Total Distance Logged", `${summary.total_km} km`],
    ["Gross Platform Payouts", formatInr(summary.total_gross_payout)],
    ["Deducted Fuel Expense", `- ${formatInr(summary.total_fuel_cost)}`],
    ["Deducted Maintenance Reserve", `- ${formatInr(summary.total_maintenance_cost)}`],
    ["True Net Profit (Take-Home)", formatInr(summary.total_net_profit)],
    ["Net Retention Efficiency", `${summary.net_to_gross_pct}% of gross retained`],
    ["Real Net Hourly Wage", `${formatInr(summary.avg_net_hourly)} / hr`],
    ["Projected Monthly Net Income (26d)", formatInr(loan_readiness.projected_monthly_net)],
  ];

  doc.setFontSize(9.5);
  rows.forEach(([label, val], idx) => {
    const rowY = y + idx * 8;
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(16, rowY, pageWidth - 32, 8, "F");
    }
    doc.setFont("helvetica", idx === 6 || idx === 9 ? "bold" : "normal");
    doc.setTextColor(51, 65, 85);
    doc.text(label, 20, rowY + 5.5);

    if (idx === 6 || idx === 9) {
      doc.setTextColor(5, 150, 105);
    } else if (idx === 4 || idx === 5) {
      doc.setTextColor(190, 18, 60);
    } else {
      doc.setTextColor(15, 23, 42);
    }
    doc.text(val, pageWidth - 20, rowY + 5.5, { align: "right" });
  });

  // Loan-Readiness Score Breakdown
  y += rows.length * 8 + 10;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text("NBFC / Lender Credit-Readiness Score Breakdown (0-100)", 16, y);

  y += 5;
  const b = loan_readiness.breakdown;
  const scoreItems: Array<[string, string]> = [
    ["1. Active Days Consistency (max 25)", `${b.active_days_score} / 25`],
    ["2. Net-to-Gross Cost Efficiency (max 25)", `${b.efficiency_score} / 25`],
    ["3. Shift Income Stability (max 25)", `${b.consistency_score} / 25`],
    ["4. Projected Monthly Net Capacity (max 25)", `${b.projected_income_score} / 25`],
  ];

  doc.setFontSize(9);
  scoreItems.forEach(([label, val], idx) => {
    const rowY = y + idx * 7.5;
    doc.setDrawColor(226, 232, 240);
    doc.line(16, rowY + 7.5, pageWidth - 16, rowY + 7.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 65, 85);
    doc.text(label, 20, rowY + 5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(val, pageWidth - 20, rowY + 5, { align: "right" });
  });

  // Slot Efficiency Summary
  y += scoreItems.length * 7.5 + 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text("Shift Slot Unit Economics", 16, y);

  y += 5;
  doc.setFontSize(8.5);
  by_slot.forEach((slot, idx) => {
    const rowY = y + idx * 7;
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(slot.shift_slot, 20, rowY + 4.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${slot.shifts_count} shifts | ${slot.total_hours} hrs | Net: ${formatInr(slot.total_net)} (${formatInr(slot.avg_net_hourly)}/hr) [${slot.status}]`,
      60,
      rowY + 4.5
    );
  });

  // AI Optimization Notes (compact)
  if (coaching_tips.length > 0 && y + by_slot.length * 7 + 30 < 280) {
    y += by_slot.length * 7 + 9;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text("AI Cashflow Optimization Notes (Amazon Bedrock Nova Lite)", 16, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    coaching_tips.slice(0, 2).forEach((tip) => {
      const wrapped = doc.splitTextToSize(`- ${tip}`, pageWidth - 34);
      doc.text(wrapped, 18, y);
      y += wrapped.length * 4.2 + 1.5;
    });
  }

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    "Verified by RiderLedger Forensics Engine | Powered by AWS Lambda, DynamoDB, Textract & Bedrock",
    pageWidth / 2,
    288,
    { align: "center" }
  );

  doc.save(`RiderLedger_${summary.driver_id}_Loan_Statement.pdf`);
}
