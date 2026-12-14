import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeMyPracticeWorkspace,SYNTHETIC_PRACTICE_SERVICE_NAMES} from "../lib/my-practice/workspace-validation.js";
import {isMyPracticeServerEnabled} from "../lib/my-practice/workspace-handler.js";
const repo=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const cabinet=repo("src/pages/specialist/SpecialistCabinet.jsx");
const publicEntry=repo("src/main.jsx");
const client=repo("src/pages/specialist/MyPracticeServerWorkspace.jsx");
const bookingPanel=repo("src/pages/specialist/PracticeBookingPanel.jsx");
const patientBooking=repo("src/pages/specialist/PracticePatientBooking.jsx");
const calendar=repo("src/pages/specialist/MyPracticeCalendar.jsx");
assert(cabinet.includes("!selectedClient && ("));

assert(!cabinet.includes("<MyPracticeServerWorkspace"),"Technical workspace editor must not be exposed in specialist cabinet");
assert(!publicEntry.includes("MyPracticeServerWorkspace"),"Remote workspace must not be available on public demo route");
assert(client.includes('credentials:"same-origin"'));
assert(client.includes('callWorkspace("getMyPracticeWorkspace")'));
assert(client.includes('callWorkspace("saveMyPracticeWorkspace"'));
assert(!client.includes("localStorage"));
assert(bookingPanel.includes('callPractice("savePracticeService"'),"authenticated catalog saves through server API");
assert(bookingPanel.includes('data-testid="a2-service-published"'),"service publication is an explicit specialist choice");
assert(bookingPanel.includes("is_active: isActive, organization_id: organizationId"),"service publication state is persisted through the server API");
assert(bookingPanel.includes('format === "offline" && !placeId'),"offline services require a selected workplace before submission");
assert(bookingPanel.includes('service.is_active ? "Опубликована" : "Черновик"'),"published status is visible");
assert(!bookingPanel.includes('.catch(() => ({ services: [] }))'),"server failures are not presented as empty services");
assert(bookingPanel.includes("Promise.allSettled"),"independent practice resources can load partially");
assert(bookingPanel.includes("Ранее загруженные данные сохранены"),"partial load failures preserve prior data explicitly");
assert(bookingPanel.includes("!loadErrors.services"),"a failed service request cannot render a false empty catalog");
assert(bookingPanel.includes("PracticeTour"),"authenticated server cabinet keeps the three-step A3.6 tour");
assert(patientBooking.includes('declined: "Отклонена специалистом"'),"patient cabinet labels declined requests safely");
assert(patientBooking.includes('statuses[status] || "Статус не распознан"'),"patient cabinet has a neutral unknown-status fallback");
assert(patientBooking.includes('status === "held" || status === "requested" || status === "confirmed"'),"unknown patient statuses cannot enable legacy booking actions");
assert(patientBooking.includes('booking.booking_flow === "unpaid_request" && status === "requested"'),"unpaid patient cancellation stays scoped to requested bookings");
assert(bookingPanel.includes('declined: "Отклонена специалистом"'),"specialist cabinet labels declined requests safely");
assert(bookingPanel.includes('bookingStatuses[booking.status] || "Статус не распознан"'),"specialist cabinet has a neutral unknown-status fallback");
assert(bookingPanel.includes('booking.booking_flow === "unpaid_request" && booking.status === "requested"'),"A4.1 decision controls stay scoped to requested unpaid bookings");
assert(bookingPanel.includes('booking.booking_flow !== "unpaid_request" && booking.status === "confirmed"'),"legacy completion action stays isolated from unpaid requests");
assert(calendar.includes('["declined", "cancelled", "expired"].includes(booking.status)'),"terminal requests are excluded from the active server calendar");
assert(SYNTHETIC_PRACTICE_SERVICE_NAMES.length>=3);
assert(!isMyPracticeServerEnabled({}));
const org="00000000-0000-4000-8000-000000000002";
const doc={
  scope:"synthetic",
  catalog:[{organization_id:org,offers:[{id:"srv-1",name:SYNTHETIC_PRACTICE_SERVICE_NAMES[0],priceRub:2500,minutes:45,format:"offline",status:"active"}]}],
  schedule:[],
};
assert.deepEqual(normalizeMyPracticeWorkspace(doc,[org]),doc);
const withRealName=structuredClone(doc);withRealName.catalog[0].offers[0].name="Пациент Иванов";
assert.throws(()=>normalizeMyPracticeWorkspace(withRealName,[org]),/учебные наименования/);
console.log("My Practice private server UI: PASS (auth-only routing, gated client, synthetic labels)");
