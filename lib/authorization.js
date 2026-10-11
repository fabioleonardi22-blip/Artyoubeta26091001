const { readSession } = require("./session");

function normalizeRole(role) {
  const r = String(role || "").trim().toLowerCase();
  return ["admin","staff","teacher"].includes(r) ? r : "";
}

function effectiveRole(user) {
  const role = normalizeRole(user && user.role);
  if (!role || role === "admin") return role;
  let metadata = {};
  try {
    metadata = typeof user.metadata === "string" ? JSON.parse(user.metadata || "{}") : (user.metadata || {});
  } catch (_) {}
  const kind = String(metadata.kind || "").trim().toLowerCase();
  const isTeacher = role === "teacher" || kind === "docente";
  const email = String(user.email || "").trim().toLowerCase();
  // Explicit owner-approved exceptions; identities come from the authenticated database user.
  if (isTeacher && ["fabioleonardi22@gmail.com", "giulia.scarpino@gmail.com"].includes(email)) {
    return "admin";
  }
  // Other registered teachers inherit staff access.
  return isTeacher ? "staff" : role;
}

async function requireUser(req, allowedRoles) {
  const session = await readSession(req);
  if (!session) throw new Error("google_login_required");
  const user = session.user;
  user.role = effectiveRole(user);
  if (!user.role) throw new Error("ruolo_non_valido");
  if (Array.isArray(allowedRoles) && allowedRoles.length && !allowedRoles.includes(user.role)) {
    throw new Error("permesso_insufficiente");
  }
  return { identity:session.identity, user, token:session.googleCredential, session };
}

function authErrorStatus(code) {
  if (code === "google_login_required" || /^google_/.test(code)) return 401;
  if (code === "accesso_non_autorizzato" || code === "permesso_insufficiente" || code === "ruolo_non_valido") return 403;
  return 500;
}

module.exports = { requireUser, authErrorStatus, normalizeRole, effectiveRole };
