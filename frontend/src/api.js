const API_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";
const TOKEN_KEY = "psi_token";

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(API_URL + path, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }

  if (res.status === 401) setToken(null);

  if (!res.ok) {
    const message = (data && data.error) || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

function qs(params = {}) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "All");
  if (!entries.length) return "";
  return "?" + new URLSearchParams(entries).toString();
}

export const api = {
  getToken,
  setToken,

  // Auth
  login: (email, password) => request("/api/auth/login", { method: "POST", body: { email, password } }),
  me: () => request("/api/auth/me"),

  // Locations
  locations: () => request("/api/locations"),
  location: (id) => request("/api/locations/" + id),

  // Incidents
  incidents: (params) => request("/api/incidents" + qs(params)),
  incident: (id) => request("/api/incidents/" + id),
  createIncident: (body) => request("/api/incidents", { method: "POST", body }),
  advanceIncident: (id, body) => request(`/api/incidents/${id}/advance`, { method: "PATCH", body }),

  // AI
  aiRecommendation: (incidentId) => request(`/api/ai/incidents/${incidentId}/recommendation`),

  // Sensors
  sensors: () => request("/api/sensors"),
  sensorHistory: (locationId, hours) => request(`/api/sensors/${locationId}/history` + qs({ hours })),

  // Users / officers
  users: (role) => request("/api/users" + qs({ role })),

  // CCTV
  cameras: (locationId) => request("/api/cctv/cameras" + qs({ locationId })),

  // Maintenance
  maintenance: (status) => request("/api/maintenance" + qs({ status })),
  createMaintenance: (body) => request("/api/maintenance", { method: "POST", body }),
  advanceMaintenance: (id) => request(`/api/maintenance/${id}/advance`, { method: "PATCH" }),

  // Broadcasts
  createBroadcast: (body) => request("/api/broadcasts", { method: "POST", body }),

  // Analytics
  analyticsSummary: () => request("/api/analytics/summary"),

  // Patrol
  patrolHeatmap: () => request("/api/patrol/heatmap"),

  // Weather
  weather: () => request("/api/weather/current"),
};
