import React, { useState } from "react";
import { Trees } from "lucide-react";
import { api } from "./api";

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@publicspace.ai" },
  { role: "Supervisor", email: "supervisor@publicspace.ai" },
  { role: "Security", email: "security@publicspace.ai" },
  { role: "Bylaw Officer", email: "bylaw@publicspace.ai" },
];
const DEMO_PASSWORD = "Demo1234!";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api.login(email, password);
      api.setToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(acc) {
    setEmail(acc.email);
    setPassword(DEMO_PASSWORD);
    setError("");
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0A0F0C", color: "#EAF2EC", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter, sans-serif", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 400, background: "#101915", border: "1px solid #22322A", borderRadius: 16, padding: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 18 }}>
          <div style={{ background: "rgba(127,216,166,0.14)", border: "1px solid rgba(127,216,166,0.4)", width: 36, height: 36, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Trees size={18} color="#7FD8A6" />
          </div>
          <div>
            <div style={{ color: "#66796F", fontSize: 9, letterSpacing: "0.15em", textTransform: "uppercase" }}>CivicAI Platform</div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Public Space Intelligence</div>
          </div>
        </div>
        <p style={{ color: "#9FB3A7", fontSize: 13, marginBottom: 20 }}>Sign in to the command centre.</p>

        <form onSubmit={submit}>
          <label style={{ fontSize: 12, color: "#9FB3A7" }}>Email</label>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            required
            autoComplete="username"
            style={{ display: "block", width: "100%", background: "#141F19", border: "1px solid #22322A", color: "#EAF2EC", borderRadius: 8, padding: "10px 12px", margin: "6px 0 14px", fontSize: 14 }}
          />
          <label style={{ fontSize: 12, color: "#9FB3A7" }}>Password</label>
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            required
            autoComplete="current-password"
            style={{ display: "block", width: "100%", background: "#141F19", border: "1px solid #22322A", color: "#EAF2EC", borderRadius: 8, padding: "10px 12px", margin: "6px 0 14px", fontSize: 14 }}
          />
          {error && <div style={{ color: "#E14F3D", fontSize: 12, marginBottom: 12 }}>{error}</div>}
          <button
            type="submit"
            disabled={loading}
            style={{ width: "100%", background: "#7FD8A6", color: "#08120D", fontWeight: 600, padding: "11px 0", borderRadius: 8, border: "none", cursor: loading ? "default" : "pointer", opacity: loading ? 0.7 : 1 }}
          >
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </form>

        <div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid #22322A" }}>
          <div style={{ fontSize: 11, color: "#66796F", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>
            Demo accounts · password {DEMO_PASSWORD}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => fillDemo(acc)}
                style={{ background: "#141F19", border: "1px solid #22322A", color: "#9FB3A7", borderRadius: 8, padding: "8px 6px", fontSize: 11, cursor: "pointer" }}
              >
                {acc.role}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
