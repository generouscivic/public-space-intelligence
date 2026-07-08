import React, { useState, useEffect, useMemo, useRef } from "react";
import { api } from "./api";
import {
  Shield, MapPin, AlertTriangle, Volume2, Gauge, Flame, Moon, RotateCcw,
  CheckCircle2, Archive, Clock, Activity, Radio, Camera, Play, X,
  ChevronRight, Search, Bell, Users, TrendingUp, BarChart3,
  LayoutDashboard, Map as MapIcon, ListChecks, Building2, Car,
  ShieldAlert, ArrowRight, RefreshCw, Info, Trees, ChevronDown,
  Sparkles, Navigation, Video, Wrench, Boxes, Landmark, Megaphone,
  Lightbulb, Trash2, PaintBucket, TreeDeciduous, Armchair, Sun,
  CloudRain, CloudFog, CloudSnow, CloudSun, Target, UserCheck,
  DollarSign, TrendingDown, Zap, Send, Layers,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, PieChart, Pie, Cell, LineChart, Line,
} from "recharts";

/* ============================== DESIGN TOKENS ============================== */
const C = {
  bg: "#0A0F0C", bgAlt: "#0D1512", panel: "#101915", panel2: "#141F19", panel3: "#182620",
  border: "#22322A", borderLight: "#2E4137", text: "#EAF2EC", textDim: "#9FB3A7", textFaint: "#66796F",
  moss: "#7FD8A6", mossDim: "rgba(127,216,166,0.14)",
  amber: "#E8A33D", amberDim: "rgba(232,163,61,0.14)",
  ember: "#E8804A", emberDim: "rgba(232,128,74,0.14)",
  critical: "#E14F3D", criticalDim: "rgba(225,79,61,0.16)",
  cyan: "#5FCFDA", cyanDim: "rgba(95,207,218,0.14)",
  violet: "#9B8CF2", violetDim: "rgba(155,140,242,0.14)",
  gold: "#E0C168", goldDim: "rgba(224,193,104,0.14)",
  gray: "#5B6B63", grayDim: "rgba(91,107,99,0.16)",
};
const FONTS = `@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&display=swap');`;

const SEVERITIES = ["Low", "Medium", "High", "Critical"];
const SEVERITY_COLOR = { Low: C.moss, Medium: C.amber, High: C.ember, Critical: C.critical };
const SEVERITY_DIM = { Low: C.mossDim, Medium: C.amberDim, High: C.emberDim, Critical: C.criticalDim };

const STAGES = ["Detected", "Reviewed", "Assigned", "Resolved", "Archived"];
const STATUS_COLOR = { Detected: C.cyan, Reviewed: C.amber, Assigned: C.violet, Resolved: C.moss, Archived: C.gray };
const STATUS_DIM = { Detected: C.cyanDim, Reviewed: C.amberDim, Assigned: C.violetDim, Resolved: C.mossDim, Archived: C.grayDim };

const ROLES = ["Admin", "Supervisor", "Security", "Bylaw Officer"];
// Officer roster is fetched from GET /api/users and cached here (see bootstrap effect below).
let OFFICERS = [];

const TYPE_INFO = {
  noise: { label: "Noise Complaint", icon: Volume2 },
  speed: { label: "Vehicle Speeding", icon: Gauge },
  fireworks: { label: "Fireworks Detected", icon: Flame },
  afterhours: { label: "After-Hours Entry", icon: Moon },
  repeat: { label: "Repeat Disturbance", icon: RotateCcw },
  vandalism: { label: "Vandalism Report", icon: AlertTriangle },
  vehicle: { label: "Unauthorized Vehicle", icon: Car },
  crowd: { label: "Crowd Gathering", icon: Users },
};
const COST_MAP = { noise: 85, speed: 140, fireworks: 420, afterhours: 65, repeat: 130, vandalism: 650, vehicle: 95, crowd: 55 };

const MAINT_INFO = {
  light: { label: "Broken Light", icon: Lightbulb },
  bin: { label: "Overflowing Bin", icon: Trash2 },
  graffiti: { label: "Graffiti", icon: PaintBucket },
  tree: { label: "Fallen Tree", icon: TreeDeciduous },
  bench: { label: "Damaged Bench", icon: Armchair },
};
const MAINT_STAGES = ["Reported", "Scheduled", "Resolved"];
const MAINT_COLOR = { Reported: C.amber, Scheduled: C.cyan, Resolved: C.moss };

const WEATHER_ICONS = { Clear: Sun, "Clear Night": Sun, Rain: CloudRain, Fog: CloudFog, Snow: CloudSnow };
function getWeatherIcon(condition) { return WEATHER_ICONS[condition] || CloudSun; }

/* ============================== LOCATIONS ============================== */
// Populated from GET /api/locations by the bootstrap effect in the App component.
// Shape adapted to { id, name, type, zone, x, y, decibelLimit, speedLimit, activeIncidents, count90 }.
let LOCATIONS = [];
// Populated from GET /api/cctv/cameras. Shape: { id, locationId, label }.
let CAMERAS = [];

/* ============================== UTIL ============================== */
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function relTime(ms, now) {
  const d = Math.max(0, now - ms);
  const m = Math.floor(d / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + "m ago";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "h " + (m % 60) + "m ago";
  const days = Math.floor(h / 24);
  return days + "d ago";
}
function fmtClock(d) { return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }); }
function fmtDate(d) { return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); }
function fmtShortDate(d) { return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
function locName(id) { const l = LOCATIONS.find((x) => x.id === id); return l ? l.name : id; }
function locObj(id) { return LOCATIONS.find((x) => x.id === id) || { name: id, x: 50, y: 50, decibelLimit: 65, speedLimit: 20, zone: "", type: "" }; }

/* ============================== AI FALLBACK TEXT ============================== */
// These are used only if the live GET /api/ai/incidents/:id/recommendation call fails —
// the authoritative risk score, dispatch, summary and similar-incident data all come
// from the backend (see src/lib/ai.js on the server).
const PRIORITY_COLOR = { Urgent: C.critical, High: C.ember, Medium: C.amber, Low: C.moss };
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
function fallbackSummary(inc) {
  const T = TYPE_INFO[inc.typeKey] ? TYPE_INFO[inc.typeKey].label : inc.typeKey;
  return `${T} flagged at ${locName(inc.locationId)} and queued for review.`;
}


/* ============================== SMALL UI PARTS ============================== */
function Pill({ color, dim, children, icon: Icon }) {
  return (
    <span style={{ background: dim, color, border: "1px solid " + color + "55" }} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap">
      {Icon && <Icon size={12} />}{children}
    </span>
  );
}
function Card({ children, style, className }) {
  return <div style={{ background: C.panel, border: "1px solid " + C.border, ...style }} className={"rounded-xl " + (className || "")}>{children}</div>;
}
function SectionLabel({ children, right }) {
  return (
    <div className="flex items-center justify-between mb-2">
      <div style={{ fontSize: 10, color: C.textFaint, letterSpacing: "0.12em", fontFamily: "'JetBrains Mono', monospace" }} className="uppercase font-medium">{children}</div>
      {right}
    </div>
  );
}
function GaugeBar({ label, value, limit, unit, icon: Icon }) {
  const pct = clamp((value / (limit * 1.4)) * 100, 3, 100);
  const breach = value > limit;
  const color = breach ? C.critical : value > limit * 0.85 ? C.amber : C.moss;
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-1.5" style={{ color: C.textDim }}><Icon size={12} /><span style={{ fontSize: 11 }}>{label}</span></div>
        <span style={{ fontFamily: "'JetBrains Mono', monospace", color: breach ? color : C.text }} className="text-xs font-medium">{value}{unit} <span style={{ color: C.textFaint }}>/ {limit}{unit}</span></span>
      </div>
      <div style={{ background: C.bgAlt, border: "1px solid " + C.border }} className="h-1.5 rounded-full overflow-hidden relative">
        <div style={{ width: pct + "%", background: color, transition: "width 0.8s ease" }} className="h-full rounded-full" />
        <div style={{ left: (100 / 1.4) + "%", background: C.borderLight }} className="absolute top-0 bottom-0 w-px" />
      </div>
    </div>
  );
}
function TopoBackground({ opacity = 0.35 }) {
  const paths = ["M-10,60 C100,10 250,110 400,50 S650,10 780,70", "M-10,100 C120,50 260,150 420,90 S660,50 790,110", "M-10,140 C140,90 270,190 440,130 S670,90 800,150", "M-10,180 C150,130 280,230 460,170 S680,130 810,190"];
  return (
    <svg viewBox="0 0 800 260" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none" style={{ opacity }}>
      {paths.map((d, i) => <path key={i} d={d} fill="none" stroke={C.moss} strokeWidth="1" opacity={0.35 - i * 0.06} />)}
    </svg>
  );
}
function RiskDial({ score }) {
  const color = score >= 80 ? C.critical : score >= 58 ? C.ember : score >= 32 ? C.amber : C.moss;
  const circumference = 2 * Math.PI * 26;
  const dash = (score / 100) * circumference;
  return (
    <div className="relative w-16 h-16 shrink-0">
      <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90">
        <circle cx="32" cy="32" r="26" fill="none" stroke={C.border} strokeWidth="6" />
        <circle cx="32" cy="32" r="26" fill="none" stroke={color} strokeWidth="6" strokeDasharray={dash + " " + circumference} strokeLinecap="round" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="disp text-sm font-semibold leading-none" style={{ color }}>{score}</span>
      </div>
    </div>
  );
}

/* ============================== APP ============================== */
function adaptLocation(row) {
  return {
    id: row.id, name: row.name, type: row.type, zone: row.zone,
    x: Number(row.map_x), y: Number(row.map_y),
    decibelLimit: row.decibel_limit, speedLimit: row.speed_limit,
    activeIncidents: row.active_incidents, count90: row.count_90d,
  };
}
function adaptCamera(row) { return { id: row.id, locationId: row.location_id, label: row.label }; }
function adaptOfficer(row) { return { id: row.id, name: row.name, role: row.role, onDuty: row.onDuty }; }
function adaptIncident(row) {
  return {
    id: row.id,
    locationId: row.location_id,
    typeKey: row.type_key,
    severity: row.severity,
    status: row.status,
    assignedRole: row.assigned_role,
    assignedTo: row.assigned_to_name || null,
    assignedToId: row.assigned_to || null,
    metrics: row.metrics || {},
    detectedAt: new Date(row.detected_at).getTime(),
    evidence: row.evidence ? { camera: row.evidence.camera_id || "—", duration: row.evidence.duration_label || "—" } : { camera: "—", duration: "—" },
    history: (row.history || []).map((h) => ({ status: h.status, actor: h.actor, note: h.note, at: new Date(h.created_at).getTime() })),
  };
}
function adaptMaintenance(row) {
  return { id: row.id, locationId: row.location_id, typeKey: row.type_key, status: row.status, reportedAt: new Date(row.reported_at).getTime() };
}

export default function Dashboard({ user, onLogout }) {
  const role = user.role;
  const [view, setView] = useState("overview");
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [incidents, setIncidents] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [sensors, setSensors] = useState({});
  const [now, setNow] = useState(Date.now());
  const [selectedId, setSelectedId] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [camera, setCamera] = useState(null);
  const [toast, setToast] = useState(null);
  const [selectedLoc, setSelectedLoc] = useState(null);
  const [mapFilter, setMapFilter] = useState("All");
  const [mapMode, setMapMode] = useState("live");
  const [boardFilter, setBoardFilter] = useState({ type: "All", severity: "All", q: "" });
  const [broadcast, setBroadcast] = useState(null);
  const [weather, setWeather] = useState(null);
  const [dataVersion, setDataVersion] = useState(0);
  const toastTimer = useRef(null);
  const knownIncidentIds = useRef(new Set());

  // Clock tick.
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  // One-time bootstrap: locations, cameras, officer roster, then first data pull.
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [locs, cams, officers] = await Promise.all([api.locations(), api.cameras(), api.users()]);
        if (cancelled) return;
        LOCATIONS = locs.map(adaptLocation);
        CAMERAS = cams.map(adaptCamera);
        OFFICERS = officers.map(adaptOfficer);
        setDataVersion((v) => v + 1);

        const [incs, maint, sens, w] = await Promise.all([api.incidents(), api.maintenance(), api.sensors(), api.weather()]);
        if (cancelled) return;
        const adaptedIncidents = incs.map(adaptIncident);
        setIncidents(adaptedIncidents);
        knownIncidentIds.current = new Set(adaptedIncidents.map((i) => i.id));
        setMaintenance(maint.map(adaptMaintenance));
        const sensorMap = {};
        sens.forEach((s) => { sensorMap[s.location_id] = { decibel: Number(s.decibel), speed: Number(s.speed), fireworks: s.fireworks, afterHours: s.after_hours, updatedAt: new Date(s.recorded_at).getTime() }; });
        setSensors(sensorMap);
        setWeather(w);
        setReady(true);
      } catch (err) {
        if (!cancelled) setLoadError(err.message || "Failed to reach the Public Space Intelligence API.");
      }
    }
    bootstrap();
    return () => { cancelled = true; };
  }, []);

  // Poll sensors — the backend's simulator writes new readings every 8s.
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(async () => {
      try {
        const sens = await api.sensors();
        const sensorMap = {};
        sens.forEach((s) => { sensorMap[s.location_id] = { decibel: Number(s.decibel), speed: Number(s.speed), fireworks: s.fireworks, afterHours: s.after_hours, updatedAt: new Date(s.recorded_at).getTime() }; });
        setSensors(sensorMap);
      } catch (err) { /* transient network errors are ignored — next tick retries */ }
    }, 5000);
    return () => clearInterval(t);
  }, [ready]);

  // Poll incidents — surfaces incidents auto-created server-side on sensor threshold breach.
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(async () => {
      try {
        const incs = await api.incidents();
        const adapted = incs.map(adaptIncident);
        const fresh = adapted.filter((i) => !knownIncidentIds.current.has(i.id));
        if (fresh.length) {
          fresh.forEach((i) => showToast(i.severity, (TYPE_INFO[i.typeKey] ? TYPE_INFO[i.typeKey].label : i.typeKey) + " at " + locName(i.locationId)));
        }
        knownIncidentIds.current = new Set(adapted.map((i) => i.id));
        setIncidents(adapted);
      } catch (err) { /* transient network errors are ignored — next tick retries */ }
    }, 6000);
    return () => clearInterval(t);
  }, [ready]);

  // Refresh weather periodically.
  useEffect(() => {
    if (!ready) return;
    const t = setInterval(() => { api.weather().then(setWeather).catch(() => {}); }, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [ready]);

  function showToast(sev, msg) {
    setToast({ sev, msg, id: Math.random() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  }
  function canAdvance(status, r) {
    if (status === "Detected") return ["Security", "Supervisor", "Admin"].includes(r);
    if (status === "Reviewed") return ["Supervisor", "Admin"].includes(r);
    if (status === "Assigned") return ["Security", "Bylaw Officer", "Supervisor", "Admin"].includes(r);
    if (status === "Resolved") return ["Supervisor", "Admin"].includes(r);
    return false;
  }
  async function advance(id, extra) {
    try {
      const body = {};
      if (extra.assignedToId) body.assignedToId = extra.assignedToId;
      if (extra.assignedRole) body.assignedRole = extra.assignedRole;
      if (extra.note) body.note = extra.note;
      const updated = await api.advanceIncident(id, body);
      const adapted = adaptIncident({ ...updated, history: undefined });
      setIncidents((prev) => prev.map((inc) => (inc.id === id ? { ...inc, status: adapted.status, assignedRole: adapted.assignedRole, assignedTo: adapted.assignedTo, assignedToId: adapted.assignedToId } : inc)));
      // Refresh full detail (history) for the open drawer.
      if (selectedId === id) {
        const full = await api.incident(id);
        setIncidents((prev) => prev.map((inc) => (inc.id === id ? adaptIncident(full) : inc)));
      }
    } catch (err) {
      showToast("Critical", err.message || "Could not update the incident.");
    }
  }
  async function advanceMaintenance(id) {
    try {
      const updated = await api.advanceMaintenance(id);
      setMaintenance((prev) => prev.map((m) => (m.id === id ? adaptMaintenance(updated) : m)));
    } catch (err) {
      showToast("Critical", err.message || "Could not update the maintenance issue.");
    }
  }

  const selected = incidents.find((i) => i.id === selectedId) || null;
  const activeIncidents = incidents.filter((i) => i.status !== "Archived");
  const criticalToday = incidents.filter((i) => i.severity === "Critical" && now - i.detectedAt < 86400000).length;
  const avgResponseMin = useMemo(() => {
    const withBoth = incidents.filter((i) => i.history.find((h) => h.status === "Assigned") && i.history.find((h) => h.status === "Detected"));
    if (!withBoth.length) return 0;
    const total = withBoth.reduce((sum, i) => sum + (i.history.find((h) => h.status === "Assigned").at - i.history.find((h) => h.status === "Detected").at) / 60000, 0);
    return Math.round(total / withBoth.length);
  }, [incidents]);
  const locationCounts = useMemo(() => {
    const m = {}; LOCATIONS.forEach((l) => (m[l.id] = 0));
    incidents.forEach((i) => { if (now - i.detectedAt < 90 * 86400000) m[i.locationId] = (m[i.locationId] || 0) + 1; });
    return m;
  }, [incidents, now]);
  const hotspots = LOCATIONS.filter((l) => locationCounts[l.id] >= 8).length;
  const severityData = SEVERITIES.map((s) => ({ name: s, value: incidents.filter((i) => i.severity === s).length }));
  const resolved = incidents.filter((i) => i.status === "Resolved" || i.status === "Archived");

  const NAV = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "map", label: "Map & Twin", icon: MapIcon },
    { key: "cctv", label: "CCTV", icon: Video },
    { key: "sensors", label: "Sensors", icon: Radio },
    { key: "board", label: "Incidents", icon: ListChecks },
    { key: "maintenance", label: "Maintenance", icon: Wrench },
    { key: "analytics", label: "Analytics", icon: BarChart3 },
    { key: "executive", label: "Executive", icon: Landmark },
    { key: "locations", label: "Locations", icon: Building2 },
  ];

  if (loadError) {
    return (
      <div style={{ minHeight: "100vh", background: C.bg, color: C.text, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter', sans-serif", padding: 24 }}>
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <div style={{ color: C.critical, fontWeight: 600, marginBottom: 8 }}>Couldn't reach the API</div>
          <div style={{ color: C.textDim, fontSize: 14 }}>{loadError}</div>
          <div style={{ color: C.textFaint, fontSize: 12, marginTop: 12 }}>Check that the backend is running and VITE_API_URL is set correctly, then reload.</div>
        </div>
      </div>
    );
  }
  if (!ready) {
    return (
      <div style={{ minHeight: "100vh", background: C.bg, color: C.textDim, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter', sans-serif" }}>
        Loading Public Space Intelligence…
      </div>
    );
  }

  return (
    <div style={{ background: C.bg, color: C.text, fontFamily: "'Inter', sans-serif", minHeight: "100vh" }}>
      <style>{FONTS}{`
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-track { background: ${C.bgAlt}; }
        ::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 4px; }
        .disp { font-family: 'Space Grotesk', sans-serif; }
        .mono { font-family: 'JetBrains Mono', monospace; }
        .drawer-panel { width: 100%; }
        @media (min-width: 640px) { .drawer-panel { width: 460px; } }
        @keyframes pulseDot { 0%,100% { opacity:1; transform:scale(1);} 50% { opacity:0.4; transform:scale(1.6);} }
        @keyframes slideIn { from { opacity:0; transform: translateY(-6px);} to { opacity:1; transform: translateY(0);} }
        button { cursor: pointer; font-family: inherit; }
        button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid ${C.moss}; outline-offset: 2px; }
      `}</style>

      {/* ============ TOP BAR ============ */}
      <div style={{ borderBottom: "1px solid " + C.border, background: C.bgAlt }} className="sticky top-0 z-30 flex items-center justify-between px-4 md:px-6 h-16 gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div style={{ background: C.mossDim, border: "1px solid " + C.moss + "55" }} className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"><Trees size={18} color={C.moss} /></div>
          <div className="min-w-0">
            <div style={{ color: C.textFaint, letterSpacing: "0.15em", fontSize: 9 }} className="uppercase font-medium hidden sm:block">CivicAI Platform</div>
            <div style={{fontSize:15}} className="disp font-semibold leading-tight truncate">Public Space Intelligence</div>
          </div>
          <Pill color={C.moss} dim={C.mossDim} icon={Activity}><span className="hidden sm:inline">DEMO · </span>Simulated Data</Pill>
        </div>
        <div className="flex items-center gap-2 md:gap-3">
          {weather && (
            <div className="hidden xl:flex items-center gap-2 pr-2 mr-1" style={{ borderRight: "1px solid " + C.border, color: C.textDim }}>
              {React.createElement(getWeatherIcon(weather.condition), { size: 15, color: C.moss })}
              <span className="text-xs">{weather.condition} · {Math.round(Number(weather.temp_c))}°C</span>
            </div>
          )}
          <div className="hidden lg:flex items-center gap-2" style={{ color: C.textDim }}>
            <span className="mono text-xs">{fmtDate(new Date(now))}</span>
            <span style={{ color: C.border }}>|</span>
            <span className="mono text-sm" style={{ color: C.text }}>{fmtClock(new Date(now))}</span>
          </div>
          <button onClick={() => setBroadcast({})} style={{ background: C.criticalDim, border: "1px solid " + C.critical + "55", color: C.critical }} className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold"><Megaphone size={14} /> Broadcast</button>
          <button onClick={() => setView("board")} style={{ background: C.panel2, border: "1px solid " + C.border }} className="relative w-9 h-9 rounded-lg flex items-center justify-center">
            <Bell size={16} color={C.textDim} />
            {incidents.filter((i) => i.status === "Detected").length > 0 && <span style={{fontSize:9, background: C.critical }} className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center font-bold">{incidents.filter((i) => i.status === "Detected").length}</span>}
          </button>
          <div className="flex items-center gap-2 pl-1" style={{ borderLeft: "1px solid " + C.border }}>
            <Shield size={14} color={C.textDim} className="hidden sm:block" />
            <div className="hidden sm:block text-right">
              <div className="text-xs font-medium leading-tight">{user.name}</div>
              <div style={{ color: C.textFaint, fontSize: 10 }} className="mono leading-tight">{user.role}</div>
            </div>
            <button onClick={onLogout} style={{ background: C.panel2, border: "1px solid " + C.border, color: C.textDim }} className="text-xs font-medium rounded-lg px-2.5 py-2">
              Log out
            </button>
          </div>
        </div>
      </div>

      <div className="flex">
        {/* ============ NAV RAIL ============ */}
        <div style={{ height: "calc(100vh - 64px)", borderRight: "1px solid " + C.border, background: C.bgAlt }} className="w-16 md:w-52 shrink-0 py-4 flex flex-col gap-1 sticky top-16 overflow-y-auto">
          {NAV.map((n) => {
            const active = view === n.key;
            return (
              <button key={n.key} onClick={() => setView(n.key)} style={{ background: active ? C.mossDim : "transparent", color: active ? C.moss : C.textDim, borderLeft: active ? "2px solid " + C.moss : "2px solid transparent" }} className="flex items-center gap-3 px-4 md:px-5 py-2.5 mx-1 rounded-r-lg md:rounded-lg text-sm font-medium justify-center md:justify-start transition-colors">
                <n.icon size={17} /><span className="hidden md:inline">{n.label}</span>
              </button>
            );
          })}
          <div className="mt-auto px-4 md:px-5 hidden md:block">
            <div style={{fontSize:10, borderTop: "1px solid " + C.border, color: C.textFaint }} className="pt-3 mono leading-relaxed">{LOCATIONS.length} locations monitored<br />{OFFICERS.filter((o) => o.onDuty).length} officers on duty</div>
          </div>
        </div>

        {/* ============ MAIN ============ */}
        <div className="flex-1 min-w-0 p-4 md:p-6">
          {view === "overview" && <Overview incidents={incidents} now={now} activeIncidents={activeIncidents} criticalToday={criticalToday} avgResponseMin={avgResponseMin} hotspots={hotspots} severityData={severityData} setSelectedId={setSelectedId} setView={setView} weather={weather} />}
          {view === "map" && <MapTwinView incidents={incidents} sensors={sensors} now={now} mapFilter={mapFilter} setMapFilter={setMapFilter} mapMode={mapMode} setMapMode={setMapMode} selectedLoc={selectedLoc} setSelectedLoc={setSelectedLoc} setSelectedId={setSelectedId} locationCounts={locationCounts} weather={weather} setCamera={setCamera} />}
          {view === "cctv" && <CCTVView setCamera={setCamera} incidents={incidents} />}
          {view === "sensors" && <SensorsView sensors={sensors} now={now} />}
          {view === "board" && <BoardView incidents={incidents} now={now} role={role} setSelectedId={setSelectedId} boardFilter={boardFilter} setBoardFilter={setBoardFilter} />}
          {view === "maintenance" && <MaintenanceView maintenance={maintenance} now={now} advanceMaintenance={advanceMaintenance} role={role} />}
          {view === "analytics" && <AnalyticsView />}
          {view === "executive" && <ExecutiveView incidents={incidents} now={now} avgResponseMin={avgResponseMin} locationCounts={locationCounts} resolved={resolved} />}
          {view === "locations" && <LocationsView locationCounts={locationCounts} sensors={sensors} incidents={incidents} now={now} />}
        </div>
      </div>

      {selected && <IncidentDrawer incident={selected} onClose={() => setSelectedId(null)} role={role} now={now} canAdvance={canAdvance} advance={advance} setEvidence={setEvidence} setCamera={setCamera} setBroadcast={setBroadcast} />}
      {evidence && <ClipModal item={evidence} onClose={() => setEvidence(null)} />}
      {camera && <CameraModal cam={camera} onClose={() => setCamera(null)} />}
      {broadcast && <BroadcastModal context={broadcast} onClose={() => setBroadcast(null)} showToast={showToast} />}

      {toast && (
        <div style={{ animation: "slideIn 0.25s ease", background: C.panel2, border: "1px solid " + SEVERITY_COLOR[toast.sev] + "66" }} className="fixed top-20 right-4 md:right-6 z-50 rounded-xl px-4 py-3 flex items-center gap-3 shadow-2xl max-w-sm">
          <span style={{ background: SEVERITY_COLOR[toast.sev], animation: "pulseDot 1.4s infinite" }} className="w-2.5 h-2.5 rounded-full shrink-0" />
          <div className="min-w-0">
            <div style={{ color: SEVERITY_COLOR[toast.sev], fontSize: 10 }} className="uppercase font-semibold mono">{toast.sev} · Live Update</div>
            <div className="text-sm truncate">{toast.msg}</div>
          </div>
          <button onClick={() => setToast(null)} style={{ color: C.textFaint }}><X size={14} /></button>
        </div>
      )}
    </div>
  );
}

/* ============================== OVERVIEW ============================== */
function Overview({ incidents, now, activeIncidents, criticalToday, avgResponseMin, hotspots, severityData, setSelectedId, setView, weather }) {
  const kpis = [
    { label: "Active Incidents", value: activeIncidents.length, icon: Activity, color: C.cyan },
    { label: "Critical Alerts (24h)", value: criticalToday, icon: ShieldAlert, color: C.critical },
    { label: "Avg. Time to Dispatch", value: avgResponseMin + "m", icon: Clock, color: C.amber },
    { label: "Repeat Hotspots (90d)", value: hotspots, icon: RotateCcw, color: C.violet },
    { label: "Officers On Duty", value: OFFICERS.filter((o) => o.onDuty).length, icon: UserCheck, color: C.moss },
  ];
  const feed = incidents.slice(0, 8);
  return (
    <div className="space-y-5">
      <div style={{ background: "linear-gradient(135deg, " + C.panel2 + ", " + C.panel + ")", border: "1px solid " + C.border }} className="relative overflow-hidden rounded-2xl p-6 md:p-8">
        <TopoBackground opacity={0.28} />
        <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div style={{ color: C.moss, letterSpacing: "0.15em", fontSize: 11 }} className="uppercase font-semibold mono mb-2">Public Space Command Centre</div>
            <h1 className="disp text-2xl md:text-3xl font-semibold max-w-xl leading-snug">AI-assisted awareness for every park and community centre.</h1>
            <p style={{ color: C.textDim }} className="mt-2 max-w-lg text-sm">Live sensors feed a single workflow — smart dispatch, risk scoring, and repeat-pattern intelligence run on every incident, from first detection to closed case.</p>
          </div>
          <div style={{ background: C.panel2 + "cc", border: "1px solid " + C.border }} className="rounded-xl p-3 flex items-center gap-3 shrink-0">
            {weather && (
              <>
                {React.createElement(getWeatherIcon(weather.condition), { size: 22, color: C.moss })}
                <div>
                  <div className="text-sm font-medium">{weather.condition} · {Math.round(Number(weather.temp_c))}°C</div>
                  <div style={{ color: C.textFaint, fontSize: 10 }} className="mono">Visibility: {weather.visibility}</div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {kpis.map((k) => (
          <Card key={k.label} style={{ padding: "16px" }}>
            <div className="flex items-center justify-between mb-3"><div style={{ background: k.color + "1F" }} className="w-8 h-8 rounded-lg flex items-center justify-center"><k.icon size={15} color={k.color} /></div></div>
            <div className="disp text-2xl font-semibold">{k.value}</div>
            <div style={{ color: C.textFaint }} className="text-xs mt-0.5">{k.label}</div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card style={{ padding: "18px" }} className="lg:col-span-2">
          <SectionLabel right={<button onClick={() => setView("board")} style={{ color: C.moss }} className="text-xs flex items-center gap-1 font-medium">View board <ChevronRight size={13} /></button>}>Live Alert Feed</SectionLabel>
          <div style={{ maxHeight: 380 }} className="space-y-1.5 overflow-y-auto pr-1">
            {feed.map((inc) => {
              const T = TYPE_INFO[inc.typeKey];
              return (
                <button key={inc.id} onClick={() => setSelectedId(inc.id)} style={{ background: C.panel2, border: "1px solid " + C.border }} className="w-full flex items-center gap-3 p-2.5 rounded-lg text-left hover:brightness-110 transition">
                  <span style={{ background: SEVERITY_DIM[inc.severity] }} className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"><T.icon size={14} color={SEVERITY_COLOR[inc.severity]} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm truncate">{T.label} <span style={{ color: C.textFaint }}>· {locName(inc.locationId)}</span></div>
                    <div style={{ color: C.textFaint, fontSize: 11 }} className="mono">{relTime(inc.detectedAt, now)}</div>
                  </div>
                  <Pill color={STATUS_COLOR[inc.status]} dim={STATUS_DIM[inc.status]}>{inc.status}</Pill>
                </button>
              );
            })}
          </div>
        </Card>
        <Card style={{ padding: "18px" }}>
          <SectionLabel>Severity Breakdown</SectionLabel>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={severityData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={72} paddingAngle={3}>
                  {severityData.map((d, i) => <Cell key={i} fill={SEVERITY_COLOR[d.name]} stroke="none" />)}
                </Pie>
                <Tooltip contentStyle={{ background: C.panel2, border: "1px solid " + C.border, borderRadius: 8, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {severityData.map((d) => <div key={d.name} className="flex items-center gap-2 text-xs"><span style={{ background: SEVERITY_COLOR[d.name] }} className="w-2 h-2 rounded-full" /><span style={{ color: C.textDim }}>{d.name}</span><span className="ml-auto mono">{d.value}</span></div>)}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ============================== MAP + HEAT MAP + DIGITAL TWIN ============================== */
function MapTwinView({ incidents, sensors, now, mapFilter, setMapFilter, mapMode, setMapMode, selectedLoc, setSelectedLoc, setSelectedId, locationCounts, weather, setCamera }) {
  const filtered = mapFilter === "All" ? incidents : incidents.filter((i) => i.severity === mapFilter);
  const activeByLoc = {};
  filtered.forEach((i) => { if (i.status !== "Archived") { activeByLoc[i.locationId] = activeByLoc[i.locationId] || []; activeByLoc[i.locationId].push(i); } });
  function pinColor(locId) {
    const items = activeByLoc[locId];
    if (!items || !items.length) return C.gray;
    const order = ["Critical", "High", "Medium", "Low"]; let top = "Low";
    items.forEach((i) => { if (order.indexOf(i.severity) < order.indexOf(top)) top = i.severity; });
    return SEVERITY_COLOR[top];
  }
  const maxCount = Math.max(1, ...LOCATIONS.map((l) => locationCounts[l.id] || 0));

  const [patrolData, setPatrolData] = useState(null);
  useEffect(() => {
    if (mapMode !== "heat") return;
    let cancelled = false;
    api.patrolHeatmap().then((d) => { if (!cancelled) setPatrolData(d); }).catch(() => {});
    return () => { cancelled = true; };
  }, [mapMode]);
  const patrolRanked = (patrolData || []).slice(0, 5);

  const loc = selectedLoc ? locObj(selectedLoc) : null;
  const locIncidents = loc ? incidents.filter((i) => i.locationId === loc.id).slice(0, 6) : [];
  const s = loc ? sensors[loc.id] : null;
  const [intel, setIntel] = useState(null);
  useEffect(() => {
    if (!selectedLoc) { setIntel(null); return; }
    let cancelled = false;
    api.location(selectedLoc).then((d) => { if (!cancelled) setIntel(d.intel); }).catch(() => { if (!cancelled) setIntel(null); });
    return () => { cancelled = true; };
  }, [selectedLoc]);
  const nearestCam = loc ? CAMERAS.find((c) => c.locationId === loc.id) : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="disp text-xl font-semibold">Map &amp; Digital Twin</h2>
          <p style={{ color: C.textFaint }} className="text-xs mt-0.5">Tactical view, patrol heat map, and a live 3D twin of all monitored sites</p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {[{ k: "live", label: "Live Incidents", icon: MapIcon }, { k: "heat", label: "Patrol Heat Map", icon: Target }, { k: "twin", label: "Digital Twin", icon: Boxes }].map((m) => (
            <button key={m.k} onClick={() => setMapMode(m.k)} style={{ background: mapMode === m.k ? C.mossDim : C.panel2, color: mapMode === m.k ? C.moss : C.textDim, border: "1px solid " + C.border }} className="px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5"><m.icon size={12} />{m.label}</button>
          ))}
        </div>
      </div>

      {mapMode === "live" && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {["All", ...SEVERITIES].map((sev) => (
            <button key={sev} onClick={() => setMapFilter(sev)} style={{ background: mapFilter === sev ? (sev === "All" ? C.mossDim : SEVERITY_DIM[sev]) : C.panel2, color: mapFilter === sev ? (sev === "All" ? C.moss : SEVERITY_COLOR[sev]) : C.textDim, border: "1px solid " + C.border }} className="px-3 py-1.5 rounded-full text-xs font-medium">{sev}</button>
          ))}
          {weather && <span style={{ color: C.textFaint }} className="text-xs ml-2 flex items-center gap-1.5">{React.createElement(getWeatherIcon(weather.condition), { size: 13, color: C.moss })}{weather.note}</span>}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card style={{ padding: "10px" }} className="xl:col-span-2 relative overflow-hidden">
          <div style={{ background: C.bgAlt, minHeight: 480, perspective: mapMode === "twin" ? "900px" : "none" }} className="relative rounded-lg overflow-hidden w-full h-full">
            <div style={{ transform: mapMode === "twin" ? "rotateX(38deg) scale(1.05)" : "none", transformStyle: "preserve-3d", transition: "transform 0.6s ease", height: "100%" }} className="relative">
              <TopoBackground opacity={mapMode === "heat" ? 0.15 : 0.45} />
              {["North District", "Riverside District", "West District", "Central District", "East District", "South District"].map((z) => {
                const positions = { "North District": [10, 3], "Riverside District": [60, 3], "West District": [3, 48], "Central District": [40, 30], "East District": [78, 48], "South District": [30, 82] };
                return <div key={z} style={{fontSize:10, left: positions[z][0] + "%", top: positions[z][1] + "%", color: C.textFaint }} className="absolute mono uppercase tracking-wider pointer-events-none">{z}</div>;
              })}

              {mapMode === "heat" && LOCATIONS.map((l) => {
                const count = locationCounts[l.id] || 0;
                const intensity = count / maxCount;
                const size = 40 + intensity * 110;
                return <div key={l.id} style={{ left: l.x + "%", top: l.y + "%", width: size, height: size, background: `radial-gradient(circle, ${C.critical}55 0%, ${C.amber}33 45%, transparent 75%)` }} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none" />;
              })}

              {LOCATIONS.map((l) => {
                const color = pinColor(l.id);
                const hasActive = activeByLoc[l.id] && activeByLoc[l.id].length;
                const isHot = (locationCounts[l.id] || 0) >= 8;
                return (
                  <button key={l.id} onClick={() => setSelectedLoc(l.id)} style={{ left: l.x + "%", top: l.y + "%" }} className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group">
                    {mapMode === "twin" && <span style={{ background: C.borderLight, height: 14 + (locationCounts[l.id] || 0), width: 2 }} className="absolute bottom-2" />}
                    {isHot && mapMode !== "heat" && <span style={{ border: "1px solid " + C.ember, opacity: 0.6 }} className="absolute w-7 h-7 rounded-full" />}
                    <span style={{ background: mapMode === "heat" ? C.gold : color, boxShadow: hasActive ? "0 0 0 4px " + color + "33" : "none", animation: hasActive ? "pulseDot 2s infinite" : "none" }} className="w-3 h-3 rounded-full border border-black/30 z-10" />
                    <span style={{fontSize:10, background: C.panel2, border: "1px solid " + C.border, color: C.text }} className="opacity-0 group-hover:opacity-100 transition absolute top-4 whitespace-nowrap px-2 py-1 rounded-md pointer-events-none z-20">{l.name}{mapMode === "heat" ? " · " + (locationCounts[l.id] || 0) + " (90d)" : ""}</span>
                  </button>
                );
              })}
            </div>
            <div style={{ background: C.panel2 + "cc", border: "1px solid " + C.border }} className="absolute bottom-3 left-3 rounded-lg px-3 py-2 flex items-center gap-3 flex-wrap">
              {mapMode !== "heat" ? SEVERITIES.map((sev) => <div key={sev} className="flex items-center gap-1.5" style={{fontSize:10, color: C.textDim }}><span style={{ background: SEVERITY_COLOR[sev] }} className="w-2 h-2 rounded-full" /> {sev}</div>) : <div style={{ color: C.textDim }} className="">Marker size &amp; glow = incident density, last 90 days</div>}
              {mapMode === "twin" && <div style={{fontSize:10, color: C.textDim }} className="flex items-center gap-1"><Boxes size={11} /> Beta — pseudo-3D live twin</div>}
            </div>
          </div>
        </Card>

        <Card style={{ padding: "18px" }}>
          {mapMode === "heat" && !loc && (
            <div>
              <SectionLabel right={<Pill color={C.moss} dim={C.mossDim} icon={Sparkles}>Live from API</Pill>}>AI Recommended Patrol Route</SectionLabel>
              {!patrolData && <div style={{ color: C.textFaint }} className="text-xs py-6 text-center">Loading recommendation from the API…</div>}
              <div className="space-y-2">
                {patrolRanked.map((r, i) => (
                  <div key={r.locationId} style={{ background: C.panel2, border: "1px solid " + C.border }} className="rounded-lg p-3">
                    <div className="flex items-center gap-2">
                      <span style={{fontSize:10, background: C.mossDim, color: C.moss }} className="w-5 h-5 rounded-full flex items-center justify-center font-bold shrink-0">{i + 1}</span>
                      <span className="text-sm font-medium truncate">{r.name}</span>
                    </div>
                    <div style={{fontSize:11, color: C.textFaint }} className="mt-1 pl-7">{r.count90} incidents · peak {r.peak}</div>
                  </div>
                ))}
              </div>
              <div style={{fontSize:11, color: C.textFaint }} className="mt-3">Ranked by 90-day incident density and peak-time concentration. Prioritize the top locations during their listed peak windows.</div>
            </div>
          )}
          {mapMode !== "heat" && !loc && (
            <div style={{ color: C.textFaint }} className="h-full flex flex-col items-center justify-center text-center py-16 gap-2">
              <MapPin size={22} /><p className="text-sm">Select a marker to see live sensor data, repeat-incident intelligence, and the nearest camera.</p>
            </div>
          )}
          {loc && mapMode !== "heat" && (
            <div>
              <div className="flex items-start justify-between">
                <div><div style={{ color: C.textFaint, fontSize: 10 }} className="uppercase mono">{loc.zone} · {loc.type}</div><h3 className="disp text-lg font-semibold">{loc.name}</h3></div>
                <button onClick={() => setSelectedLoc(null)} style={{ color: C.textFaint }}><X size={16} /></button>
              </div>
              {s && (
                <div className="mt-4 space-y-3">
                  <GaugeBar label="Decibel Level" value={s.decibel} limit={loc.decibelLimit} unit="dB" icon={Volume2} />
                  <GaugeBar label="Vehicle Speed" value={s.speed} limit={loc.speedLimit} unit=" km/h" icon={Gauge} />
                  <div className="flex gap-2 pt-1 flex-wrap">
                    <Pill color={s.fireworks ? C.critical : C.gray} dim={s.fireworks ? C.criticalDim : C.grayDim} icon={Flame}>{s.fireworks ? "Fireworks Active" : "No Fireworks"}</Pill>
                    <Pill color={s.afterHours ? C.amber : C.gray} dim={s.afterHours ? C.amberDim : C.grayDim} icon={Moon}>{s.afterHours ? "After-Hours Activity" : "Within Hours"}</Pill>
                  </div>
                </div>
              )}
              {nearestCam && <button onClick={() => setCamera(nearestCam)} style={{ background: C.panel2, border: "1px solid " + C.border, color: C.text }} className="w-full mt-3 flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium"><Video size={13} color={C.moss} /> View Nearest Camera <span style={{ color: C.textFaint }} className="ml-auto mono">{nearestCam.id}</span></button>}
              <div style={{ borderTop: "1px solid " + C.border }} className="mt-4 pt-3">
                <SectionLabel right={<Pill color={C.moss} dim={C.mossDim} icon={Sparkles}>Live from API</Pill>}>Repeat Incident Intelligence</SectionLabel>
                {!intel && <div style={{ color: C.textFaint }} className="text-xs">Loading…</div>}
                {intel && (
                  <div style={{ background: C.violetDim, border: "1px solid " + C.violet + "44" }} className="rounded-lg p-2.5 text-xs space-y-1">
                    <div><span style={{ color: C.violet }} className="font-semibold">{intel.count90}</span> <span style={{ color: C.textDim }}>incidents in the last 90 days</span></div>
                    <div style={{ color: C.textDim }}>Peak time: <span style={{ color: C.text }}>{intel.peak}</span></div>
                    <div style={{ color: C.textDim }}>{intel.pattern}</div>
                  </div>
                )}
              </div>
              <div style={{ borderTop: "1px solid " + C.border }} className="mt-3 pt-3">
                <SectionLabel>Recent Incidents</SectionLabel>
                <div className="space-y-1.5">
                  {locIncidents.length === 0 && <p style={{ color: C.textFaint }} className="text-xs">No incidents recorded at this location.</p>}
                  {locIncidents.map((inc) => { const T = TYPE_INFO[inc.typeKey]; return (
                    <button key={inc.id} onClick={() => setSelectedId(inc.id)} style={{ background: C.panel2 }} className="w-full flex items-center gap-2 p-2 rounded-lg text-left">
                      <T.icon size={13} color={SEVERITY_COLOR[inc.severity]} /><span className="text-xs truncate flex-1">{T.label}</span><Pill color={STATUS_COLOR[inc.status]} dim={STATUS_DIM[inc.status]}>{inc.status}</Pill>
                    </button>
                  ); })}
                </div>
              </div>
            </div>
          )}
          {loc && mapMode === "heat" && (
            <div>
              <div className="flex items-start justify-between mb-2"><h3 className="disp text-lg font-semibold">{loc.name}</h3><button onClick={() => setSelectedLoc(null)} style={{ color: C.textFaint }}><X size={16} /></button></div>
              {intel && <div style={{ color: C.textDim }} className="text-xs">{intel.count90} incidents in 90 days · peak {intel.peak}</div>}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ============================== CCTV ============================== */
function CCTVView({ setCamera, incidents }) {
  const activeLocs = new Set(incidents.filter((i) => i.status !== "Archived").map((i) => i.locationId));
  return (
    <div className="space-y-4">
      <div>
        <h2 className="disp text-xl font-semibold">Live CCTV Integration</h2>
        <p style={{ color: C.textFaint }} className="text-xs mt-0.5">{CAMERAS.length} municipal camera feeds connected across {LOCATIONS.length} sites (simulated for demo)</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {CAMERAS.map((cam) => {
          const flagged = activeLocs.has(cam.locationId);
          return (
            <Card key={cam.id} style={{ padding: "10px", borderColor: flagged ? C.critical + "55" : C.border }}>
              <button onClick={() => setCamera(cam)} style={{ background: "linear-gradient(135deg,#1b2620,#0c130f)" }} className="relative w-full h-32 rounded-lg overflow-hidden flex items-center justify-center group">
                <TopoBackground opacity={0.25} />
                <span style={{ background: C.panel2 + "cc", border: "1px solid " + C.border }} className="w-10 h-10 rounded-full flex items-center justify-center relative z-10 group-hover:scale-105 transition"><Play size={16} color={C.moss} /></span>
                <span style={{ background: C.critical, color: "#fff", fontSize: 9 }} className="absolute top-2 left-2 px-1.5 py-0.5 rounded font-semibold flex items-center gap-1"><span style={{ animation: "pulseDot 1.4s infinite" }} className="w-1.5 h-1.5 rounded-full bg-white" /> LIVE</span>
                {flagged && <span style={{ background: C.criticalDim, color: C.critical, border: "1px solid " + C.critical + "55", fontSize: 9 }} className="absolute top-2 right-2 px-1.5 py-0.5 rounded font-semibold">ACTIVE CASE</span>}
              </button>
              <div className="px-1 pt-2">
                <div className="text-xs font-medium truncate">{cam.label}</div>
                <div style={{ color: C.textFaint, fontSize: 10 }} className="mono mt-0.5">{cam.id} · {locName(cam.locationId)}</div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ============================== SENSORS ============================== */
function SensorsView({ sensors, now }) {
  return (
    <div className="space-y-4">
      <div><h2 className="disp text-xl font-semibold">Sensor Network</h2><p style={{ color: C.textFaint }} className="text-xs mt-0.5">Live decibel, speed, fireworks, and after-hours monitoring · updates every few seconds (simulated)</p></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {LOCATIONS.map((l) => {
          const s = sensors[l.id]; if (!s) return null;
          const breach = s.decibel > l.decibelLimit || s.speed > l.speedLimit || s.fireworks;
          return (
            <Card key={l.id} style={{ padding: "16px", borderColor: breach ? C.critical + "66" : C.border }}>
              <div className="flex items-start justify-between mb-3">
                <div><div style={{ color: C.textFaint, fontSize: 10 }} className="uppercase mono">{l.zone}</div><div className="text-sm font-semibold">{l.name}</div></div>
                <span style={{ background: breach ? C.criticalDim : C.mossDim, color: breach ? C.critical : C.moss, fontSize: 10 }} className="px-2 py-1 rounded-full font-medium whitespace-nowrap">{breach ? "Threshold Breach" : "Nominal"}</span>
              </div>
              <div className="space-y-3"><GaugeBar label="Decibel Level" value={s.decibel} limit={l.decibelLimit} unit="dB" icon={Volume2} /><GaugeBar label="Vehicle Speed" value={s.speed} limit={l.speedLimit} unit=" km/h" icon={Gauge} /></div>
              <div className="flex items-center gap-2 mt-3 flex-wrap"><Pill color={s.fireworks ? C.critical : C.gray} dim={s.fireworks ? C.criticalDim : C.grayDim} icon={Flame}>Fireworks</Pill><Pill color={s.afterHours ? C.amber : C.gray} dim={s.afterHours ? C.amberDim : C.grayDim} icon={Moon}>After-Hours</Pill></div>
              <div style={{ color: C.textFaint, borderTop: "1px solid " + C.border, fontSize: 10 }} className="mt-3 pt-2 mono flex items-center gap-1.5"><RefreshCw size={10} /> updated {relTime(s.updatedAt, now)}</div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ============================== BOARD ============================== */
function BoardView({ incidents, now, role, setSelectedId, boardFilter, setBoardFilter }) {
  const filtered = incidents.filter((i) => {
    if (boardFilter.type !== "All" && i.typeKey !== boardFilter.type) return false;
    if (boardFilter.severity !== "All" && i.severity !== boardFilter.severity) return false;
    if (boardFilter.q && !locName(i.locationId).toLowerCase().includes(boardFilter.q.toLowerCase())) return false;
    return true;
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h2 className="disp text-xl font-semibold">Incident Workflow</h2><p style={{ color: C.textFaint }} className="text-xs mt-0.5">Signed in as <span style={{ color: C.moss }}>{role}</span> · Detected → Reviewed → Assigned → Resolved → Archived</p></div>
        <div className="flex items-center gap-2 flex-wrap">
          <div style={{ background: C.panel2, border: "1px solid " + C.border }} className="flex items-center gap-2 px-3 py-2 rounded-lg"><Search size={13} color={C.textFaint} /><input value={boardFilter.q} onChange={(e) => setBoardFilter({ ...boardFilter, q: e.target.value })} placeholder="Search location..." style={{ background: "transparent", color: C.text }} className="text-xs outline-none w-28" /></div>
          <select value={boardFilter.severity} onChange={(e) => setBoardFilter({ ...boardFilter, severity: e.target.value })} style={{ background: C.panel2, border: "1px solid " + C.border, color: C.text }} className="text-xs rounded-lg px-2.5 py-2"><option>All</option>{SEVERITIES.map((s) => <option key={s}>{s}</option>)}</select>
          <select value={boardFilter.type} onChange={(e) => setBoardFilter({ ...boardFilter, type: e.target.value })} style={{ background: C.panel2, border: "1px solid " + C.border, color: C.text }} className="text-xs rounded-lg px-2.5 py-2"><option value="All">All Types</option>{Object.keys(TYPE_INFO).map((k) => <option key={k} value={k}>{TYPE_INFO[k].label}</option>)}</select>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {STAGES.map((stage) => {
          const items = filtered.filter((i) => i.status === stage).sort((a, b) => b.detectedAt - a.detectedAt);
          return (
            <div key={stage} className="min-w-0">
              <div className="flex items-center gap-2 mb-2 px-1"><span style={{ background: STATUS_COLOR[stage] }} className="w-2 h-2 rounded-full" /><span className="text-xs font-semibold">{stage}</span><span style={{ color: C.textFaint }} className="text-xs mono ml-auto">{items.length}</span></div>
              <div style={{ maxHeight: "70vh", minHeight: 200, background: C.bgAlt, border: "1px solid " + C.border }} className="rounded-xl p-2 space-y-2 overflow-y-auto">
                {items.map((inc) => {
                  const T = TYPE_INFO[inc.typeKey];
                  return (
                    <button key={inc.id} onClick={() => setSelectedId(inc.id)} style={{ background: C.panel, border: "1px solid " + C.border }} className="w-full text-left rounded-lg p-3 hover:brightness-110 transition">
                      <div className="flex items-center justify-between mb-1.5"><Pill color={SEVERITY_COLOR[inc.severity]} dim={SEVERITY_DIM[inc.severity]}>{inc.severity}</Pill><span style={{ color: C.textFaint, fontSize: 10 }} className="mono">{inc.id}</span></div>
                      <div className="flex items-center gap-1.5 mb-1"><T.icon size={13} color={C.textDim} /><span className="text-xs font-medium">{T.label}</span></div>
                      <div style={{ color: C.textFaint, fontSize: 11 }} className="truncate">{locName(inc.locationId)}</div>
                      <div style={{ color: C.textFaint, borderTop: "1px solid " + C.border, fontSize: 10 }} className="mono mt-2 pt-1.5 flex items-center justify-between"><span>{relTime(inc.detectedAt, now)}</span>{inc.assignedTo && <span style={{ maxWidth: 80 }} className="truncate">{inc.assignedTo}</span>}</div>
                    </button>
                  );
                })}
                {items.length === 0 && <div style={{fontSize:11, color: C.textFaint }} className="text-center py-6">No incidents</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================== MAINTENANCE ============================== */
function MaintenanceView({ maintenance, now, advanceMaintenance, role }) {
  const canManage = ["Admin", "Supervisor"].includes(role);
  return (
    <div className="space-y-4">
      <div><h2 className="disp text-xl font-semibold">Maintenance Detection</h2><p style={{ color: C.textFaint }} className="text-xs mt-0.5">The same sensor and camera network flags facility issues — broken lights, overflowing bins, graffiti, fallen trees, and damaged benches</p></div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {MAINT_STAGES.map((stage) => {
          const items = maintenance.filter((m) => m.status === stage).sort((a, b) => a.reportedAt - b.reportedAt);
          return (
            <div key={stage}>
              <div className="flex items-center gap-2 mb-2 px-1"><span style={{ background: MAINT_COLOR[stage] }} className="w-2 h-2 rounded-full" /><span className="text-xs font-semibold">{stage}</span><span style={{ color: C.textFaint }} className="text-xs mono ml-auto">{items.length}</span></div>
              <div style={{ background: C.bgAlt, border: "1px solid " + C.border, minHeight: 160 }} className="rounded-xl p-2 space-y-2">
                {items.map((m) => {
                  const M = MAINT_INFO[m.typeKey];
                  return (
                    <div key={m.id} style={{ background: C.panel, border: "1px solid " + C.border }} className="rounded-lg p-3">
                      <div className="flex items-center gap-1.5 mb-1"><M.icon size={13} color={C.amber} /><span className="text-xs font-medium">{M.label}</span></div>
                      <div style={{ color: C.textFaint, fontSize: 11 }} className="truncate">{locName(m.locationId)}</div>
                      <div style={{ color: C.textFaint, fontSize: 10 }} className="mono mt-1">{relTime(m.reportedAt, now)}</div>
                      {canManage && stage !== "Resolved" && <button onClick={() => advanceMaintenance(m.id)} style={{fontSize:11, background: C.mossDim, color: C.moss, marginTop: 8 }} className="w-full font-medium py-1.5 rounded-md">{stage === "Reported" ? "Schedule Repair" : "Mark Resolved"}</button>}
                    </div>
                  );
                })}
                {items.length === 0 && <div style={{fontSize:11, color: C.textFaint }} className="text-center py-6">Nothing here</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================== ANALYTICS ============================== */
function AnalyticsView() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.analyticsSummary()
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, []);

  if (error) {
    return <div style={{ color: C.textFaint }} className="text-sm py-16 text-center">Couldn't load analytics from the API.</div>;
  }
  if (!data) {
    return <div style={{ color: C.textFaint }} className="text-sm py-16 text-center">Loading analytics from the API…</div>;
  }

  const resRate = data.total ? Math.round((data.resolved / data.total) * 100) : 0;
  const criticalCount = (data.bySeverity.find((s) => s.severity === "Critical") || { c: 0 }).c;
  const severityData = SEVERITIES.map((s) => ({ name: s, value: (data.bySeverity.find((x) => x.severity === s) || { c: 0 }).c }));
  const typeData = Object.keys(TYPE_INFO).map((k) => ({ name: TYPE_INFO[k].label, value: (data.byType.find((x) => x.type_key === k) || { c: 0 }).c }));
  const locData = data.topLocations.map((l) => ({ name: (l.name || "").replace(" Community Centre", " CC").replace(" Park", ""), value: l.c }));
  const dayData = data.last14Days.map((d) => ({ name: fmtShortDate(new Date(d.day)), value: d.c }));
  const resTimeData = SEVERITIES.map((sev) => {
    const row = data.avgResolutionHoursBySeverity.find((x) => x.severity === sev);
    return { name: sev, value: row && row.avg_hours ? Math.round(Number(row.avg_hours) * 10) / 10 : 0 };
  });

  return (
    <div className="space-y-4">
      <div>
        <h2 className="disp text-xl font-semibold">Analytics</h2>
        <p style={{ color: C.textFaint }} className="text-xs mt-0.5">Trends across all monitored parks and community centres <span style={{ color: C.moss }}>· live from GET /api/analytics/summary</span></p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[{ label: "Total Incidents", value: data.total, icon: Activity, color: C.cyan }, { label: "Resolution Rate", value: resRate + "%", icon: CheckCircle2, color: C.moss }, { label: "Avg. Dispatch Time", value: data.avgDispatchMinutes + "m", icon: Clock, color: C.amber }, { label: "Critical Cases", value: criticalCount, icon: ShieldAlert, color: C.critical }].map((k) => (
          <Card key={k.label} style={{ padding: "16px" }}><div style={{ background: k.color + "1F" }} className="w-8 h-8 rounded-lg flex items-center justify-center mb-3"><k.icon size={15} color={k.color} /></div><div className="disp text-2xl font-semibold">{k.value}</div><div style={{ color: C.textFaint }} className="text-xs mt-0.5">{k.label}</div></Card>
        ))}
      </div>
      <Card style={{ padding: "18px" }}>
        <SectionLabel>Incidents · Last 14 Days</SectionLabel>
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dayData}>
              <defs><linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.moss} stopOpacity={0.5} /><stop offset="100%" stopColor={C.moss} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke={C.border} vertical={false} /><XAxis dataKey="name" stroke={C.textFaint} tick={{ fontSize: 10 }} interval={1} /><YAxis stroke={C.textFaint} tick={{ fontSize: 10 }} allowDecimals={false} />
              <Tooltip contentStyle={{ background: C.panel2, border: "1px solid " + C.border, borderRadius: 8, fontSize: 12 }} /><Area type="monotone" dataKey="value" stroke={C.moss} fill="url(#areaFill)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card style={{ padding: "18px" }}>
          <SectionLabel>Incidents by Type</SectionLabel>
          <div style={{ height: 260 }}><ResponsiveContainer width="100%" height="100%"><BarChart data={typeData} layout="vertical" margin={{ left: 10 }}><CartesianGrid stroke={C.border} horizontal={false} /><XAxis type="number" stroke={C.textFaint} tick={{ fontSize: 10 }} allowDecimals={false} /><YAxis type="category" dataKey="name" stroke={C.textFaint} tick={{ fontSize: 10 }} width={120} /><Tooltip contentStyle={{ background: C.panel2, border: "1px solid " + C.border, borderRadius: 8, fontSize: 12 }} /><Bar dataKey="value" fill={C.cyan} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
        </Card>
        <Card style={{ padding: "18px" }}>
          <SectionLabel>Top Locations (90d)</SectionLabel>
          <div style={{ height: 260 }}><ResponsiveContainer width="100%" height="100%"><BarChart data={locData} layout="vertical" margin={{ left: 10 }}><CartesianGrid stroke={C.border} horizontal={false} /><XAxis type="number" stroke={C.textFaint} tick={{ fontSize: 10 }} allowDecimals={false} /><YAxis type="category" dataKey="name" stroke={C.textFaint} tick={{ fontSize: 10 }} width={110} /><Tooltip contentStyle={{ background: C.panel2, border: "1px solid " + C.border, borderRadius: 8, fontSize: 12 }} /><Bar dataKey="value" fill={C.amber} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
        </Card>
      </div>
      <Card style={{ padding: "18px" }}>
        <SectionLabel>Average Resolution Time by Severity (hrs)</SectionLabel>
        <div style={{ height: 200 }}><ResponsiveContainer width="100%" height="100%"><BarChart data={resTimeData}><CartesianGrid stroke={C.border} vertical={false} /><XAxis dataKey="name" stroke={C.textFaint} tick={{ fontSize: 11 }} /><YAxis stroke={C.textFaint} tick={{ fontSize: 10 }} /><Tooltip contentStyle={{ background: C.panel2, border: "1px solid " + C.border, borderRadius: 8, fontSize: 12 }} /><Bar dataKey="value" radius={[4, 4, 0, 0]}>{resTimeData.map((d, i) => <Cell key={i} fill={SEVERITY_COLOR[d.name]} />)}</Bar></BarChart></ResponsiveContainer></div>
      </Card>
    </div>
  );
}

/* ============================== EXECUTIVE ============================== */
function ExecutiveView({ incidents, now, avgResponseMin, locationCounts, resolved }) {
  const monthly = useMemo(() => {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now); d.setMonth(d.getMonth() - i);
      const label = d.toLocaleDateString("en-US", { month: "short" });
      const monthItems = incidents.filter((inc) => { const id = new Date(inc.detectedAt); return id.getMonth() === d.getMonth() && id.getFullYear() === d.getFullYear(); });
      const cost = monthItems.reduce((sum, inc) => sum + (COST_MAP[inc.typeKey] || 80), 0);
      months.push({ name: label, incidents: monthItems.length, cost });
    }
    return months;
  }, [incidents, now]);

  const totalCost = incidents.reduce((sum, inc) => sum + (COST_MAP[inc.typeKey] || 80), 0);
  const topLocs = [...LOCATIONS].sort((a, b) => (locationCounts[b.id] || 0) - (locationCounts[a.id] || 0)).slice(0, 5);
  const resRate = incidents.length ? Math.round((resolved.length / incidents.length) * 100) : 0;
  const topHotspot = topLocs[0];
  const [topPeak, setTopPeak] = useState(null);
  useEffect(() => {
    if (!topHotspot) { setTopPeak(null); return; }
    let cancelled = false;
    api.location(topHotspot.id).then((d) => { if (!cancelled) setTopPeak(d.intel ? d.intel.peak : null); }).catch(() => { if (!cancelled) setTopPeak(null); });
    return () => { cancelled = true; };
  }, [topHotspot && topHotspot.id]);

  const recommendations = [];
  if (topHotspot && topPeak && (locationCounts[topHotspot.id] || 0) >= 8) recommendations.push(`Add a standing weekend-evening patrol shift at ${topHotspot.name} — it accounts for the highest 90-day incident count and peaks around ${topPeak.split(" (")[0]}.`);
  if (avgResponseMin > 12) recommendations.push(`Average dispatch time is ${avgResponseMin} minutes. Consider a second on-duty Security officer during peak evening hours to bring this under 10 minutes.`);
  else recommendations.push(`Average dispatch time (${avgResponseMin}m) is within target — current staffing levels are keeping pace with demand.`);
  if (resRate < 70) recommendations.push(`Resolution rate is ${resRate}%. Review the Assigned-stage backlog for cases awaiting officer follow-up.`);
  recommendations.push(`Fireworks and noise incidents carry the highest per-incident cost — targeted enforcement on weekend nights offers the best return on patrol hours.`);

  return (
    <div className="space-y-4">
      <div><h2 className="disp text-xl font-semibold">Executive Dashboard</h2><p style={{ color: C.textFaint }} className="text-xs mt-0.5">Council and management summary — trends, cost, and staffing guidance</p></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[{ label: "Est. Total Cost (YTD sample)", value: "$" + totalCost.toLocaleString(), icon: DollarSign, color: C.gold }, { label: "Resolution Rate", value: resRate + "%", icon: CheckCircle2, color: C.moss }, { label: "Avg. Dispatch Time", value: avgResponseMin + "m", icon: Clock, color: C.amber }, { label: "Top Problem Location", value: topHotspot ? topHotspot.name.split(" ").slice(0, 2).join(" ") : "—", icon: TrendingUp, color: C.critical }].map((k) => (
          <Card key={k.label} style={{ padding: "16px" }}><div style={{ background: k.color + "1F" }} className="w-8 h-8 rounded-lg flex items-center justify-center mb-3"><k.icon size={15} color={k.color} /></div><div className="disp text-xl font-semibold truncate">{k.value}</div><div style={{ color: C.textFaint }} className="text-xs mt-0.5">{k.label}</div></Card>
        ))}
      </div>
      <Card style={{ padding: "18px" }}>
        <SectionLabel>Monthly Incidents &amp; Estimated Cost</SectionLabel>
        <div style={{ height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly}>
              <CartesianGrid stroke={C.border} vertical={false} /><XAxis dataKey="name" stroke={C.textFaint} tick={{ fontSize: 11 }} /><YAxis yAxisId="left" stroke={C.textFaint} tick={{ fontSize: 10 }} allowDecimals={false} /><YAxis yAxisId="right" orientation="right" stroke={C.textFaint} tick={{ fontSize: 10 }} tickFormatter={(v) => "$" + v} />
              <Tooltip contentStyle={{ background: C.panel2, border: "1px solid " + C.border, borderRadius: 8, fontSize: 12 }} />
              <Bar yAxisId="left" dataKey="incidents" fill={C.cyan} radius={[4, 4, 0, 0]} />
              <Bar yAxisId="right" dataKey="cost" fill={C.gold} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card style={{ padding: "18px" }}>
          <SectionLabel>Top Problem Locations</SectionLabel>
          <div className="space-y-1.5">
            {topLocs.map((l, i) => (
              <div key={l.id} style={{ background: C.panel2, border: "1px solid " + C.border }} className="flex items-center gap-2 p-2.5 rounded-lg">
                <span style={{ color: C.textFaint }} className="text-xs mono w-4">{i + 1}</span>
                <span className="text-sm flex-1 truncate">{l.name}</span>
                <span style={{ color: C.moss }} className="text-xs mono">{locationCounts[l.id] || 0}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card style={{ padding: "18px" }}>
          <SectionLabel right={<Pill color={C.moss} dim={C.mossDim} icon={Sparkles}>AI Generated</Pill>}>Staffing Recommendations</SectionLabel>
          <div className="space-y-2">
            {recommendations.map((r, i) => (
              <div key={i} style={{ background: C.mossDim, border: "1px solid " + C.moss + "33" }} className="flex items-start gap-2 p-2.5 rounded-lg text-xs">
                <Zap size={12} color={C.moss} className="mt-0.5 shrink-0" />
                <span style={{ color: C.textDim }}>{r}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ============================== LOCATIONS ============================== */
function LocationsView({ locationCounts, sensors, incidents, now }) {
  const [drill, setDrill] = useState(null);
  const [drillIntel, setDrillIntel] = useState(null);
  const drillLoc = drill ? locObj(drill) : null;
  useEffect(() => {
    if (!drill) { setDrillIntel(null); return; }
    let cancelled = false;
    api.location(drill).then((d) => { if (!cancelled) setDrillIntel(d.intel); }).catch(() => { if (!cancelled) setDrillIntel(null); });
    return () => { cancelled = true; };
  }, [drill]);
  return (
    <div className="space-y-4">
      <div><h2 className="disp text-xl font-semibold">Locations Registry</h2><p style={{ color: C.textFaint }} className="text-xs mt-0.5">{LOCATIONS.length} parks and community centres under monitoring · click a row for repeat-incident intelligence</p></div>
      <Card style={{ padding: "0" }} className="overflow-x-auto">
        <table style={{ minWidth: 760 }} className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid " + C.border, color: C.textFaint, fontSize: 11 }} className="text-left uppercase mono">
              <th className="px-4 py-3 font-medium">Location</th><th className="px-4 py-3 font-medium">Zone</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 font-medium">Active</th><th className="px-4 py-3 font-medium">90-Day Count</th><th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {LOCATIONS.map((l, idx) => {
              const active = incidents.filter((i) => i.locationId === l.id && i.status !== "Archived").length;
              const count = locationCounts[l.id] || 0;
              const isHot = count >= 8;
              const s = sensors[l.id];
              const breach = s && (s.decibel > l.decibelLimit || s.speed > l.speedLimit || s.fireworks);
              return (
                <tr key={l.id} onClick={() => setDrill(l.id)} style={{ borderBottom: idx === LOCATIONS.length - 1 ? "none" : "1px solid " + C.border, cursor: "pointer" }} className="hover:brightness-110">
                  <td className="px-4 py-3"><div className="flex items-center gap-2">{l.type === "Park" ? <Trees size={14} color={C.moss} /> : <Building2 size={14} color={C.cyan} />}<span className="font-medium">{l.name}</span></div></td>
                  <td className="px-4 py-3" style={{ color: C.textDim }}>{l.zone}</td>
                  <td className="px-4 py-3" style={{ color: C.textDim }}>{l.type}</td>
                  <td className="px-4 py-3 mono">{active}</td>
                  <td className="px-4 py-3 mono">{count}</td>
                  <td className="px-4 py-3"><div className="flex items-center gap-1.5 flex-wrap">{breach && <Pill color={C.critical} dim={C.criticalDim}>Sensor Alert</Pill>}{isHot && <Pill color={C.ember} dim={C.emberDim} icon={RotateCcw}>Hotspot</Pill>}{!breach && !isHot && <Pill color={C.moss} dim={C.mossDim}>Nominal</Pill>}</div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {drillLoc && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
          <div onClick={() => setDrill(null)} style={{ background: "rgba(0,0,0,0.6)" }} className="absolute inset-0" />
          <Card style={{ padding: "20px" }} className="relative w-full max-w-md">
            <div className="flex items-start justify-between mb-3"><div><div style={{ color: C.textFaint, fontSize: 10 }} className="uppercase mono">{drillLoc.zone}</div><h3 className="disp text-lg font-semibold">{drillLoc.name}</h3></div><button onClick={() => setDrill(null)} style={{ color: C.textFaint }}><X size={16} /></button></div>
            <SectionLabel right={<Pill color={C.moss} dim={C.mossDim} icon={Sparkles}>Live from API</Pill>}>Repeat Incident Intelligence</SectionLabel>
            {!drillIntel && <div style={{ color: C.textFaint }} className="text-xs py-4">Loading…</div>}
            {drillIntel && (
              <>
                <div style={{ background: C.violetDim, border: "1px solid " + C.violet + "44" }} className="rounded-lg p-3 text-sm space-y-1.5">
                  <div><span style={{ color: C.violet }} className="font-semibold text-lg">{drillIntel.count90}</span> <span style={{ color: C.textDim }}>incidents in the last 90 days</span></div>
                  <div style={{ color: C.textDim }}>Peak time: <span style={{ color: C.text }} className="font-medium">{drillIntel.peak}</span></div>
                  <div style={{ color: C.textDim }}>{drillIntel.pattern}</div>
                </div>
                <div className="mt-3">
                  <SectionLabel>Incident Mix</SectionLabel>
                  <div className="space-y-1.5">{drillIntel.topTypes.map((t) => { const T = TYPE_INFO[t.typeKey]; return <div key={t.typeKey} className="flex items-center gap-2 text-xs">{T && <T.icon size={13} color={C.textDim} />}<span style={{ color: C.textDim }} className="flex-1">{t.label}</span><span className="mono">{t.count}</span></div>; })}</div>
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

/* ============================== INCIDENT DRAWER ============================== */
function IncidentDrawer({ incident, onClose, role, now, canAdvance, advance, setEvidence, setCamera, setBroadcast }) {
  const [assignRole, setAssignRole] = useState("Security");
  const [assignToId, setAssignToId] = useState("");
  const [note, setNote] = useState("");
  const [aiRec, setAiRec] = useState(null);
  const [aiError, setAiError] = useState(false);

  useEffect(() => {
    const pool = OFFICERS.filter((o) => o.role === "Security");
    setAssignRole("Security");
    setAssignToId(pool[0] ? pool[0].id : "");
    setNote("");
  }, [incident.id]);

  useEffect(() => {
    let cancelled = false;
    setAiRec(null);
    setAiError(false);
    api.aiRecommendation(incident.id)
      .then((d) => { if (!cancelled) setAiRec(d); })
      .catch(() => { if (!cancelled) setAiError(true); });
    return () => { cancelled = true; };
  }, [incident.id]);

  const T = TYPE_INFO[incident.typeKey];
  const loc = locObj(incident.locationId);
  const allowed = canAdvance(incident.status, role);
  const idx = STAGES.indexOf(incident.status);
  const nearestCam = CAMERAS.find((c) => c.locationId === incident.locationId);
  const roleOfficers = OFFICERS.filter((o) => o.role === assignRole);

  function handlePrimary() {
    if (incident.status === "Detected") advance(incident.id, {});
    else if (incident.status === "Reviewed") advance(incident.id, { assignedRole: assignRole, assignedToId: assignToId });
    else if (incident.status === "Assigned") advance(incident.id, { note: note || undefined });
    else if (incident.status === "Resolved") advance(incident.id, {});
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div onClick={onClose} style={{ background: "rgba(0,0,0,0.55)" }} className="absolute inset-0" />
      <div style={{ background: C.bg, borderLeft: "1px solid " + C.border }} className="drawer-panel relative h-full overflow-y-auto">
        <div style={{ borderBottom: "1px solid " + C.border, background: C.bgAlt }} className="sticky top-0 flex items-center justify-between px-5 py-4 z-10">
          <div className="flex items-center gap-2"><span className="mono text-xs" style={{ color: C.textFaint }}>{incident.id}</span><Pill color={SEVERITY_COLOR[incident.severity]} dim={SEVERITY_DIM[incident.severity]}>{incident.severity}</Pill></div>
          <button onClick={onClose} style={{ color: C.textFaint }}><X size={18} /></button>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <div className="flex items-center gap-2 mb-1"><T.icon size={16} color={C.text} /><h3 className="disp text-lg font-semibold">{T.label}</h3></div>
            <div className="flex items-center gap-1.5 text-sm" style={{ color: C.textDim }}><MapPin size={13} /> {loc.name} <span style={{ color: C.textFaint }}>· {loc.zone}</span></div>
            <div style={{ color: C.textFaint }} className="text-xs mono mt-1">Detected {relTime(incident.detectedAt, now)}</div>
            <div className="flex gap-2 mt-2 flex-wrap">
              {nearestCam && <button onClick={() => setCamera(nearestCam)} style={{ background: C.panel2, border: "1px solid " + C.border, color: C.text }} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium"><Video size={12} color={C.moss} /> Nearest Camera</button>}
              <button onClick={() => setBroadcast({ incident })} style={{ background: C.criticalDim, border: "1px solid " + C.critical + "44", color: C.critical }} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium"><Megaphone size={12} /> Broadcast</button>
            </div>
          </div>

          {/* AI Recommendations */}
          <div style={{ background: "linear-gradient(135deg," + C.panel2 + "," + C.panel + ")", border: "1px solid " + C.moss + "33" }} className="rounded-xl p-4">
            <SectionLabel right={<Pill color={C.moss} dim={C.mossDim} icon={Sparkles}>{aiRec ? "Live from API" : aiError ? "Offline fallback" : "Loading…"}</Pill>}>AI Recommendations</SectionLabel>

            {!aiRec && !aiError && <div style={{ color: C.textFaint }} className="text-xs py-4">Generating recommendation…</div>}

            {(aiRec || aiError) && (() => {
              const risk = aiRec ? aiRec.riskScore : null;
              const priority = aiRec ? aiRec.priority : "Medium";
              const summary = aiRec ? aiRec.summary : fallbackSummary(incident);
              const dispatchOfficer = aiRec && aiRec.dispatch ? aiRec.dispatch.officer : null;
              const etaMinutes = aiRec && aiRec.dispatch ? aiRec.dispatch.etaMinutes : null;
              const similar = aiRec ? aiRec.similarIncidents || [] : [];
              return (
                <>
                  <div className="flex items-center gap-3 mb-3">
                    {risk != null ? <RiskDial score={risk} /> : <div style={{ background: C.panel2, border: "1px solid " + C.border }} className="w-16 h-16 rounded-full flex items-center justify-center text-xs shrink-0" >{"—"}</div>}
                    <div className="min-w-0">
                      <div style={{ color: C.textFaint, fontSize: 10 }} className="uppercase mono">Risk Score · Priority</div>
                      <Pill color={PRIORITY_COLOR[priority]} dim={PRIORITY_COLOR[priority] + "22"}>{priority} Priority</Pill>
                    </div>
                  </div>
                  <div style={{ color: C.textDim }} className="text-xs leading-relaxed mb-3">{summary}</div>
                  <div style={{ borderTop: "1px solid " + C.border }} className="pt-3 space-y-2.5">
                    <div className="flex items-start gap-2 text-xs"><Navigation size={13} color={C.cyan} className="mt-0.5 shrink-0" /><div><span style={{ color: C.text }} className="font-medium">Smart Dispatch — </span><span style={{ color: C.textDim }}>{dispatchOfficer ? dispatchOfficer.name + " (" + dispatchOfficer.role + ") is closest, ETA ~" + etaMinutes + " min." : "No on-duty officer currently available nearby."}</span></div></div>
                    <div className="flex items-start gap-2 text-xs"><Zap size={13} color={C.amber} className="mt-0.5 shrink-0" /><div><span style={{ color: C.text }} className="font-medium">Recommended response — </span><span style={{ color: C.textDim }}>{(aiRec && aiRec.recommendedResponse) || RESPONSE_TEMPLATES[incident.typeKey]}</span></div></div>
                    <div className="flex items-start gap-2 text-xs"><ArrowRight size={13} color={C.violet} className="mt-0.5 shrink-0" /><div><span style={{ color: C.text }} className="font-medium">Suggested follow-up — </span><span style={{ color: C.textDim }}>{(aiRec && aiRec.suggestedFollowUp) || FOLLOWUP_TEMPLATES[incident.typeKey]}</span></div></div>
                  </div>
                  {similar.length > 0 && (
                    <div style={{ borderTop: "1px solid " + C.border }} className="mt-3 pt-3">
                      <div style={{ color: C.textFaint, fontSize: 10 }} className="uppercase mono mb-1.5">Similar Past Incidents</div>
                      <div className="space-y-1">{similar.map((s) => <div key={s.id} className="flex items-center justify-between text-xs"><span style={{ color: C.textDim }}>{locName(s.location_id)} · {s.severity}</span><span style={{ color: C.textFaint }} className="mono">{relTime(new Date(s.detected_at).getTime(), now)}</span></div>)}</div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {/* Pipeline stepper */}
          <div>
            <SectionLabel>Case Pipeline</SectionLabel>
            <div className="flex items-center">
              {STAGES.map((s, i) => (
                <React.Fragment key={s}>
                  <div className="flex flex-col items-center gap-1">
                    <span style={{ background: i <= idx ? STATUS_COLOR[s] : C.panel2, border: "2px solid " + (i <= idx ? STATUS_COLOR[s] : C.border) }} className="w-5 h-5 rounded-full flex items-center justify-center">{i < idx && <CheckCircle2 size={11} color={C.bg} />}</span>
                    <span style={{ color: i <= idx ? C.text : C.textFaint, fontSize: 9 }} className="mono text-center w-14">{s}</span>
                  </div>
                  {i < STAGES.length - 1 && <div style={{ background: i < idx ? STATUS_COLOR[STAGES[i + 1]] : C.border, height: 2 }} className="flex-1 -mt-4" />}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Evidence */}
          <div>
            <SectionLabel>Evidence Clip</SectionLabel>
            <button onClick={() => setEvidence({ ...incident, aiSummaryText: aiRec ? aiRec.summary : null })} style={{ background: "linear-gradient(135deg,#1b2620,#0f1712)", border: "1px solid " + C.border }} className="w-full h-28 rounded-lg flex items-center justify-center relative group overflow-hidden">
              <TopoBackground opacity={0.25} />
              <span style={{ background: C.panel2 + "cc", border: "1px solid " + C.border }} className="w-10 h-10 rounded-full flex items-center justify-center relative z-10 group-hover:scale-105 transition"><Play size={16} color={C.moss} /></span>
              <span style={{ background: C.bgAlt + "cc", color: C.textDim, fontSize: 10 }} className="absolute bottom-2 right-2 px-2 py-0.5 rounded mono">{incident.evidence.camera} · {incident.evidence.duration}</span>
            </button>
          </div>

          {/* Action panel */}
          <div style={{ background: C.panel2, border: "1px solid " + C.border }} className="rounded-xl p-4">
            <SectionLabel>Take Action</SectionLabel>
            {incident.status === "Archived" && <div style={{ color: C.textFaint }} className="text-xs flex items-center gap-2"><Archive size={13} /> This case is archived and locked.</div>}
            {incident.status !== "Archived" && !allowed && (
              <div style={{ color: C.amber, background: C.amberDim, border: "1px solid " + C.amber + "44" }} className="text-xs rounded-lg p-2.5 flex items-center gap-2">
                <Info size={13} /> Your role ({role}) can't advance this stage. {incident.status === "Detected" && "Requires Security, Supervisor or Admin."} {incident.status === "Reviewed" && "Requires Supervisor or Admin."} {incident.status === "Assigned" && "Requires Security, Bylaw Officer, Supervisor or Admin."} {incident.status === "Resolved" && "Requires Supervisor or Admin."}
              </div>
            )}
            {incident.status !== "Archived" && allowed && (
              <div className="space-y-3">
                {incident.status === "Reviewed" && (
                  <>
                    <div>
                      <div style={{ color: C.textFaint, fontSize: 11 }} className="mb-1">Dispatch to role {aiRec && aiRec.dispatch && aiRec.dispatch.officer && <span style={{ color: C.moss }}>(AI suggests {aiRec.dispatch.officer.role})</span>}</div>
                      <div className="flex gap-2">{["Security", "Bylaw Officer"].map((r) => <button key={r} onClick={() => { setAssignRole(r); const pool = OFFICERS.filter((o) => o.role === r); setAssignToId(pool[0] ? pool[0].id : ""); }} style={{ background: assignRole === r ? C.mossDim : C.panel, color: assignRole === r ? C.moss : C.textDim, border: "1px solid " + (assignRole === r ? C.moss : C.border) }} className="flex-1 text-xs py-2 rounded-lg font-medium">{r}</button>)}</div>
                    </div>
                    <div>
                      <div style={{ color: C.textFaint, fontSize: 11 }} className="mb-1">Assign to</div>
                      <select value={assignToId} onChange={(e) => setAssignToId(e.target.value)} style={{ background: C.panel, border: "1px solid " + C.border, color: C.text }} className="w-full text-sm rounded-lg px-3 py-2">
                        {roleOfficers.length === 0 && <option value="">No {assignRole} officers on file</option>}
                        {roleOfficers.map((o) => <option key={o.id} value={o.id}>{o.name}{o.onDuty ? "" : " (off duty)"}</option>)}
                      </select>
                    </div>
                  </>
                )}
                {incident.status === "Assigned" && (
                  <div><div style={{ color: C.textFaint, fontSize: 11 }} className="mb-1">Resolution note (optional)</div><textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done on-site..." style={{ background: C.panel, border: "1px solid " + C.border, color: C.text }} className="w-full text-sm rounded-lg px-3 py-2 resize-none" rows={2} /></div>
                )}
                <button onClick={handlePrimary} disabled={incident.status === "Reviewed" && !assignToId} style={{ background: C.moss, color: "#08120D", opacity: incident.status === "Reviewed" && !assignToId ? 0.5 : 1 }} className="w-full py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2">
                  {incident.status === "Detected" && <>Mark Reviewed <ArrowRight size={14} /></>}
                  {incident.status === "Reviewed" && <>Assign &amp; Dispatch <ArrowRight size={14} /></>}
                  {incident.status === "Assigned" && <>Mark Resolved <CheckCircle2 size={14} /></>}
                  {incident.status === "Resolved" && <>Archive Case <Archive size={14} /></>}
                </button>
              </div>
            )}
          </div>

          {/* History */}
          <div>
            <SectionLabel>Case History</SectionLabel>
            <div className="space-y-3">
              {incident.history.map((h, i) => (
                <div key={i} className="flex gap-3">
                  <div className="flex flex-col items-center"><span style={{ background: STATUS_COLOR[h.status] }} className="w-2.5 h-2.5 rounded-full mt-1" />{i < incident.history.length - 1 && <span style={{ background: C.border }} className="w-px flex-1" />}</div>
                  <div className="pb-3"><div className="text-xs font-medium" style={{fontSize:10, color: C.text }}>{h.status} <span style={{ color: C.textFaint, fontWeight: 400 }}>· {h.actor}</span></div><div style={{ color: C.textDim }} className="text-xs mt-0.5">{h.note}</div><div style={{ color: C.textFaint }} className="mono mt-0.5">{relTime(h.at, now)}</div></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================== EVIDENCE / CAMERA MODALS ============================== */
function ClipModal({ item, onClose }) {
  const T = TYPE_INFO[item.typeKey];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div onClick={onClose} style={{ background: "rgba(0,0,0,0.7)" }} className="absolute inset-0" />
      <div style={{ background: C.panel, border: "1px solid " + C.border }} className="relative w-full max-w-lg rounded-2xl overflow-hidden">
        <div style={{ background: "linear-gradient(135deg,#1b2620,#0c130f)" }} className="relative h-64 flex items-center justify-center">
          <TopoBackground opacity={0.3} />
          <div className="relative z-10 flex flex-col items-center gap-3"><span style={{ background: C.panel2 + "dd", border: "1px solid " + C.border }} className="w-14 h-14 rounded-full flex items-center justify-center"><Camera size={22} color={C.moss} /></span><span style={{ color: C.textDim }} className="text-xs mono">Simulated feed for demo purposes</span></div>
          <span style={{ background: C.critical, color: "#fff", fontSize: 10 }} className="absolute top-3 left-3 px-2 py-0.5 rounded font-semibold flex items-center gap-1"><span style={{ animation: "pulseDot 1.4s infinite" }} className="w-1.5 h-1.5 rounded-full bg-white" /> REC</span>
          <span style={{ background: C.bgAlt + "cc", color: C.textDim, fontSize: 10 }} className="absolute bottom-3 right-3 px-2 py-0.5 rounded mono">{item.evidence.camera}</span>
        </div>
        <div className="p-4">
          <div className="flex items-center justify-between"><div><div className="text-sm font-medium">{T ? T.label : "Incident"} evidence clip</div><div style={{ color: C.textFaint }} className="text-xs mono mt-0.5">Duration {item.evidence.duration} · {locName(item.locationId)}</div></div><button onClick={onClose} style={{ background: C.panel2, border: "1px solid " + C.border }} className="px-3 py-2 rounded-lg text-xs font-medium">Close</button></div>
          <div style={{ background: C.bgAlt, border: "1px solid " + C.border }} className="mt-3 rounded-lg p-3 flex items-start gap-2">
            <Sparkles size={13} color={C.moss} className="mt-0.5 shrink-0" />
            <div><div style={{ color: C.moss, fontSize: 10 }} className="uppercase mono mb-0.5">AI Incident Summary</div><div style={{ color: C.textDim }} className="text-xs">{item.aiSummaryText || fallbackSummary(item)}</div></div>
          </div>
        </div>
      </div>
    </div>
  );
}
function CameraModal({ cam, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div onClick={onClose} style={{ background: "rgba(0,0,0,0.7)" }} className="absolute inset-0" />
      <div style={{ background: C.panel, border: "1px solid " + C.border }} className="relative w-full max-w-lg rounded-2xl overflow-hidden">
        <div style={{ background: "linear-gradient(135deg,#1b2620,#0c130f)" }} className="relative h-64 flex items-center justify-center">
          <TopoBackground opacity={0.3} />
          <div className="relative z-10 flex flex-col items-center gap-3"><span style={{ background: C.panel2 + "dd", border: "1px solid " + C.border }} className="w-14 h-14 rounded-full flex items-center justify-center"><Video size={22} color={C.moss} /></span><span style={{ color: C.textDim }} className="text-xs mono">Simulated municipal camera feed</span></div>
          <span style={{ background: C.critical, color: "#fff", fontSize: 10 }} className="absolute top-3 left-3 px-2 py-0.5 rounded font-semibold flex items-center gap-1"><span style={{ animation: "pulseDot 1.4s infinite" }} className="w-1.5 h-1.5 rounded-full bg-white" /> LIVE</span>
          <span style={{ background: C.bgAlt + "cc", color: C.textDim, fontSize: 10 }} className="absolute bottom-3 right-3 px-2 py-0.5 rounded mono">{cam.id}</span>
        </div>
        <div className="p-4 flex items-center justify-between"><div><div className="text-sm font-medium">{cam.label}</div><div style={{ color: C.textFaint }} className="text-xs mono mt-0.5">{locName(cam.locationId)}</div></div><button onClick={onClose} style={{ background: C.panel2, border: "1px solid " + C.border }} className="px-3 py-2 rounded-lg text-xs font-medium">Close</button></div>
      </div>
    </div>
  );
}

/* ============================== BROADCAST MODAL ============================== */
function BroadcastModal({ context, onClose, showToast }) {
  const [recipients, setRecipients] = useState({ Security: true, "Bylaw Officer": true, "Parks Staff": false, "Police Liaison": false });
  const [message, setMessage] = useState(context.incident ? TYPE_INFO[context.incident.typeKey].label + " in progress at " + locName(context.incident.locationId) + ". Please respond." : "");
  const [sending, setSending] = useState(false);
  const options = ["Security", "Bylaw Officer", "Parks Staff", "Police Liaison"];
  function toggle(k) { setRecipients({ ...recipients, [k]: !recipients[k] }); }
  async function send() {
    const chosen = Object.entries(recipients).filter(([, v]) => v).map(([k]) => k);
    if (!message.trim() || chosen.length === 0) {
      showToast("Critical", "Add a message and pick at least one recipient.");
      return;
    }
    setSending(true);
    try {
      await api.createBroadcast({ incidentId: context.incident ? context.incident.id : null, message, recipients: chosen });
      showToast("Critical", "Broadcast sent to " + chosen.length + " team" + (chosen.length === 1 ? "" : "s") + ".");
      onClose();
    } catch (err) {
      showToast("Critical", err.message || "Could not send the broadcast.");
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div onClick={onClose} style={{ background: "rgba(0,0,0,0.7)" }} className="absolute inset-0" />
      <Card style={{ padding: "20px" }} className="relative w-full max-w-md">
        <div className="flex items-center gap-2 mb-1"><Megaphone size={16} color={C.critical} /><h3 className="disp text-lg font-semibold">Emergency Broadcast</h3></div>
        <p style={{ color: C.textFaint }} className="text-xs mb-4">One click to notify every relevant team for this situation.</p>
        <div className="grid grid-cols-2 gap-2 mb-4">
          {options.map((o) => (
            <button key={o} onClick={() => toggle(o)} style={{ background: recipients[o] ? C.criticalDim : C.panel2, color: recipients[o] ? C.critical : C.textDim, border: "1px solid " + (recipients[o] ? C.critical : C.border) }} className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium">
              <span style={{ background: recipients[o] ? C.critical : "transparent", border: "1px solid " + (recipients[o] ? C.critical : C.borderLight) }} className="w-3.5 h-3.5 rounded flex items-center justify-center shrink-0">{recipients[o] && <CheckCircle2 size={10} color="#08120D" />}</span>
              {o}
            </button>
          ))}
        </div>
        <div style={{ color: C.textFaint, fontSize: 11 }} className="mb-1">Message</div>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} style={{ background: C.panel2, border: "1px solid " + C.border, color: C.text }} className="w-full text-sm rounded-lg px-3 py-2 resize-none mb-4" rows={3} />
        <div className="flex gap-2">
          <button onClick={onClose} style={{ background: C.panel2, border: "1px solid " + C.border, color: C.textDim }} className="flex-1 py-2.5 rounded-lg text-sm font-medium">Cancel</button>
          <button onClick={send} disabled={sending} style={{ background: C.critical, opacity: sending ? 0.6 : 1 }} className="flex-1 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2"><Send size={14} /> {sending ? "Sending…" : "Send Broadcast"}</button>
        </div>
      </Card>
    </div>
  );
}
