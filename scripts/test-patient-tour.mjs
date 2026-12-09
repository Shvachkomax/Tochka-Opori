import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PATIENT_TOUR_INVITE_DELAY_MS,
  PATIENT_TOUR_INVITE_PULSE_MS,
  PATIENT_TOUR_STEPS,
  parsePatientTourProgress,
  patientTourStepStatus,
  patientTourInviteKey,
  patientTourStorageKey,
  resolveBodyCabinetEntryScreen,
  shouldInviteToPatientTour,
} from "../lib/my-practice/patient-onboarding-tour.js";
import { readFiniteWalletAmount, readWalletBalance } from "../src/lib/walletBalance.js";

const expectedIds = ["overview", "diary", "ai", "specialist", "booking", "health", "complete"];
assert.deepEqual(PATIENT_TOUR_STEPS.support.map(({ id }) => id), expectedIds);
assert.deepEqual(PATIENT_TOUR_STEPS.health.map(({ id }) => id), expectedIds);
assert.equal(new Set(PATIENT_TOUR_STEPS.support.map(({ target }) => target)).size, 6);
assert.equal(new Set(PATIENT_TOUR_STEPS.health.map(({ target }) => target)).size, 6);
assert.equal(PATIENT_TOUR_INVITE_DELAY_MS, 1600);
assert.equal(PATIENT_TOUR_INVITE_PULSE_MS, 10000);

const patientA = "private-session-a";
const patientB = "private-session-b";
const supportA = patientTourStorageKey("support", patientA);
const supportB = patientTourStorageKey("support", patientB);
const healthA = patientTourStorageKey("health", patientA);
assert.notEqual(supportA, supportB, "patients have separate progress");
assert.notEqual(supportA, healthA, "Support and Health have separate progress");
assert.ok(!supportA.includes(patientA), "raw patient/session scope is not exposed in storage keys");
assert.notEqual(patientTourInviteKey("support", patientA), patientTourInviteKey("support", patientB));

assert.deepEqual(parsePatientTourProgress(null), { completed: false, step: 0 });
assert.deepEqual(parsePatientTourProgress("4"), { completed: false, step: 4 });
assert.deepEqual(parsePatientTourProgress("complete"), { completed: true, step: 0 });
assert.deepEqual(parsePatientTourProgress("999"), { completed: false, step: 0 });
assert.equal(shouldInviteToPatientTour(), true, "first visit is invited");
assert.equal(shouldInviteToPatientTour({ dismissed: true }), false, "dismissal persists on repeat visit");
assert.equal(shouldInviteToPatientTour({ completed: true }), false, "completed tour is not invited again");
assert.match(patientTourStepStatus("specialist", { specialists: 0 }), /пока нет/);
assert.match(patientTourStepStatus("booking", { specialists: 1, services: 0 }), /Специалист прикреплён/);
assert.doesNotMatch(patientTourStepStatus("booking", { specialists: 1, services: 0 }), /отсутствует врач/i);
assert.match(patientTourStepStatus("booking", { unavailable: true }), /временно недоступен/);

const incompleteOnboarding = { ok: true, onboarding: { intro_completed: false } };
assert.equal(resolveBodyCabinetEntryScreen({ onboardingResponse: incompleteOnboarding }), "cabinet",
  "continuation login ignores optional incomplete onboarding");
assert.equal(resolveBodyCabinetEntryScreen({ onboardingRequested: true, onboardingResponse: incompleteOnboarding }), "onboarding",
  "the explicit first-use transition keeps the diary information page available");
assert.equal(resolveBodyCabinetEntryScreen({ onboardingRequested: true, onboardingResponse: { ok: true, onboarding: { intro_completed: true } } }), "cabinet",
  "completed onboarding returns to the cabinet");
assert.equal(resolveBodyCabinetEntryScreen({ onboardingRequested: true, onboardingResponse: { ok: false } }), "cabinet",
  "an onboarding read failure cannot block the cabinet");

assert.equal(readFiniteWalletAmount(0), 0, "a real zero balance remains available");
assert.equal(readFiniteWalletAmount("22000"), 22000, "numeric API values are normalized");
assert.equal(readFiniteWalletAmount(undefined), null, "missing balance stays unknown");
assert.equal(readFiniteWalletAmount("not-a-number"), null, "invalid balance never becomes NaN in the UI");
assert.deepEqual(readWalletBalance({ balance_total: "22000", available_credits: 22000, reserved_credits: 0 }), {
  total: 22000, available: 22000, reserved: 0,
});
assert.equal(readWalletBalance({ balance_total: Number.NaN, available_credits: undefined }), null,
  "an unavailable wallet renders a neutral state instead of a false zero");

const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const health = readFileSync(new URL("../src/HealthCabinet.jsx", import.meta.url), "utf8");
const booking = readFileSync(new URL("../src/pages/specialist/PracticePatientBooking.jsx", import.meta.url), "utf8");
const controller = readFileSync(new URL("../src/components/PatientCabinetTour.jsx", import.meta.url), "utf8");
const shared = readFileSync(new URL("../src/components/GuidedTour.jsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/components/PatientCabinetTour.css", import.meta.url), "utf8");
const sharedCss = readFileSync(new URL("../src/components/GuidedTour.css", import.meta.url), "utf8");

assert.ok(app.includes('<PatientCabinetTour profile="support"'));
assert.ok(health.includes('<PatientCabinetTour profile="health"'));
const bodyCabinetLoader = app.slice(app.indexOf("async function loadBodyCabinet"), app.indexOf("function handleBodyIntakeComplete"));
assert.ok(bodyCabinetLoader.includes("if (!onboardingRequested)"), "ordinary Health cabinet entry bypasses optional onboarding");
assert.ok(bodyCabinetLoader.indexOf("if (!onboardingRequested)") < bodyCabinetLoader.indexOf('action: "getBodyOnboarding"'),
  "the cabinet route is fixed before any optional onboarding request can redirect it");
assert.ok(app.includes("{ onboardingRequested: true }"), "the first-use CTA remains the explicit onboarding route");
assert.ok(app.includes("Баланс временно недоступен"), "Support uses a neutral unavailable balance label");
assert.ok(health.includes("Баланс временно недоступен"), "Health uses a neutral unavailable balance label");
assert.ok(booking.includes("readFiniteWalletAmount(result.available_credits)"), "compatibility response cannot write an unknown balance into cabinet state");
for (const target of ["patient-overview", "patient-diary", "patient-ai", "patient-specialist", "patient-booking", "patient-health"]) {
  assert.ok(`${app}\n${health}\n${booking}`.includes(`data-tour-target="${target}"`), `real DOM target ${target} exists`);
}
assert.ok(shared.includes('aria-modal="false"'), "tour does not trap interaction with highlighted controls");
assert.ok(shared.includes("scrollIntoView"), "real targets are brought into view");
assert.ok(controller.includes("reserveMobileSpace"), "patient tour enables safe mobile form handling");
assert.ok(shared.includes("data-tour-mobile-state"), "tour exposes compact and expanded mobile states");
assert.ok(shared.includes("guided-tour-compact"), "focused mobile inputs collapse the tour to a strip");
assert.ok(!shared.includes('{ display: "none" }'), "focused inputs do not hide the tour");
assert.ok(sharedCss.includes("max-height:190px"), "mobile baseline height is increased by 20 CSS pixels");
assert.ok(sharedCss.includes("position:sticky"), "tour header and actions remain reachable when scrolling is unavoidable");
assert.ok(sharedCss.includes("safe-area-inset-bottom"), "tour actions preserve the iPhone safe area");
assert.ok(sharedCss.includes("100dvh"), "tour follows dynamic Safari viewport height");
assert.ok(css.includes("prefers-reduced-motion:reduce"), "patient invitation respects reduced motion");
assert.ok(!controller.includes("fetch("), "tour controller performs no API or medical writes");
assert.ok(!controller.includes("reservePracticeBooking"), "tour never creates a booking");
assert.ok(!controller.includes("HealthLiveConversation"), "tour never starts a voice session");
assert.ok(booking.includes("активных серверных услуг для записи пока нет"), "attached specialist without services has a distinct empty state");
assert.ok(booking.includes("Это не означает, что прикреплённый специалист отсутствует"), "server outage is not reported as no specialist");

console.log("A3.7 patient tour unit checks: PASS (7 steps, scoped progress, contextual empty states, safe real targets)");
