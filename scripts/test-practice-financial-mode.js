import assert from "node:assert/strict";
import { DATABASE_REFS } from "../lib/security/database-architecture.js";
import { resolvePracticeFinancialMode } from "../lib/my-practice/financial-mode.js";
import {
  isMyPracticeServerEnabled,
  isMyPracticeTestServerEnabled,
} from "../lib/my-practice/workspace-handler.js";

const test = {
  MY_PRACTICE_SERVER_ENABLED: "true",
  MY_PRACTICE_ALLOWED_SUPABASE_REF: DATABASE_REFS.test,
  SUPABASE_URL: `https://${DATABASE_REFS.test}.supabase.co`,
  VERCEL_ENV: "preview",
  DEPLOYMENT_PURPOSE: "test",
};
const live = {
  MY_PRACTICE_SERVER_ENABLED: "true",
  MY_PRACTICE_ALLOWED_SUPABASE_REF: DATABASE_REFS.live,
  SUPABASE_URL: `https://${DATABASE_REFS.live}.supabase.co`,
  VERCEL_ENV: "production",
  DEPLOYMENT_PURPOSE: "live",
};

assert.equal(isMyPracticeServerEnabled(test), true, "approved Preview/Test server opens");
assert.equal(isMyPracticeTestServerEnabled(test), true, "synthetic route remains test-only");
assert.deepEqual(resolvePracticeFinancialMode(test), {
  mode: null, code: "FINANCIAL_MODE_REQUIRED", financialActionsAllowed: false,
});
assert.deepEqual(resolvePracticeFinancialMode({ ...test, MY_PRACTICE_FINANCIAL_MODE: "payments_disabled" }), {
  mode: "payments_disabled", code: null, financialActionsAllowed: false,
}, "validated Test enables only the unpaid A4.1 request workflow");
assert.equal(resolvePracticeFinancialMode({ ...test, MY_PRACTICE_FINANCIAL_MODE: "real_payments" }).code, "REAL_PAYMENTS_NOT_IMPLEMENTED");
assert.equal(resolvePracticeFinancialMode({ ...test, MY_PRACTICE_FINANCIAL_MODE: "unknown" }).code, "UNKNOWN_FINANCIAL_MODE");

assert.equal(isMyPracticeServerEnabled(live), true, "production clinical base requires exact live database");
assert.equal(isMyPracticeTestServerEnabled(live), false, "test-only synthetic workspace never opens in Production");
assert.deepEqual(resolvePracticeFinancialMode(live), {
  mode: null, code: "FINANCIAL_MODE_REQUIRED", financialActionsAllowed: false,
}, "A3/A5 Production leaves booking/payment mutations fail-closed when unset");
assert.deepEqual(resolvePracticeFinancialMode({ ...live, MY_PRACTICE_FINANCIAL_MODE: "payments_disabled" }), {
  mode: null, code: "FINANCIAL_MODE_REQUIRED", financialActionsAllowed: false,
}, "payments_disabled cannot activate deferred A4.1 behavior");
assert.equal(resolvePracticeFinancialMode({ ...live, MY_PRACTICE_FINANCIAL_MODE: "real_payments" }).code, "REAL_PAYMENTS_NOT_IMPLEMENTED");
assert.equal(resolvePracticeFinancialMode({ ...live, MY_PRACTICE_FINANCIAL_MODE: "unknown" }).code, "UNKNOWN_FINANCIAL_MODE");
assert.equal(resolvePracticeFinancialMode({ ...live, SUPABASE_URL: `https://${DATABASE_REFS.test}.supabase.co` }).code, "UNTRUSTED_FINANCIAL_ENVIRONMENT");

console.log("Practice financial modes: PASS (Test unpaid requests enabled; Production and real payments fail closed)");
