import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handlePracticeBooking } from "../lib/my-practice/booking-handler.js";

Object.assign(process.env, {
  MY_PRACTICE_SERVER_ENABLED: "true",
  VERCEL_ENV: "preview",
  DEPLOYMENT_PURPOSE: "test",
  MY_PRACTICE_ALLOWED_SUPABASE_REF: "eehyehlhiyztciaezaus",
  SUPABASE_URL: "https://eehyehlhiyztciaezaus.supabase.co",
  MY_PRACTICE_FINANCIAL_MODE: "payments_disabled",
});

const doctor = { id: "a4-doctor", allowed_modules: ["support"] };
const otherDoctor = { id: "a4-other-doctor", allowed_modules: ["support"] };
const org = "a4-org";
const otherOrg = "a4-other-org";
const memberships = [{ organization_id: org, organization_name: "A4 Clinic", status: "active" }];
const owner = { ownerType: "anonymous_case", ownerId: "a4-owner", sessionId: "a4-session", module: "support" };
const otherOwner = { ...owner, ownerId: "a4-other-owner", sessionId: "a4-other-session" };

const supportRequest = {
  id: "support-request",
  expert_id: doctor.id,
  organization_id: org,
  owner_type: owner.ownerType,
  owner_id: owner.ownerId,
  session_id: owner.sessionId,
  status: "requested",
  booking_flow: "unpaid_request",
  starts_at: "2099-02-01T10:00:00.000Z",
  practice_services: { name: "Support request" },
  practice_places: { name: "Room A" },
};

const tables = {
  practice_bookings: [
    supportRequest,
    {
      ...supportRequest,
      id: "health-request",
      owner_type: "anonymous_profile",
      owner_id: "health-owner",
      session_id: "health-session",
      starts_at: "2099-02-01T11:00:00.000Z",
      practice_services: { name: "Health request" },
    },
    {
      ...supportRequest,
      id: "foreign-org-request",
      organization_id: otherOrg,
      owner_id: "foreign-owner",
      starts_at: "2099-02-01T12:00:00.000Z",
    },
    {
      ...supportRequest,
      id: "credit-booking",
      booking_flow: "test_credits",
      status: "confirmed",
      starts_at: "2099-02-01T13:00:00.000Z",
    },
    {
      ...supportRequest,
      id: "cancel-me",
      starts_at: "2099-02-01T14:00:00.000Z",
    },
  ],
  practice_booking_notifications: [
    {
      id: "notification-support",
      recipient_type: "specialist",
      recipient_expert_id: doctor.id,
      event: "booking_requested",
      practice_bookings: supportRequest,
    },
    {
      id: "notification-health",
      recipient_type: "specialist",
      recipient_expert_id: doctor.id,
      event: "booking_requested",
      practice_bookings: null,
    },
    {
      id: "notification-foreign-org",
      recipient_type: "specialist",
      recipient_expert_id: doctor.id,
      event: "booking_requested",
      practice_bookings: null,
    },
  ],
  patient_assignments: [],
  patient_access: [],
  practice_patient_profile_links: [],
};
tables.practice_booking_notifications[1].practice_bookings = tables.practice_bookings[1];
tables.practice_booking_notifications[2].practice_bookings = tables.practice_bookings[2];

function valueAt(record, path) {
  return path.split(".").reduce((current, key) => current?.[key], record);
}

function from(table) {
  const filters = [];
  let one = false;
  const query = {
    select: () => query,
    order: () => query,
    limit: () => query,
    eq(key, expected) { filters.push((record) => valueAt(record, key) === expected); return query; },
    is(key, expected) { return query.eq(key, expected); },
    in(key, values) { filters.push((record) => values.includes(valueAt(record, key))); return query; },
    maybeSingle() { one = true; return query; },
    then(resolve) {
      const data = (tables[table] || []).filter((record) => filters.every((filter) => filter(record)));
      return resolve({ data: one ? data[0] || null : data, error: null });
    },
  };
  return query;
}

const rpcCalls = [];
const supabase = {
  from,
  async rpc(name, args) {
    rpcCalls.push({ name, args });
    if (name === "respond_practice_booking_request") {
      const booking = tables.practice_bookings.find(({ id }) => id === args.p_booking_id);
      booking.status = args.p_decision;
      return { data: { booking_id: booking.id, status: booking.status, payment_performed: false }, error: null };
    }
    if (name === "cancel_practice_booking_request") {
      const booking = tables.practice_bookings.find(({ id }) => id === args.p_booking_id);
      booking.status = "cancelled";
      return { data: { booking_id: booking.id, status: booking.status, payment_performed: false }, error: null };
    }
    throw new Error(`Unexpected RPC ${name}`);
  },
};

function response() {
  return {
    code: 200,
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(data) { return { code: this.code, data }; },
  };
}

const deps = {
  getSupabase: () => supabase,
  authorizeSpecialist: async () => ({ expert: doctor, memberships }),
  resolvePatient: async (sessionId, token) => token === "verified"
    ? [owner, otherOwner].find(({ sessionId: candidate }) => candidate === sessionId) || null
    : null,
};

const invoke = (body, overrides = {}) => handlePracticeBooking({ body }, response(), { ...deps, ...overrides });

const supportList = await invoke({
  action: "listPracticeBookings", organization_id: org, module: "support",
});
assert.equal(supportList.code, 200);
assert.deepEqual(
  supportList.data.bookings.map(({ id }) => id).sort(),
  ["cancel-me", "credit-booking", "support-request"],
  "specialist list is limited to its organization and module",
);
assert.deepEqual(supportList.data.notifications.map(({ id }) => id), ["notification-support"]);
assert(supportList.data.bookings.every(({ client_ref }) => client_ref === null), "a booking alone never grants medical-card access");

const decision = await invoke({
  action: "respondPracticeBookingRequest",
  booking_id: "support-request",
  organization_id: org,
  module: "support",
  decision: "confirmed",
  idempotency_key: "decision-key",
  expert_id: otherDoctor.id,
  decision_by_expert_id: otherDoctor.id,
});
assert.equal(decision.code, 200);
assert.equal(decision.data.status, "confirmed");
assert.deepEqual(rpcCalls.at(-1), {
  name: "respond_practice_booking_request",
  args: {
    p_booking_id: "support-request",
    p_expert_id: doctor.id,
    p_organization_id: org,
    p_decision: "confirmed",
    p_idempotency_key: "decision-key",
  },
}, "specialist identity is derived from authenticated server context, not client payload");

const healthDenied = await invoke({
  action: "respondPracticeBookingRequest",
  booking_id: "health-request",
  organization_id: org,
  module: "support",
  decision: "confirmed",
  idempotency_key: "health-denied",
});
assert.equal(healthDenied.code, 403, "Support entitlement cannot resolve a Health request");

const foreignOrgDenied = await invoke({
  action: "respondPracticeBookingRequest",
  booking_id: "foreign-org-request",
  organization_id: org,
  module: "support",
  decision: "declined",
  idempotency_key: "foreign-org-denied",
});
assert.equal(foreignOrgDenied.code, 403, "organization context cannot be substituted");

const otherDoctorDenied = await invoke({
  action: "respondPracticeBookingRequest",
  booking_id: "cancel-me",
  organization_id: org,
  module: "support",
  decision: "declined",
  idempotency_key: "other-doctor-denied",
}, { authorizeSpecialist: async () => ({ expert: otherDoctor, memberships }) });
assert.equal(otherDoctorDenied.code, 403, "another specialist cannot resolve the request");

const creditDenied = await invoke({
  action: "respondPracticeBookingRequest",
  booking_id: "credit-booking",
  organization_id: org,
  module: "support",
  decision: "declined",
  idempotency_key: "credit-denied",
});
assert.equal(creditDenied.code, 409, "unpaid decision path cannot alter a credit booking");

const missingCancelKey = await invoke({
  action: "cancelPracticeBookingPublic",
  booking_id: "cancel-me",
  session_id: owner.sessionId,
  access_token: "verified",
});
assert.equal(missingCancelKey.code, 400);

const otherOwnerDenied = await invoke({
  action: "cancelPracticeBookingPublic",
  booking_id: "cancel-me",
  idempotency_key: "other-owner-cancel",
  session_id: otherOwner.sessionId,
  access_token: "verified",
});
assert.equal(otherOwnerDenied.code, 403, "another patient cannot cancel the request");

const cancellation = await invoke({
  action: "cancelPracticeBookingPublic",
  booking_id: "cancel-me",
  idempotency_key: "patient-cancel",
  session_id: owner.sessionId,
  access_token: "verified",
});
assert.equal(cancellation.code, 200);
assert.equal(cancellation.data.payment_performed, false);
assert.deepEqual(rpcCalls.at(-1), {
  name: "cancel_practice_booking_request",
  args: {
    p_booking_id: "cancel-me",
    p_owner_type: owner.ownerType,
    p_owner_id: owner.ownerId,
    p_idempotency_key: "patient-cancel",
  },
});

const apiSource = readFileSync(new URL("../api/practice-booking.js", import.meta.url), "utf8");
const patientSource = readFileSync(new URL("../src/pages/specialist/PracticePatientBooking.jsx", import.meta.url), "utf8");
const specialistSource = readFileSync(new URL("../src/pages/specialist/PracticeBookingPanel.jsx", import.meta.url), "utf8");
assert(apiSource.includes('case "respondPracticeBookingRequest"'));
assert(patientSource.includes("booking_declined"));
assert(patientSource.includes("idempotency_key: cancellation.idempotency_key"));
assert(specialistSource.includes('respondToRequest(booking, "confirmed")'));
assert(specialistSource.includes('respondToRequest(booking, "declined")'));
assert(specialistSource.includes('booking.booking_flow !== "unpaid_request" && booking.status === "confirmed"'));

console.log("A4.1 handler/UI PASS: canonical patient cancellation, specialist/org/module isolation, booking-flow separation, in-cabinet notification filtering, and no booking-derived medical access.");
