const STAGES = ["Detected", "Reviewed", "Assigned", "Resolved", "Archived"];
const MAINT_STAGES = ["Reported", "Scheduled", "Resolved"];

// Mirrors the client-side gating so the rule is enforced twice (defense in depth):
// once for UX in the frontend, once authoritatively here.
function canAdvance(status, role) {
  if (status === "Detected") return ["Security", "Supervisor", "Admin"].includes(role);
  if (status === "Reviewed") return ["Supervisor", "Admin"].includes(role);
  if (status === "Assigned") return ["Security", "Bylaw Officer", "Supervisor", "Admin"].includes(role);
  if (status === "Resolved") return ["Supervisor", "Admin"].includes(role);
  return false;
}

module.exports = { STAGES, MAINT_STAGES, canAdvance };
