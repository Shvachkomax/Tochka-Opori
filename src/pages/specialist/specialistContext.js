// Request state must be scoped to the authenticated specialist and workspace.

const SPECIALIST_MODULES = new Set(["support", "body", "all"]);

export function resolveInitialSpecialistModule({ search = "", storedModule = "support" } = {}) {
  let requestedModule = null;
  try {
    requestedModule = new URLSearchParams(search).get("module");
  } catch {}
  if (SPECIALIST_MODULES.has(requestedModule)) return requestedModule;
  return SPECIALIST_MODULES.has(storedModule) ? storedModule : "support";
}

export function resolveAllowedSpecialistModule(candidate, allowedModules = ["support"]) {
  const allowed = Array.isArray(allowedModules) ? allowedModules : ["support"];
  if (candidate === "all" && allowed.includes("support") && allowed.includes("body")) return candidate;
  if (candidate !== "all" && allowed.includes(candidate)) return candidate;
  return allowed.find((entry) => entry === "support" || entry === "body") || "support";
}

export function buildSpecialistContextKey({ expertId, module, organizationId }) {
  return [
    expertId || "anonymous",
    module || "none",
    organizationId ?? "private",
  ].join("|");
}

export function isCurrentSpecialistContext({
  requestGeneration,
  currentGeneration,
  requestContextKey,
  currentContextKey,
}) {
  return requestGeneration === currentGeneration && requestContextKey === currentContextKey;
}
