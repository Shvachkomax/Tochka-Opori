import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PATIENT_TOUR_STEPS } from "../lib/my-practice/patient-onboarding-tour.js";
import { TOUR_STEPS } from "../lib/my-practice/onboarding-tour.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migration-artifacts/production-r234a/20261123070309_r232_production_clinical_base_a3_a5.sql");
const bodyUi = read("src/BodyServiceRequests.jsx");
const supportUi = read("src/App.jsx");
const doctorUi = read("src/pages/specialist/PracticeBookingPanel.jsx");
const patientUi = read("src/pages/specialist/PracticePatientBooking.jsx");
const handler = read("lib/my-practice/booking-handler.js");
const financialMode = read("lib/my-practice/financial-mode.js");
const patientCatalog = read("lib/my-practice/patient-cabinet.js");
const sessionApi = read("api/session.js");

assert(migration.includes("modules text[] not null"));
assert(migration.includes("array['support', 'body']::text[]"));
assert(migration.includes("practice_services_modules_check"));
assert(migration.includes("practice_services_active_modules_idx"));
assert(!migration.match(/disable row level security|grant\s+.*anon|drop table/i));

assert(bodyUi.includes("Задать вопрос специалисту"));
assert(bodyUi.includes("Записаться к своему специалисту"));
assert(bodyUi.includes("Стоимость уточняется специалистом. Отправка вопроса не резервирует и не списывает кредиты."));
assert(bodyUi.includes("<PracticePatientBooking"));
assert(!bodyUi.includes('apiCall("getServicePricing"'));
assert(!bodyUi.includes("Загрузка актуальных тарифов"));

assert(supportUi.includes('request_type: "question"'));
assert(supportUi.includes("Стоимость уточняется специалистом. Отправка вопроса не резервирует и не списывает кредиты."));
for (const oldPrice of ["credits: 10000", "credits: 20000", "credits: 75000"]) {
  assert(!supportUi.includes(oldPrice), `ordinary Support UI must not embed ${oldPrice}`);
}

assert(sessionApi.includes("A3.8.2 ordinary Health questions are deliberately unpriced"));
assert(sessionApi.includes("effectiveServiceCode = null"));
assert(sessionApi.includes('requestType = "text_question"'));
assert(sessionApi.includes("A3.8.2 ordinary Support questions are unpriced"));
assert(sessionApi.includes('requestType = "question"'));
assert(sessionApi.includes('.from("service_pricing")'), "legacy pricing dependency remains available");

assert(patientCatalog.includes('.contains("modules", [module])'));
assert(patientCatalog.includes("getAttachedPracticeService"));
assert(handler.includes("BOOKING_MUTATION_ACTIONS"), "booking mutations remain behind one server gate");
assert(!handler.includes("reserve_practice_booking_with_credits"), "paid booking RPC is absent");
assert(handler.includes("request_practice_booking_without_payment"), "approved A4.1 unpaid request RPC is present");
assert(financialMode.includes("FINANCIAL_MODE_REQUIRED"), "Production and unconfigured environments remain fail closed");
assert(financialMode.includes("isMyPracticeTestEnvironment"), "unpaid mode is tied to the isolated Test context");
assert(handler.includes("getAttachedPracticeService(supabase, owner, service_id)"));
assert(handler.includes("Нет доступа к выбранному разделу"));
assert(handler.includes("Сессия пациента не проверена"));

assert(doctorUi.includes("a2-service-module-${value}"));
assert(doctorUi.includes('[["support", "Support"], ["body", "Health"]]'));
assert(!doctorUi.includes("Кредитный эквивалент рассчитает сервер после сохранения цены."));
assert(!doctorUi.includes("Math.ceil(Number(price || 0) * 10)"));
assert(patientUi.includes("NewBookingForm"));
assert(!patientUi.includes("credits_per_ruble"));
assert(patientUi.includes("Будет создана заявка без оплаты."));
assert(patientUi.includes("без списания средств и без подтверждения платежа"));

assert(doctorUi.includes('mutate("resetPracticeAvailabilityDefaults"'));
assert(doctorUi.includes("Сделать выходным"));
assert(doctorUi.includes("Добавить исключение"));
assert.equal(TOUR_STEPS.length, 3, "A3.6 doctor tour remains three steps");
assert.equal(PATIENT_TOUR_STEPS.support.length, 7, "A3.7 Support tour remains seven steps");
assert.equal(PATIENT_TOUR_STEPS.health.length, 7, "A3.7 Health tour remains seven steps");

console.log("A3.8.2/A4.1 unified services: attached catalog, Test-only unpaid requests, Production fail-closed, schedule and tours PASS");
