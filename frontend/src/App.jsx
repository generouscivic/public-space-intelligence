import React, { useEffect, useState } from "react";
import Login from "./Login";
import Dashboard from "./Dashboard";
import { api } from "./api";

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    async function check() {
      if (!api.getToken()) {
        setChecking(false);
        return;
      }
      try {
        const me = await api.me();
        setUser(me);
      } catch (e) {
        api.setToken(null);
      } finally {
        setChecking(false);
      }
    }
    check();
  }, []);

  function handleLogout() {
    api.setToken(null);
    setUser(null);
  }

  if (checking) {
    return (
      <div style={{ minHeight: "100vh", background: "#0A0F0C", color: "#9FB3A7", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter, sans-serif" }}>
        Loading…
      </div>
    );
  }
  if (!user) return <Login onLogin={setUser} />;
  return <Dashboard user={user} onLogout={handleLogout} />;
}
