import { useState } from "react";

// ─── CMS ELECTION PERIOD LOGIC ────────────────────────────────────────────────
// Sources: CMS Medicare Managed Care Manual Ch.2, 42 CFR 422.62, 423.38

const TODAY = new Date("2026-03-05");

function fmt(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function addMonths(date, n) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + n);
  return d;
}
function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}
function daysLeft(date) {
  return Math.ceil((new Date(date) - TODAY) / 86400000);
}
function firstOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}
function firstOfNextMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 1);
}

// Effective date per CMS rules for each period
function calcEffectiveDate(type, receivedDate, extra) {
  const rec = receivedDate ? new Date(receivedDate) : TODAY;
  switch (type) {
    case "IEP": {
      const bday = extra.bday65;
      if (rec <= bday) return new Date(bday.getFullYear(), bday.getMonth(), 1);
      return firstOfNextMonth(rec);
    }
    case "ICEP":
      return firstOfMonth(extra.partBStart || rec);
    case "GEP":
      return new Date(rec.getFullYear(), 6, 1);
    case "OEP":
    case "OEPI":
      return firstOfNextMonth(rec);
    case "AEP":
      return new Date(rec.getFullYear() + 1, 0, 1);
    case "SEPV":
      return firstOfNextMonth(rec);
    case "SEPU":
      return extra.coverageEnd ? firstOfNextMonth(new Date(extra.coverageEnd)) : firstOfNextMonth(rec);
    case "SEPS":
      return firstOfNextMonth(rec);
    case "SEPW":
      return firstOfNextMonth(rec);
    case "SEPP":
      return firstOfNextMonth(rec);
    case "SEPNE":
      return extra.partBStart ? new Date(extra.partBStart) : firstOfNextMonth(rec);
    case "SEPPACE":
      return firstOfNextMonth(rec);
    case "SEPCR":
      return extra.planTermDate ? new Date(extra.planTermDate) : firstOfNextMonth(rec);
    default:
      return firstOfNextMonth(rec);
  }
}

// ─── MAIN CALC ─────────────────────────────────────────────────────────────────
function calcAllPeriods(m) {
  const results = [];
  const dob = m.dob ? new Date(m.dob) : null;

  // ── IEP
  if (dob) {
    const bday65 = new Date(dob.getFullYear() + 65, dob.getMonth(), dob.getDate());
    const iepStart = addMonths(bday65, -3);
    const iepEnd = addMonths(bday65, 3);
    const inIEP = TODAY >= iepStart && TODAY <= iepEnd;
    const upcoming = TODAY < iepStart && daysLeft(iepStart) <= 180;
    if (inIEP || upcoming) {
      const effDate = calcEffectiveDate("IEP", m.appReceived, { bday65 });
      const dl = inIEP ? daysLeft(iepEnd) : null;
      results.push({
        code: "IEP", name: "Initial Enrollment Period",
        priority: 1, color: inIEP ? "green" : "blue",
        status: inIEP ? "ACTIVE" : "UPCOMING",
        cfr: "42 CFR §422.62(a)(1) / §407.20",
        effectiveDate: fmt(effDate), daysRemaining: dl,
        rows: [
          { key: "65th Birthday", val: fmt(bday65), cls: "highlight" },
          { key: "Window", val: `${fmt(iepStart)} – ${fmt(iepEnd)}`, cls: "" },
          { key: "Deadline", val: fmt(iepEnd), cls: inIEP && dl < 30 ? "urgent" : "ok" },
          { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
          { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        ],
        action: "FILE CMS-40B (Part B) / CMS-18-F-5 (Part A)\nEnroll in or before birth month for earliest coverage",
        forms: ["CMS-40B", "CMS-18-F-5"], penalty: false,
      });
    }
  }

  // ── ICEP
  if (m.partBStart) {
    const partBDate = new Date(m.partBStart);
    const icepStart = addMonths(partBDate, -3);
    const icepEnd = addMonths(partBDate, 3);
    if (TODAY >= icepStart && TODAY <= icepEnd) {
      const effDate = calcEffectiveDate("ICEP", m.appReceived, { partBStart: partBDate });
      results.push({
        code: "ICEP", name: "Initial Coverage Election Period",
        priority: 2, color: "green", status: "ACTIVE",
        cfr: "42 CFR §422.62(a)(3)",
        effectiveDate: fmt(effDate), daysRemaining: daysLeft(icepEnd),
        rows: [
          { key: "Part B Start", val: fmt(partBDate), cls: "highlight" },
          { key: "Window", val: `${fmt(icepStart)} – ${fmt(icepEnd)}`, cls: "" },
          { key: "Deadline", val: fmt(icepEnd), cls: daysLeft(icepEnd) < 30 ? "urgent" : "ok" },
          { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
          { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        ],
        action: "FILE MA enrollment form with chosen plan\nMust have Medicare Part A & B to elect MA plan",
        forms: ["MA Enrollment Form"], penalty: false,
      });
    }
  }

  // ── OEP (Jan 1–Mar 31)
  const oepStart = new Date(TODAY.getFullYear(), 0, 1);
  const oepEnd = new Date(TODAY.getFullYear(), 2, 31);
  if (TODAY >= oepStart && TODAY <= oepEnd) {
    const effDate = calcEffectiveDate("OEP", m.appReceived, {});
    results.push({
      code: "OEP", name: "Open Enrollment Period (MA)",
      priority: 3, color: "green", status: "ACTIVE",
      cfr: "42 CFR §422.62(a)(2)",
      effectiveDate: fmt(effDate), daysRemaining: daysLeft(oepEnd),
      rows: [
        { key: "Eligibility", val: "Currently enrolled in MA plan", cls: "" },
        { key: "Window", val: `Jan 1 – Mar 31, ${TODAY.getFullYear()}`, cls: "" },
        { key: "Deadline", val: fmt(oepEnd), cls: daysLeft(oepEnd) < 14 ? "urgent" : "ok" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        { key: "Permitted Change", val: "Switch MA plan OR return to Orig. Medicare", cls: "" },
      ],
      action: "One switch allowed. FILE MA enrollment/disenrollment form\nCannot add Part D unless returning to Original Medicare",
      forms: ["MA Enrollment Form", "MA Disenrollment Form"], penalty: false,
    });
  }

  // ── OEPI (Institutionalized)
  if (m.institutionalized) {
    const effDate = calcEffectiveDate("OEPI", m.appReceived, {});
    results.push({
      code: "OEPI", name: "OEP – Institutionalized (OEPI)",
      priority: 4, color: "green", status: "ACTIVE",
      cfr: "42 CFR §422.62(b)(1)",
      effectiveDate: fmt(effDate), daysRemaining: null,
      rows: [
        { key: "Qualifier", val: "Residing in SNF / LTC / Hospital", cls: "highlight" },
        { key: "Window", val: "Continuous — monthly enrollment", cls: "ok" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        { key: "Frequency", val: "Monthly enrollment changes permitted", cls: "" },
      ],
      action: "FILE MA enrollment form any month while institutionalized\nApplies to SNF, LTC, psychiatric hospital, ICF-MR residents",
      forms: ["MA Enrollment Form"], penalty: false,
    });
  }

  // ── SEPU (Employer/Union)
  if (m.employerCoverageEnd) {
    const endDate = new Date(m.employerCoverageEnd);
    const sepuEnd = addMonths(endDate, 8);
    const monthsDiff = (TODAY.getFullYear() - endDate.getFullYear()) * 12 + (TODAY.getMonth() - endDate.getMonth());
    if (monthsDiff >= 0 && TODAY <= sepuEnd) {
      const effDate = calcEffectiveDate("SEPU", m.appReceived, { coverageEnd: m.employerCoverageEnd });
      const dl = daysLeft(sepuEnd);
      results.push({
        code: "SEPU", name: "SEP – Employer / Union Coverage Loss",
        priority: 5, color: dl < 30 ? "red" : "green", status: "ACTIVE",
        cfr: "42 CFR §422.62(b)(3) / §423.38(c)(2)",
        effectiveDate: fmt(effDate), daysRemaining: dl,
        rows: [
          { key: "Coverage Ended", val: fmt(endDate), cls: "highlight" },
          { key: "SEP Window", val: `${fmt(endDate)} – ${fmt(sepuEnd)}`, cls: "" },
          { key: "Deadline", val: fmt(sepuEnd), cls: dl < 30 ? "urgent" : "ok" },
          { key: "Days Remaining", val: `${dl} days`, cls: dl < 30 ? "urgent" : "ok" },
          { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
          { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        ],
        action: "FILE CMS-40B + CMS-L564 (employer verification)\nAlso covers COBRA exhaustion and retiree coverage loss",
        forms: ["CMS-40B", "CMS-L564"], penalty: false,
      });
    }
  }

  // ── SEPS (Medicaid/LIS special circumstances)
  if (m.medicaid || m.lisStatus) {
    const effDate = calcEffectiveDate("SEPS", m.appReceived, {});
    results.push({
      code: "SEPS", name: "SEP – Special Circumstances (LIS/Medicaid)",
      priority: 6, color: "green", status: "ACTIVE",
      cfr: "42 CFR §423.38(c)(6) / §422.62(b)(5)",
      effectiveDate: fmt(effDate), daysRemaining: null,
      rows: [
        { key: "Qualifier", val: m.medicaid && m.lisStatus ? "Medicaid + LIS Eligible" : m.medicaid ? "Medicaid Gain or Loss" : "Low Income Subsidy (LIS)", cls: "highlight" },
        { key: "Frequency", val: "Quarterly: Jan, Apr, Jul, Oct (Part D)", cls: "" },
        { key: "Window", val: "Monthly enrollment available", cls: "ok" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
      ],
      action: "FILE Part D enrollment form with plan or 1-800-MEDICARE\nLIS: up to 3 plan changes per year — no late penalty",
      forms: ["Part D Enrollment Form", "CMS-10147 (LIS if needed)"], penalty: false,
    });
  }

  // ── SEPV (Voluntary disenrollment from MA)
  if (m.currentlyInMA) {
    const effDate = calcEffectiveDate("SEPV", m.appReceived, {});
    results.push({
      code: "SEPV", name: "SEP – Voluntary Disenrollment (SEPV)",
      priority: 7, color: "green", status: "ACTIVE",
      cfr: "42 CFR §422.62(b)(4)",
      effectiveDate: fmt(effDate), daysRemaining: null,
      rows: [
        { key: "Qualifier", val: "Currently enrolled in MA or MA-PD plan", cls: "" },
        { key: "Action Allowed", val: "Return to Original Medicare (Part A + B)", cls: "" },
        { key: "Window", val: "60 days from qualifying event", cls: "ok" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
      ],
      action: "FILE MA Disenrollment Notice or contact plan directly\nCan add standalone Part D (PDP) when returning to Original Medicare",
      forms: ["MA Disenrollment Notice", "Part D Enrollment Form"], penalty: false,
    });
  }

  // ── SEPW (5-Star plan)
  const sepwStart = new Date(TODAY.getFullYear() - 1, 11, 8);
  const sepwEnd = new Date(TODAY.getFullYear(), 10, 30);
  if (m.fiveStarPlan && TODAY >= sepwStart && TODAY <= sepwEnd) {
    const effDate = calcEffectiveDate("SEPW", m.appReceived, {});
    results.push({
      code: "SEPW", name: "SEP – 5-Star Plan Election (SEPW)",
      priority: 8, color: "green", status: "ACTIVE",
      cfr: "42 CFR §422.62(b)(14) / §423.38(c)(14)",
      effectiveDate: fmt(effDate), daysRemaining: daysLeft(sepwEnd),
      rows: [
        { key: "Qualifier", val: "Target plan holds CMS 5-Star rating", cls: "highlight" },
        { key: "Window", val: `Dec 8 – Nov 30 (annually)`, cls: "" },
        { key: "Deadline", val: fmt(sepwEnd), cls: "" },
        { key: "Use", val: "Once per year — not during AEP", cls: "" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
      ],
      action: "FILE enrollment with the 5-star rated plan\nOne use per year — cannot be used Oct 15–Dec 7 (AEP window)",
      forms: ["MA/Part D Enrollment Form"], penalty: false,
    });
  }

  // ── SEPP (Newly LIS determined)
  if (m.newlyLIS) {
    const effDate = calcEffectiveDate("SEPP", m.appReceived, {});
    results.push({
      code: "SEPP", name: "SEP – Part D / Low Income Subsidy (SEPP)",
      priority: 9, color: "green", status: "ACTIVE",
      cfr: "42 CFR §423.38(c)(1)",
      effectiveDate: fmt(effDate), daysRemaining: null,
      rows: [
        { key: "Qualifier", val: "Newly determined LIS / Extra Help eligible", cls: "highlight" },
        { key: "Window", val: "Any time following LIS determination notice", cls: "ok" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        { key: "Part D Penalty", val: "WAIVED for all LIS beneficiaries", cls: "ok" },
      ],
      action: "FILE Part D enrollment within 60 days of LIS notice\nLate enrollment penalty permanently waived for LIS members",
      forms: ["Part D Enrollment Form"], penalty: false,
    });
  }

  // ── SEPNE (Newly Medicare eligible outside IEP)
  if (m.newlyMedicareEligible && m.partBStart) {
    const partBDate = new Date(m.partBStart);
    const sepneEnd = addMonths(partBDate, 3);
    if (TODAY <= sepneEnd) {
      const effDate = calcEffectiveDate("SEPNE", m.appReceived, { partBStart: partBDate });
      results.push({
        code: "SEPNE", name: "SEP – Newly Medicare Eligible (SEPNE)",
        priority: 10, color: "green", status: "ACTIVE",
        cfr: "42 CFR §422.62(b)(2)",
        effectiveDate: fmt(effDate), daysRemaining: daysLeft(sepneEnd),
        rows: [
          { key: "Part A/B Start", val: fmt(partBDate), cls: "highlight" },
          { key: "SEP Deadline", val: fmt(sepneEnd), cls: daysLeft(sepneEnd) < 30 ? "urgent" : "ok" },
          { key: "Days Remaining", val: `${daysLeft(sepneEnd)} days`, cls: daysLeft(sepneEnd) < 30 ? "urgent" : "ok" },
          { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
          { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        ],
        action: "FILE MA enrollment form immediately\nApplies to disability, ESRD, or late Part B enrollment situations",
        forms: ["MA Enrollment Form", "CMS-40B if Part B needed"], penalty: false,
      });
    }
  }

  // ── SEPPACE
  if (m.paceEligible) {
    const effDate = calcEffectiveDate("SEPPACE", m.appReceived, {});
    results.push({
      code: "SEPPACE", name: "SEP – PACE Program Enrollment",
      priority: 11, color: "green", status: "ACTIVE",
      cfr: "42 CFR §460.56",
      effectiveDate: fmt(effDate), daysRemaining: null,
      rows: [
        { key: "Qualifier", val: "Age 55+, nursing-home certifiable, Medicaid", cls: "highlight" },
        { key: "Window", val: "Continuous monthly enrollment", cls: "ok" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
      ],
      action: "Contact PACE organization directly for enrollment\nRequires: age 55+, nursing home certifiable, live in service area, Medicaid",
      forms: ["PACE Enrollment Agreement"], penalty: false,
    });
  }

  // ── SEPCR (Plan termination)
  if (m.planTerminated) {
    const termDate = m.planTermDate ? new Date(m.planTermDate) : null;
    const sepcEnd = termDate ? addDays(termDate, 63) : null;
    const effDate = calcEffectiveDate("SEPCR", m.appReceived, { planTermDate: m.planTermDate });
    const dl = sepcEnd ? daysLeft(sepcEnd) : null;
    results.push({
      code: "SEPCR", name: "SEP – Plan / Contract Termination",
      priority: 12, color: "red", status: "ACTIVE – URGENT",
      cfr: "42 CFR §422.62(b)(9)",
      effectiveDate: fmt(effDate), daysRemaining: dl,
      rows: [
        { key: "Qualifier", val: "Plan contract terminated or non-renewed by CMS", cls: "highlight" },
        { key: "Plan Term Date", val: termDate ? fmt(termDate) : "Enter termination date", cls: "urgent" },
        { key: "SEP Deadline", val: sepcEnd ? fmt(sepcEnd) : "63 days from term date", cls: "urgent" },
        { key: "Days Remaining", val: dl !== null ? `${dl} days` : "Enter term date", cls: "urgent" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
      ],
      action: "FILE new MA/PDP enrollment IMMEDIATELY\nMember must enroll in a new plan or return to Original Medicare before deadline",
      forms: ["MA Enrollment Form", "Part D Enrollment Form"], penalty: false,
    });
  }

  // ── SEP-MOVE
  if (m.moved) {
    const effDate = firstOfNextMonth(TODAY);
    const deadline = addDays(TODAY, 60);
    results.push({
      code: "SEP-MOVE", name: "SEP – Service Area / State Move",
      priority: 13, color: "green", status: "ACTIVE",
      cfr: "42 CFR §422.62(b)(5)(iii) / §423.38(c)(4)",
      effectiveDate: fmt(effDate), daysRemaining: 60,
      rows: [
        { key: "Qualifier", val: "Moved outside plan's service area", cls: "highlight" },
        { key: "Window", val: "60 days from date of move", cls: "" },
        { key: "Deadline", val: fmt(deadline), cls: "" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
      ],
      action: "FILE MA enrollment (new plan) or disenroll to Original Medicare\nProof of new address required; Part D plan change also permitted",
      forms: ["MA Enrollment Form", "Part D Enrollment Form"], penalty: false,
    });
  }

  // ── GEP
  const gepStart = new Date(TODAY.getFullYear(), 0, 1);
  const gepEnd = new Date(TODAY.getFullYear(), 2, 31);
  if (TODAY >= gepStart && TODAY <= gepEnd) {
    const effDate = new Date(TODAY.getFullYear(), 6, 1);
    const dl = daysLeft(gepEnd);
    results.push({
      code: "GEP", name: "General Enrollment Period",
      priority: 14, color: "red", status: "ACTIVE – PENALTY",
      cfr: "42 CFR §407.27 / §407.30",
      effectiveDate: fmt(effDate), daysRemaining: dl,
      rows: [
        { key: "Open", val: `Jan 1 – Mar 31, ${TODAY.getFullYear()}`, cls: "" },
        { key: "Deadline", val: fmt(gepEnd), cls: dl < 14 ? "urgent" : "ok" },
        { key: "Days Remaining", val: `${dl} days`, cls: dl < 14 ? "urgent" : "ok" },
        { key: "App Received", val: m.appReceived ? fmt(new Date(m.appReceived)) : fmt(TODAY), cls: "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        { key: "⚠ Penalty", val: "10% per 12-month period without coverage", cls: "urgent" },
      ],
      action: "FILE CMS-40B before March 31 — Part B coverage begins July 1\nPart B penalty is PERMANENT — 10% per 12 months without creditable coverage",
      forms: ["CMS-40B"], penalty: true,
    });
  }

  // ── AEP
  const aepStart = new Date(TODAY.getFullYear(), 9, 15);
  const aepEnd = new Date(TODAY.getFullYear(), 11, 7);
  const inAEP = TODAY >= aepStart && TODAY <= aepEnd;
  const preAEP = TODAY < aepStart;
  if (inAEP || preAEP) {
    const effDate = new Date(TODAY.getFullYear() + 1, 0, 1);
    const dl = inAEP ? daysLeft(aepEnd) : daysLeft(aepStart);
    results.push({
      code: "AEP", name: "Annual Enrollment Period",
      priority: 15, color: inAEP ? "green" : "amber",
      status: inAEP ? "ACTIVE" : "UPCOMING",
      cfr: "42 CFR §422.62(a)(5) / §423.38(b)",
      effectiveDate: fmt(effDate), daysRemaining: dl,
      rows: [
        { key: "Opens", val: `Oct 15, ${TODAY.getFullYear()}`, cls: inAEP ? "ok" : "" },
        { key: "Closes", val: `Dec 7, ${TODAY.getFullYear()}`, cls: "" },
        { key: inAEP ? "Days Remaining" : "Opens In", val: `${dl} days`, cls: inAEP && dl < 14 ? "urgent" : "" },
        { key: "Effective Date", val: fmt(effDate), cls: "highlight" },
        { key: "Permitted", val: "Join/switch/drop MA, MA-PD, PDP", cls: "" },
        { key: "Status", val: inAEP ? "Currently Open" : "Not yet open — no action available", cls: inAEP ? "ok" : "" },
      ],
      action: inAEP
        ? "FILE MA or Part D enrollment/change before December 7\nCoverage effective January 1 of following year"
        : `No enrollment action available — AEP opens Oct 15, ${TODAY.getFullYear()}\nPrepare plan comparison; consider 5-Star SEP if available`,
      forms: ["MA Enrollment Form", "Part D Enrollment Form"], penalty: false,
    });
  }

  // Sort: active first, then by priority
  results.sort((a, b) => {
    const aA = a.status.includes("ACTIVE") ? 0 : 1;
    const bA = b.status.includes("ACTIVE") ? 0 : 1;
    if (aA !== bA) return aA - bA;
    return a.priority - b.priority;
  });
  return results;
}

// ─── STYLES ───────────────────────────────────────────────────────────────────
const styles = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Mono:wght@400;500&family=DM+Sans:wght@300;400;500;600&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --navy:#0a1628; --navy-mid:#122040; --navy-l:#1e3560;
    --gold:#c9a84c; --gold-l:#e8c97a;
    --green:#2ecc71; --red:#e74c3c; --amber:#f39c12; --blue:#3498db;
    --cream:#f5f0e8; --muted:#8fa0bb;
  }
  body { background:var(--navy); }
  .app {
    min-height:100vh; background:var(--navy);
    background-image: radial-gradient(ellipse at 15% 0%,rgba(201,168,76,.07) 0%,transparent 50%),
                      radial-gradient(ellipse at 85% 90%,rgba(30,53,96,.9) 0%,transparent 55%);
    font-family:'DM Sans',sans-serif; color:var(--cream); padding:0 12px 60px;
  }
  /* HEADER */
  .hdr { text-align:center; padding:36px 16px 28px; border-bottom:1px solid rgba(201,168,76,.18); margin-bottom:28px; }
  .badge {
    display:inline-flex; align-items:center; gap:8px;
    background:rgba(201,168,76,.1); border:1px solid rgba(201,168,76,.3);
    color:var(--gold); font-family:'DM Mono',monospace; font-size:10px;
    letter-spacing:2px; text-transform:uppercase; padding:5px 12px; border-radius:2px; margin-bottom:16px;
  }
  .badge::before { content:''; width:6px; height:6px; background:var(--gold); border-radius:50%; animation:blink 2s ease-in-out infinite; }
  @keyframes blink { 0%,100%{opacity:1} 50%{opacity:.3} }
  .hdr h1 { font-family:'DM Serif Display',serif; font-size:clamp(22px,4vw,42px); color:var(--cream); letter-spacing:-.5px; margin-bottom:6px; }
  .hdr h1 em { color:var(--gold); font-style:italic; }
  .hdr p { font-size:11px; color:var(--muted); font-family:'DM Mono',monospace; letter-spacing:.8px; }

  /* LAYOUT */
  .main { max-width:1120px; margin:0 auto; display:grid; grid-template-columns:330px 1fr; gap:18px; align-items:start; }
  @media(max-width:800px){ .main{grid-template-columns:1fr} }

  /* FORM */
  .fc { background:rgba(18,32,64,.65); border:1px solid rgba(201,168,76,.15); border-radius:10px; overflow:hidden; backdrop-filter:blur(12px); position:sticky; top:16px; max-height:calc(100vh - 32px); overflow-y:auto; }
  .fc-hd { padding:14px 18px; border-bottom:1px solid rgba(201,168,76,.1); display:flex; align-items:center; gap:9px; }
  .fc-ico { width:26px;height:26px; background:rgba(201,168,76,.12); border:1px solid rgba(201,168,76,.25); border-radius:4px; display:flex;align-items:center;justify-content:center; font-size:12px; }
  .fc-ttl { font-family:'DM Mono',monospace; font-size:10px; letter-spacing:2px; text-transform:uppercase; color:var(--gold); }
  .fb { padding:18px; }
  .f { margin-bottom:12px; }
  .f label { display:block; font-size:9px; font-family:'DM Mono',monospace; letter-spacing:1.5px; text-transform:uppercase; color:var(--muted); margin-bottom:5px; }
  .f input[type=text],.f input[type=date] {
    width:100%; background:rgba(10,22,40,.85); border:1px solid rgba(201,168,76,.18);
    border-radius:4px; color:var(--cream); font-family:'DM Sans',sans-serif; font-size:13px;
    padding:8px 11px; outline:none; transition:border-color .2s,box-shadow .2s; color-scheme:dark;
  }
  .f input:focus { border-color:var(--gold); box-shadow:0 0 0 3px rgba(201,168,76,.1); }
  .f input::placeholder { color:rgba(143,160,187,.4); }
  .f-row { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  .sec-lbl { font-family:'DM Mono',monospace; font-size:9px; letter-spacing:2px; text-transform:uppercase; color:var(--gold); margin:14px 0 9px; padding-bottom:5px; border-bottom:1px solid rgba(201,168,76,.12); }
  .checks { display:flex; flex-direction:column; gap:6px; }
  .chk { display:flex; align-items:center; gap:9px; padding:8px 11px; background:rgba(10,22,40,.5); border:1px solid rgba(201,168,76,.1); border-radius:4px; cursor:pointer; transition:all .18s; user-select:none; }
  .chk:hover { border-color:rgba(201,168,76,.28); background:rgba(201,168,76,.04); }
  .chk.on { border-color:rgba(201,168,76,.45); background:rgba(201,168,76,.07); }
  .chk-box { width:15px;height:15px; border:1.5px solid rgba(201,168,76,.4); border-radius:3px; display:flex;align-items:center;justify-content:center; flex-shrink:0; transition:all .15s; }
  .chk.on .chk-box { background:var(--gold); border-color:var(--gold); }
  .chk-box svg { display:none; }
  .chk.on .chk-box svg { display:block; }
  .chk-lbl { font-size:12px; color:var(--cream); }
  .chk-sub { font-size:10px; color:var(--muted); margin-top:1px; }
  .go-btn { width:100%; margin-top:16px; padding:12px 18px; background:var(--gold); color:var(--navy); border:none; border-radius:4px; font-family:'DM Sans',sans-serif; font-weight:600; font-size:13px; cursor:pointer; transition:all .2s; display:flex;align-items:center;justify-content:center; gap:8px; }
  .go-btn:hover { background:var(--gold-l); box-shadow:0 4px 16px rgba(201,168,76,.28); }
  .rst-lnk { display:block; text-align:center; margin-top:9px; font-size:11px; color:var(--muted); cursor:pointer; text-decoration:underline; text-underline-offset:3px; }
  .rst-lnk:hover { color:var(--gold); }

  /* RESULTS */
  .rh { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; flex-wrap:wrap; gap:6px; }
  .rh-l { font-family:'DM Mono',monospace; font-size:10px; letter-spacing:2px; text-transform:uppercase; color:var(--gold); }
  .rh-r { font-size:11px; color:var(--muted); }

  /* PERIOD CARD */
  .pc { background:rgba(18,32,64,.62); border:1px solid rgba(201,168,76,.1); border-radius:8px; overflow:hidden; backdrop-filter:blur(10px); margin-bottom:12px; animation:sup .3s cubic-bezier(.34,1.4,.64,1) both; }
  .pc:nth-child(2){animation-delay:.05s} .pc:nth-child(3){animation-delay:.1s} .pc:nth-child(4){animation-delay:.15s} .pc:nth-child(5){animation-delay:.2s}
  @keyframes sup { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:none} }

  .pc-hd { padding:13px 16px; display:flex; align-items:flex-start; gap:11px; }
  .hd-g { background:rgba(46,204,113,.1); border-bottom:1px solid rgba(46,204,113,.2); }
  .hd-r { background:rgba(231,76,60,.1); border-bottom:1px solid rgba(231,76,60,.2); }
  .hd-a { background:rgba(243,156,18,.1); border-bottom:1px solid rgba(243,156,18,.2); }
  .hd-b { background:rgba(52,152,219,.1); border-bottom:1px solid rgba(52,152,219,.2); }

  .pd { width:9px;height:9px; border-radius:50%; flex-shrink:0; margin-top:4px; animation:blink 2.5s ease-in-out infinite; }
  .pg { background:var(--green); box-shadow:0 0 5px var(--green); }
  .pr { background:var(--red); box-shadow:0 0 5px var(--red); }
  .pa { background:var(--amber); box-shadow:0 0 5px var(--amber); }
  .pb { background:var(--blue); box-shadow:0 0 5px var(--blue); }

  .pc-info { flex:1; min-width:0; }
  .pc-code { font-family:'DM Mono',monospace; font-size:9px; letter-spacing:2px; text-transform:uppercase; }
  .cg{color:var(--green)} .cr{color:var(--red)} .ca{color:var(--amber)} .cb{color:var(--blue)}
  .pc-name { font-family:'DM Serif Display',serif; font-size:14px; color:var(--cream); margin:2px 0 3px; }
  .pc-cfr { font-family:'DM Mono',monospace; font-size:9px; color:var(--muted); }
  .pc-pill { margin-left:auto; flex-shrink:0; }
  .pill { font-family:'DM Mono',monospace; font-size:8px; letter-spacing:1px; text-transform:uppercase; padding:3px 7px; border-radius:2px; }
  .plg{background:rgba(46,204,113,.15);color:var(--green);border:1px solid rgba(46,204,113,.3)}
  .plr{background:rgba(231,76,60,.15);color:var(--red);border:1px solid rgba(231,76,60,.3)}
  .pla{background:rgba(243,156,18,.15);color:var(--amber);border:1px solid rgba(243,156,18,.3)}
  .plb{background:rgba(52,152,219,.15);color:var(--blue);border:1px solid rgba(52,152,219,.3)}

  .pc-bd { padding:13px 16px; }

  /* EFF DATE HERO */
  .eff-row { display:flex; align-items:center; gap:10px; padding:9px 13px; background:rgba(201,168,76,.07); border:1px solid rgba(201,168,76,.22); border-radius:5px; margin-bottom:10px; }
  .eff-ico { font-size:16px; }
  .eff-lbl { font-family:'DM Mono',monospace; font-size:8px; letter-spacing:2px; text-transform:uppercase; color:var(--gold); }
  .eff-dt { font-family:'DM Serif Display',serif; font-size:15px; color:var(--cream); margin-top:1px; }
  .eff-r { margin-left:auto; text-align:right; }
  .eff-r .eff-lbl { margin-bottom:2px; }

  /* INFO ROWS */
  .ir { display:flex; justify-content:space-between; align-items:flex-start; padding:6px 0; border-bottom:1px solid rgba(201,168,76,.07); gap:12px; }
  .ir:last-child { border-bottom:none; }
  .ik { font-family:'DM Mono',monospace; font-size:9px; letter-spacing:1.5px; text-transform:uppercase; color:var(--muted); flex-shrink:0; padding-top:1px; }
  .iv { font-size:12px; color:var(--cream); text-align:right; font-weight:500; }
  .iv.highlight { color:var(--gold); }
  .iv.urgent { color:var(--red); font-weight:600; }
  .iv.ok { color:var(--green); }

  /* ACTION */
  .act { margin-top:10px; padding:10px 13px; background:rgba(10,22,40,.5); border:1px solid rgba(201,168,76,.12); border-radius:4px; }
  .act-lbl { font-family:'DM Mono',monospace; font-size:9px; letter-spacing:2px; text-transform:uppercase; color:var(--gold); margin-bottom:5px; }
  .act-txt { font-size:12px; color:var(--cream); line-height:1.55; white-space:pre-line; }
  .act-pen { margin-top:6px; padding:5px 9px; background:rgba(231,76,60,.1); border:1px solid rgba(231,76,60,.25); border-radius:3px; font-size:10px; color:var(--red); font-family:'DM Mono',monospace; }
  .tags { display:flex; gap:5px; flex-wrap:wrap; margin-top:7px; }
  .tag { font-family:'DM Mono',monospace; font-size:9px; letter-spacing:.8px; padding:3px 7px; background:rgba(201,168,76,.08); border:1px solid rgba(201,168,76,.2); border-radius:2px; color:var(--gold); }

  /* EMPTY */
  .empty { text-align:center; padding:56px 16px; border:1px dashed rgba(201,168,76,.15); border-radius:8px; }
  .em-ico { font-size:38px; opacity:.3; margin-bottom:12px; }
  .em-txt { font-size:13px; color:var(--muted); line-height:1.7; }

  /* LEGEND */
  .legend { max-width:1120px; margin:24px auto 0; display:grid; grid-template-columns:repeat(auto-fill,minmax(140px,1fr)); gap:7px; }
  .li { padding:9px 11px; background:rgba(18,32,64,.4); border:1px solid rgba(201,168,76,.1); border-radius:4px; display:flex; align-items:center; gap:8px; }
  .ld { width:7px;height:7px; border-radius:50%; flex-shrink:0; }
  .lcode { font-family:'DM Mono',monospace; font-size:9px; letter-spacing:1px; color:var(--gold); }
  .ldesc { font-size:10px; color:var(--muted); margin-top:1px; }
`;

// ─── COMPONENTS ───────────────────────────────────────────────────────────────
function Chk({ checked, onChange, label, sub }) {
  return (
    <div className={`chk${checked?" on":""}`} onClick={() => onChange(!checked)}>
      <div className="chk-box">
        <svg width="9" height="7" viewBox="0 0 9 7" fill="none">
          <path d="M1 3.5L3.2 5.7L8 1" stroke="#0a1628" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </div>
      <div><div className="chk-lbl">{label}</div>{sub && <div className="chk-sub">{sub}</div>}</div>
    </div>
  );
}

const CM = {
  green: { hd:"hd-g", dot:"pg", code:"cg", pill:"plg" },
  red:   { hd:"hd-r", dot:"pr", code:"cr", pill:"plr" },
  amber: { hd:"hd-a", dot:"pa", code:"ca", pill:"pla" },
  blue:  { hd:"hd-b", dot:"pb", code:"cb", pill:"plb" },
};

function PCard({ p }) {
  const c = CM[p.color] || CM.green;
  return (
    <div className="pc">
      <div className={`pc-hd ${c.hd}`}>
        <div className={`pd ${c.dot}`}/>
        <div className="pc-info">
          <div className={`pc-code ${c.code}`}>{p.code}</div>
          <div className="pc-name">{p.name}</div>
          <div className="pc-cfr">{p.cfr}</div>
        </div>
        <div className="pc-pill"><span className={`pill ${c.pill}`}>{p.status}</span></div>
      </div>
      <div className="pc-bd">
        <div className="eff-row">
          <div className="eff-ico">📅</div>
          <div>
            <div className="eff-lbl">Coverage Effective Date</div>
            <div className="eff-dt">{p.effectiveDate}</div>
          </div>
          {p.daysRemaining !== null && (
            <div className="eff-r">
              <div className="eff-lbl">Deadline</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:13,fontWeight:600,color:p.daysRemaining<30?"var(--red)":"var(--green)"}}>
                {p.daysRemaining}d left
              </div>
            </div>
          )}
        </div>
        <div style={{marginBottom:10}}>
          {p.rows.map((r,i) => (
            <div className="ir" key={i}>
              <span className="ik">{r.key}</span>
              <span className={`iv ${r.cls}`}>{r.val}</span>
            </div>
          ))}
        </div>
        <div className="act">
          <div className="act-lbl">Required Action</div>
          <div className="act-txt">{p.action}</div>
          {p.penalty && <div className="act-pen">⚠ LATE ENROLLMENT PENALTY APPLIES — PERMANENT SURCHARGE</div>}
          <div className="tags">{p.forms.map(f => <span className="tag" key={f}>{f}</span>)}</div>
        </div>
      </div>
    </div>
  );
}

const EMPTY = {
  medicareNum:"", name:"", dob:"", appReceived:"", partBStart:"",
  employerCoverageEnd:"", planTermDate:"",
  medicaid:false, lisStatus:false, moved:false, institutionalized:false,
  currentlyInMA:false, fiveStarPlan:false, newlyLIS:false,
  newlyMedicareEligible:false, paceEligible:false, planTerminated:false,
};

const LEGEND = [
  {dot:"#2ecc71",code:"IEP",desc:"Initial (65th birthday)"},
  {dot:"#2ecc71",code:"ICEP",desc:"Initial MA Coverage"},
  {dot:"#2ecc71",code:"OEP",desc:"Open Enrollment (Jan–Mar)"},
  {dot:"#2ecc71",code:"OEPI",desc:"Institutionalized"},
  {dot:"#2ecc71",code:"SEPU",desc:"Employer/Union loss"},
  {dot:"#2ecc71",code:"SEPS",desc:"Medicaid/LIS status"},
  {dot:"#2ecc71",code:"SEPV",desc:"Voluntary disenrollment"},
  {dot:"#2ecc71",code:"SEPW",desc:"5-Star plan switch"},
  {dot:"#2ecc71",code:"SEPP",desc:"Part D / LIS"},
  {dot:"#2ecc71",code:"SEPNE",desc:"Newly Medicare eligible"},
  {dot:"#2ecc71",code:"SEPPACE",desc:"PACE program"},
  {dot:"#e74c3c",code:"SEPCR",desc:"Plan termination"},
  {dot:"#2ecc71",code:"SEP-MOVE",desc:"Service area / move"},
  {dot:"#e74c3c",code:"GEP",desc:"General (Jan–Mar, penalty)"},
  {dot:"#f39c12",code:"AEP",desc:"Annual (Oct 15–Dec 7)"},
];

export default function App() {
  const [m, setM] = useState(EMPTY);
  const [results, setResults] = useState(null);
  const set = (k,v) => setM(p => ({...p,[k]:v}));

  return (
    <>
      <style>{styles}</style>
      <div className="app">
        <header className="hdr">
          <div className="badge">CMS-Compliant · {fmt(TODAY)}</div>
          <h1>Medicare <em>Election Period</em> Determinator</h1>
          <p>All enrollment periods per 42 CFR §422.62 &amp; §423.38 · Effective date &amp; application received date included</p>
        </header>

        <div className="main">
          {/* FORM */}
          <div className="fc">
            <div className="fc-hd"><div className="fc-ico">👤</div><span className="fc-ttl">Member Information</span></div>
            <div className="fb">
              <div className="f f-row">
                <div><label>Medicare #</label><input type="text" placeholder="1EG4-TE5-MK72" value={m.medicareNum} onChange={e=>set("medicareNum",e.target.value)}/></div>
                <div><label>Member Name *</label><input type="text" placeholder="Full name" value={m.name} onChange={e=>set("name",e.target.value)}/></div>
              </div>
              <div className="f"><label>Date of Birth *</label><input type="date" value={m.dob} onChange={e=>set("dob",e.target.value)}/></div>

              <div className="sec-lbl">Application &amp; Coverage Dates</div>
              <div className="f f-row">
                <div><label>App Received Date</label><input type="date" value={m.appReceived} onChange={e=>set("appReceived",e.target.value)}/></div>
                <div><label>Part B Start Date</label><input type="date" value={m.partBStart} onChange={e=>set("partBStart",e.target.value)}/></div>
              </div>
              <div className="f"><label>Employer Coverage End Date</label><input type="date" value={m.employerCoverageEnd} onChange={e=>set("employerCoverageEnd",e.target.value)}/></div>
              <div className="f"><label>Plan Termination Date</label><input type="date" value={m.planTermDate} onChange={e=>set("planTermDate",e.target.value)}/></div>

              <div className="sec-lbl">Qualifying Circumstances</div>
              <div className="checks">
                <Chk checked={m.medicaid} onChange={v=>set("medicaid",v)} label="Medicaid Eligible" sub="Gained, lost, or has Medicaid coverage"/>
                <Chk checked={m.lisStatus} onChange={v=>set("lisStatus",v)} label="LIS / Extra Help (Part D)" sub="Eligible for Low Income Subsidy"/>
                <Chk checked={m.newlyLIS} onChange={v=>set("newlyLIS",v)} label="Newly LIS Determined" sub="Recently received LIS approval notice"/>
                <Chk checked={m.moved} onChange={v=>set("moved",v)} label="Moved / Service Area Change" sub="Relocated outside plan's service area"/>
                <Chk checked={m.currentlyInMA} onChange={v=>set("currentlyInMA",v)} label="Currently in MA / MA-PD Plan" sub="Enrolled in Medicare Advantage"/>
                <Chk checked={m.institutionalized} onChange={v=>set("institutionalized",v)} label="Institutionalized (SNF/LTC)" sub="Residing in skilled nursing or LTC facility"/>
                <Chk checked={m.fiveStarPlan} onChange={v=>set("fiveStarPlan",v)} label="5-Star Plan Available" sub="Target plan holds CMS 5-star rating"/>
                <Chk checked={m.newlyMedicareEligible} onChange={v=>set("newlyMedicareEligible",v)} label="Newly Medicare Eligible" sub="Obtained Part A/B outside of IEP window"/>
                <Chk checked={m.paceEligible} onChange={v=>set("paceEligible",v)} label="PACE Program Eligible" sub="Age 55+, nursing-home certifiable, Medicaid"/>
                <Chk checked={m.planTerminated} onChange={v=>set("planTerminated",v)} label="Plan / Contract Terminated" sub="CMS terminated or non-renewed their plan"/>
              </div>

              <button className="go-btn" onClick={() => { if(m.name&&m.dob) setResults(calcAllPeriods(m)); }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
                Determine All Election Periods
              </button>
              {results && <span className="rst-lnk" onClick={()=>{setM(EMPTY);setResults(null);}}>← Clear &amp; Start Over</span>}
            </div>
          </div>

          {/* RESULTS */}
          <div>
            {results ? (
              <>
                <div className="rh">
                  <span className="rh-l">Election Periods Identified</span>
                  <span className="rh-r">{results.length} period{results.length!==1?"s":""} found for <strong>{m.name}</strong></span>
                </div>
                {results.map(p => <PCard key={p.code} p={p}/>)}
              </>
            ) : (
              <div className="empty">
                <div className="em-ico">🏥</div>
                <div className="em-txt">
                  Enter member details and click<br/>
                  <strong style={{color:"var(--gold)"}}>Determine All Election Periods</strong><br/>
                  to identify every applicable CMS enrollment window,<br/>
                  effective dates, application received dates, and required forms.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* LEGEND */}
        <div className="legend">
          {LEGEND.map(l => (
            <div className="li" key={l.code}>
              <div className="ld" style={{background:l.dot}}/>
              <div><div className="lcode">{l.code}</div><div className="ldesc">{l.desc}</div></div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
