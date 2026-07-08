const { pool } = require("../db");

const SEV_WEIGHT = { Low: 22, Medium: 48, High: 72, Critical: 92 };

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function riskScore(incident, count90) {
  const base = SEV_WEIGHT[incident.severity] || 40;
  const repeat = Math.min((count90 || 0) * 1.4, 16);
  const hashSrc = String(incident.id).replace(/\D/g, "") || "0";
  const jitter = (parseInt(hashSrc, 10) % 9) - 4;
  return clamp(Math.round(base + repeat + jitter), 1, 100);
}

function priorityFromRisk(score) {
  if (score >= 80) return "Urgent";
  if (score >= 58) return "High";
  if (score >= 32) return "Medium";
  return "Low";
}

const RESPONSE_TEMPLATES = {
  noise: "Dispatch to confirm decibel source and issue a verbal warning or noise citation if levels remain above the posted limit.",
  speed: "Dispatch to observe vehicle activity; consider temporary speed-calming signage if the pattern repeats.",
  fireworks: "Dispatch immediately — confirm public safety, extinguish any active hazard, and involve police liaison if unauthorized fireworks are in use.",
  afterhours: "Dispatch to confirm entry after posted closing hours and ask individuals to vacate the premises.",
  repeat: "Escalate to a scheduled patrol pass — this location has an established pattern and needs a standing presence, not just a one-off response.",
  vandalism: "Dispatch Bylaw to document damage, photograph evidence, and file a repair work order with Parks Maintenance.",
  vehicle: "Dispatch to confirm authorization; issue a bylaw notice or arrange towing if the vehicle is unauthorized.",
  crowd: "Dispatch to assess group size and intent; only escalate if noise, safety, or capacity limits are being exceeded.",
};

const FOLLOWUP_TEMPLATES = {
  noise: "Recommend a follow-up decibel check during the next matching time window to confirm the issue hasn't recurred.",
  speed: "Recommend a speed-enforcement pass at the same time next week; consider temporary traffic-calming measures.",
  fireworks: "Recommend notifying nearby residents and scheduling a visible patrol presence on the next high-risk evening.",
  afterhours: "Recommend reviewing gate/lock schedule and lighting coverage for this location.",
  repeat: "Recommend adding this location to the standing patrol rotation given its repeat-incident history.",
  vandalism: "Recommend a maintenance work order and a short-term increase in patrol visibility.",
  vehicle: "Recommend reviewing signage and access barriers to prevent recurrence.",
  crowd: "Recommend monitoring for capacity or noise escalation on the following weekend.",
};

function aiSummary(incident, location) {
  const m = incident.metrics || {};
  const type = incident.type_key;
  if (type === "speed") {
    const maneuverText = m.maneuvers ? `Vehicle performed ${m.maneuvers} distinct maneuver${m.maneuvers > 1 ? "s" : ""}. ` : "";
    return `${maneuverText}Estimated speed ${m.peakSpeed ?? "—"} km/h in a ${location.speed_limit} km/h area. Event lasted approximately ${m.durationSec ?? "—"} seconds.`;
  }
  if (type === "noise") {
    return `Peak noise measured at ${m.peakDecibel ?? "—"} dB against a ${location.decibel_limit} dB limit. Elevated levels sustained for approximately ${m.durationSec ?? "—"} seconds.`;
  }
  if (type === "fireworks") {
    return `Acoustic signature consistent with fireworks discharge, peaking at ${m.peakDecibel ?? "—"} dB. Activity lasted approximately ${m.durationSec ?? "—"} seconds.`;
  }
  if (type === "afterhours") {
    return `Motion detected on-site outside posted operating hours at ${location.name}. Sensor confirmed continued presence at time of logging.`;
  }
  if (type === "crowd") {
    return `Estimated gathering of ${m.peopleEstimate ?? "—"} people sustained for roughly ${Math.round((m.durationSec || 0) / 60)} minutes.`;
  }
  if (type === "vandalism") {
    return "Visual anomaly consistent with property damage flagged for on-site confirmation and a maintenance work order.";
  }
  if (type === "vehicle") {
    return `Vehicle detected in a restricted or non-permitted area at ${location.name}.`;
  }
  return `${type} flagged at ${location.name} and queued for review.`;
}

async function smartDispatch(location, typeKey) {
  const preferredRoles = typeKey === "vandalism" || typeKey === "vehicle" ? ["Bylaw Officer", "Security"] : ["Security", "Bylaw Officer"];
  const { rows } = await pool.query(
    `SELECT id, name, role, map_x, map_y FROM users WHERE on_duty = true AND role = ANY($1::text[])`,
    [preferredRoles]
  );
  let best = null;
  let bestDist = Infinity;
  for (const o of rows) {
    const d = Math.hypot(Number(o.map_x) - Number(location.map_x), Number(o.map_y) - Number(location.map_y));
    if (d < bestDist) {
      bestDist = d;
      best = o;
    }
  }
  const etaMin = best ? Math.max(2, Math.round(bestDist / 2.6 + 2)) : null;
  return {
    officer: best ? { id: best.id, name: best.name, role: best.role } : null,
    etaMinutes: etaMin,
  };
}

async function similarIncidents(incident) {
  const { rows } = await pool.query(
    `SELECT id, location_id, severity, status, detected_at
     FROM incidents WHERE type_key = $1 AND id <> $2
     ORDER BY detected_at DESC LIMIT 3`,
    [incident.type_key, incident.id]
  );
  return rows;
}

function hourRangeLabel(hr) {
  if (hr >= 22 || hr < 1) return "10pm–1am";
  if (hr >= 1 && hr < 6) return "1am–6am";
  if (hr >= 6 && hr < 9) return "6am–9am";
  if (hr >= 9 && hr < 12) return "9am–12pm";
  if (hr >= 12 && hr < 15) return "12pm–3pm";
  if (hr >= 15 && hr < 18) return "3pm–6pm";
  if (hr >= 18 && hr < 22) return "6pm–10pm";
  return "";
}

const TYPE_LABELS = {
  noise: "Noise Complaint",
  speed: "Vehicle Speeding",
  fireworks: "Fireworks Detected",
  afterhours: "After-Hours Entry",
  repeat: "Repeat Disturbance",
  vandalism: "Vandalism Report",
  vehicle: "Unauthorized Vehicle",
  crowd: "Crowd Gathering",
};

async function locationIntel(locationId) {
  const { rows } = await pool.query(
    `SELECT type_key, detected_at FROM incidents
     WHERE location_id = $1 AND detected_at > now() - interval '90 days'`,
    [locationId]
  );
  const buckets = {};
  rows.forEach((r) => {
    const d = new Date(r.detected_at);
    const dayName = d.toLocaleDateString("en-US", { weekday: "long" });
    const key = `${dayName} ${hourRangeLabel(d.getHours())}`;
    buckets[key] = (buckets[key] || 0) + 1;
  });
  let peak = null;
  let peakCount = 0;
  Object.entries(buckets).forEach(([k, v]) => {
    if (v > peakCount) {
      peak = k;
      peakCount = v;
    }
  });
  const typeCounts = {};
  rows.forEach((r) => {
    typeCounts[r.type_key] = (typeCounts[r.type_key] || 0) + 1;
  });
  const topTypes = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);
  let pattern = "Not enough data yet to detect a recurring pattern.";
  if (topTypes.length >= 2 && topTypes[1][1] >= 2) {
    pattern = `${TYPE_LABELS[topTypes[0][0]] || topTypes[0][0]} and ${TYPE_LABELS[topTypes[1][0]] || topTypes[1][0]} frequently occur together at this location.`;
  } else if (topTypes.length === 1 && topTypes[0][1] >= 3) {
    pattern = `${TYPE_LABELS[topTypes[0][0]] || topTypes[0][0]} is the dominant recurring issue at this location.`;
  }
  return {
    count90: rows.length,
    peak: peak ? `${peak} (${peakCount}×)` : "No clear pattern yet",
    topTypes: topTypes.slice(0, 3).map(([typeKey, count]) => ({ typeKey, label: TYPE_LABELS[typeKey] || typeKey, count })),
    pattern,
  };
}

module.exports = {
  riskScore,
  priorityFromRisk,
  RESPONSE_TEMPLATES,
  FOLLOWUP_TEMPLATES,
  aiSummary,
  smartDispatch,
  similarIncidents,
  locationIntel,
  TYPE_LABELS,
};
