import assert from "node:assert/strict";
import fc from "fast-check";
import { DATABASE_REFS } from "../lib/security/database-architecture.js";
import {
  PRACTICE_FINANCIAL_MODES,
  resolvePracticeFinancialMode,
} from "../lib/my-practice/financial-mode.js";
import { isBlockedPracticeBookingMutation } from "../lib/my-practice/booking-handler.js";

const production = {
  MY_PRACTICE_SERVER_ENABLED: "true",
  MY_PRACTICE_ALLOWED_SUPABASE_REF: DATABASE_REFS.live,
  SUPABASE_URL: `https://${DATABASE_REFS.live}.supabase.co`,
  VERCEL_ENV: "production",
  DEPLOYMENT_PURPOSE: "live",
};

const test = {
  MY_PRACTICE_SERVER_ENABLED: "true",
  MY_PRACTICE_ALLOWED_SUPABASE_REF: DATABASE_REFS.test,
  SUPABASE_URL: `https://${DATABASE_REFS.test}.supabase.co`,
  VERCEL_ENV: "preview",
  DEPLOYMENT_PURPOSE: "test",
  MY_PRACTICE_FINANCIAL_MODE: PRACTICE_FINANCIAL_MODES.PAYMENTS_DISABLED,
};

const requestedMode = fc.oneof(
  fc.constant(undefined),
  fc.constant(""),
  fc.constant(PRACTICE_FINANCIAL_MODES.PAYMENTS_DISABLED),
  fc.constant(PRACTICE_FINANCIAL_MODES.REAL_PAYMENTS),
  fc.string({ maxLength: 64 }),
);

fc.assert(fc.property(requestedMode, (mode) => {
  const financial = resolvePracticeFinancialMode({
    ...production,
    MY_PRACTICE_FINANCIAL_MODE: mode,
  });
  assert.equal(financial.mode, null);
  assert.equal(financial.financialActionsAllowed, false);
}), { numRuns: 500 });

fc.assert(fc.property(
  fc.string({ minLength: 1, maxLength: 40 })
    .filter((ref) => ref !== DATABASE_REFS.live && ref !== DATABASE_REFS.test),
  (untrustedRef) => {
    const financial = resolvePracticeFinancialMode({
      ...test,
      MY_PRACTICE_ALLOWED_SUPABASE_REF: untrustedRef,
      SUPABASE_URL: `https://${untrustedRef}.supabase.co`,
    });
    assert.equal(financial.mode, null);
    assert.equal(financial.code, "UNTRUSTED_FINANCIAL_ENVIRONMENT");
  },
), { numRuns: 300 });

const paymentActions = [
  "confirmPracticeTestPayment",
  "payPracticeBookingCredits",
  "completePracticeBooking",
];
const unpaidActions = ["reservePracticeBooking", "cancelPracticeBookingPublic"];
fc.assert(fc.property(fc.constantFrom(...paymentActions), (action) => {
  assert.equal(isBlockedPracticeBookingMutation(action, resolvePracticeFinancialMode(test)), true);
}), { numRuns: 100 });
fc.assert(fc.property(fc.constantFrom(...unpaidActions), (action) => {
  assert.equal(isBlockedPracticeBookingMutation(action, resolvePracticeFinancialMode(test)), false);
}), { numRuns: 100 });

console.log("A4.1 fast-check PASS: Production stays fail-closed, untrusted DB refs fail closed, and Test enables only unpaid request/cancel mutations.");
