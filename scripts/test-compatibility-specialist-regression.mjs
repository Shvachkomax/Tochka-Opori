import assert from "node:assert/strict";
import { handlePracticeServices } from "../lib/my-practice/booking-handler.js";

Object.assign(process.env, {
  MY_PRACTICE_SERVER_ENABLED: "true",
  VERCEL_ENV: "preview",
  DEPLOYMENT_PURPOSE: "test",
  MY_PRACTICE_ALLOWED_SUPABASE_REF: "eehyehlhiyztciaezaus",
  SUPABASE_URL: "https://eehyehlhiyztciaezaus.supabase.co",
});

const expert = { id: "compat-specialist", allowed_modules: ["support", "body"] };
const places = [{ id: "compat-place", expert_id: expert.id }];
const writes = [];

function tableQuery(table) {
  let mode = "select";
  let payload = null;
  const filters = [];
  const query = {
    select() { return query; },
    eq(column, value) { filters.push([column, value]); return query; },
    insert(row) { mode = "insert"; payload = row; return query; },
    update(row) { mode = "update"; payload = row; return query; },
    async maybeSingle() {
      if (table === "practice_places") {
        return { data: places.find((row) => filters.every(([key, value]) => row[key] === value)) || null, error: null };
      }
      if (table === "practice_services" && (mode === "insert" || mode === "update")) {
        writes.push({ mode, payload });
        return { data: { id: `service-${writes.length}`, ...payload }, error: null };
      }
      return { data: null, error: null };
    },
  };
  return query;
}

const supabase = { from: tableQuery };

function response() {
  return {
    code: 200,
    body: null,
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

async function call(body, auth = { expert, memberships: [] }) {
  const res = response();
  await handlePracticeServices({ body }, res, {
    authorizeSpecialist: async () => auth,
    getSupabase: () => supabase,
  });
  return res;
}

const base = {
  action: "savePracticeService",
  name: "Compatibility synthetic service",
  price_kop: 150000,
  duration_min: 50,
  modules: ["support"],
  module: "support",
  organization_id: null,
};

let result = await call({ ...base, format: "offline", place_id: null, is_active: true });
assert.equal(result.code, 400);
assert.match(result.body.error, /выберите место/i);
assert.equal(writes.length, 0, "invalid offline service never reaches storage");

result = await call({ ...base, format: "offline", place_id: "other-place", is_active: true });
assert.equal(result.code, 403);
assert.equal(writes.length, 0, "foreign workplace never reaches storage");

result = await call({ ...base, format: "offline", place_id: "compat-place", is_active: true });
assert.equal(result.code, 200);
assert.equal(writes.at(-1).payload.place_id, "compat-place");
assert.equal(writes.at(-1).payload.is_active, true);

result = await call({ ...base, format: "online", place_id: "compat-place", is_active: false });
assert.equal(result.code, 200);
assert.equal(writes.at(-1).payload.place_id, null, "online services never retain a physical workplace");
assert.equal(writes.at(-1).payload.is_active, false, "new service can remain an explicit draft");

const writesBeforeLegacyEdit = writes.length;
result = await call({ ...base, id: "legacy-dual-service", format: "online", modules: ["support", "body"] }, {
  expert: { ...expert, allowed_modules: ["support"] }, memberships: [],
});
assert.equal(result.code, 403, "single-module specialist cannot overwrite a dual-module legacy service");
assert.equal(writes.length, writesBeforeLegacyEdit, "legacy service directions are never changed silently");

result = await call({ ...base, format: "online" }, { error: "Требуется авторизация", status: 401 });
assert.equal(result.code, 401, "specialist authentication failures remain explicit");

console.log("Compatibility specialist regression: partial loads, offline workplace, explicit publication, and authorization classification PASS");
