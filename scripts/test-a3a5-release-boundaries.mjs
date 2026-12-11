import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  handlePracticeAvailability,
  handlePracticeBooking,
  handlePracticePlaces,
  handlePracticeServices,
  isBlockedPracticeBookingMutation,
} from "../lib/my-practice/booking-handler.js";
import { resolvePracticeFinancialMode } from "../lib/my-practice/financial-mode.js";

const LIVE_ENV = {
  MY_PRACTICE_SERVER_ENABLED: "true",
  MY_PRACTICE_ALLOWED_SUPABASE_REF: "blwogrdezfhprdpdnxtn",
  SUPABASE_URL: "https://blwogrdezfhprdpdnxtn.supabase.co",
  VERCEL_ENV: "production",
  DEPLOYMENT_PURPOSE: "live",
};

function setLiveFinancialMode(value) {
  Object.assign(process.env, LIVE_ENV);
  if (value === undefined) delete process.env.MY_PRACTICE_FINANCIAL_MODE;
  else process.env.MY_PRACTICE_FINANCIAL_MODE = value;
}

function response() {
  return {
    code: 200,
    payload: null,
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(payload) { this.payload = payload; return { code: this.code, data: payload }; },
  };
}

function query(data = []) {
  const chain = {
    select() { return chain; },
    eq() { return chain; },
    is() { return chain; },
    order() { return chain; },
    limit() { return chain; },
    then(resolvePromise) { return resolvePromise({ data, error: null }); },
  };
  return chain;
}

const readTables = {
  practice_places: [{ id: "place", expert_id: "doctor", name: "Кабинет" }],
  practice_services: [{ id: "service", expert_id: "doctor", name: "Консультация" }],
  practice_availability: [{ id: "monday", expert_id: "doctor", weekday: 1, is_active: true }],
  practice_bookings: [],
};

function readOnlySupabase(rpcCalls) {
  return {
    from(table) { return query(readTables[table] || []); },
    async rpc(name) {
      rpcCalls.push(name);
      assert.equal(name, "ensure_default_practice_availability");
      return { data: 0, error: null };
    },
  };
}

const authorizeSpecialist = async () => ({
  expert: { id: "doctor", allowed_modules: ["support", "body"] },
  memberships: [],
});
const resolvePatient = async () => ({
  ownerId: "patient",
  ownerType: "anonymous_profile",
  module: "body",
  sessionId: "health_session",
  publicCode: "HEALTH-TEST-KEY",
});

const mutations = [
  "reservePracticeBooking",
  "confirmPracticeTestPayment",
  "payPracticeBookingCredits",
  "cancelPracticeBookingPublic",
  "completePracticeBooking",
];

for (const mode of [undefined, "payments_disabled"]) {
  setLiveFinancialMode(mode);
  const financial = resolvePracticeFinancialMode(process.env);
  assert.equal(financial.mode, null);
  assert.equal(financial.code, "FINANCIAL_MODE_REQUIRED");
  for (const action of mutations) {
    assert.equal(isBlockedPracticeBookingMutation(action, financial), true,
      `${action} must be configuration-blocked for ${mode ?? "unset"}`);
  }
  assert.equal(isBlockedPracticeBookingMutation("listPracticeBookings", financial), false);

  const rpcCalls = [];
  const supabase = readOnlySupabase(rpcCalls);
  const deps = { authorizeSpecialist, resolvePatient, getSupabase: () => supabase };
  const cases = [
    [handlePracticePlaces, { action: "listPracticePlaces" }, "places"],
    [handlePracticeServices, { action: "listPracticeServices", organization_id: null }, "services"],
    [handlePracticeAvailability, { action: "listPracticeAvailability", organization_id: null }, "availability"],
    [handlePracticeBooking, { action: "listPracticeBookingsPublic" }, "bookings"],
    [handlePracticeBooking, { action: "listPracticeBookings", organization_id: null, module: "body" }, "bookings"],
  ];
  for (const [handler, body, field] of cases) {
    const result = await handler({ body }, response(), deps);
    assert.equal(result.code, 200, `${body.action} remains readable for ${mode ?? "unset"}`);
    assert.ok(Array.isArray(result.data[field]), `${body.action} returns ${field}`);
  }
  assert.deepEqual(rpcCalls, ["ensure_default_practice_availability"], "only schedule initialization RPC is allowed on reads");
}

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(path));
    else if (/\.(?:js|jsx|mjs)$/.test(entry.name)) files.push(path);
  }
  return files;
}

const clientSources = await sourceFiles(fileURLToPath(new URL("../src", import.meta.url)));
for (const file of clientSources) {
  const source = await readFile(file, "utf8");
  assert.doesNotMatch(source, /getClientToken\s*\([^)]*["']session["']/,
    `session endpoints must not request a client token: ${file}`);
}

process.env.CLIENT_API_SIGNING_SECRET = "synthetic-release-boundary-secret";
const { generateClientToken } = await import("../lib/security/client-token.js");
assert.doesNotThrow(() => generateClientToken("analyze", "body"));
assert.doesNotThrow(() => generateClientToken("transcribe", "support"));
assert.throws(() => generateClientToken("session", "body"), /Unknown action: session/);

const sessionApi = await readFile(new URL("../api/session.js", import.meta.url), "utf8");
assert.match(sessionApi, /resolveBodyOwner\(session_id, access_token\)/);
assert.doesNotMatch(sessionApi, /requireClientToken/);

console.log("A3/A5 release boundaries: PASS (financial mutations blocked before mutation RPC/write; reads work; session tokens removed)");
