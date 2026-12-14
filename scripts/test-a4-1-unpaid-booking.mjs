import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

const db = new PGlite({ extensions: { btree_gist } });
const migration = (file) => readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8");
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const row = async (query, values = []) => (await db.query(query, values)).rows[0];
const value = async (query, values = []) => Object.values(await row(query, values))[0];

const expert = id(1);
const otherExpert = id(2);
const organization = id(3);
const otherOrganization = id(4);
const service = id(10);
const wallet = id(20);
const owner = id(30);
const otherOwner = id(31);

const request = (key, startsAt, actingOwner = owner, session = "support-session") => value(`
  select request_practice_booking_without_payment(
    $1, $2, null, $3, 'anonymous_case', $4, $5, $6, null, $7
  )
`, [expert, organization, service, actingOwner, session, startsAt, key]);

const respond = (bookingId, decision, key, actingExpert = expert, actingOrganization = organization) => value(`
  select respond_practice_booking_request($1, $2, $3, $4, $5)
`, [bookingId, actingExpert, actingOrganization, decision, key]);

const cancel = (bookingId, key, actingOwner = owner) => value(`
  select cancel_practice_booking_request($1, 'anonymous_case', $2, $3)
`, [bookingId, actingOwner, key]);

async function financialSnapshot() {
  return {
    wallets: await row("select count(*)::int as rows, coalesce(sum(balance), 0)::bigint as balance, coalesce(sum(total_used), 0)::bigint as used from usage_wallets"),
    ledger: await value("select count(*)::int from usage_ledger"),
    bookingCredits: await value("select count(*)::int from practice_booking_credits"),
    payments: await value("select count(*)::int from practice_payments"),
    commissions: await value("select count(*)::int from practice_commissions"),
  };
}

try {
  await db.exec(`
    create extension btree_gist;
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create table experts(id uuid primary key);
    create table organizations(id uuid primary key);
  `);

  const baseline = await migration("20260814000000_production_baseline.sql");
  for (const table of ["usage_wallets", "usage_ledger"]) {
    const statement = baseline.match(new RegExp(`CREATE TABLE public.${table} \\([\\s\\S]*?\\n\\);`))[0];
    await db.exec(statement);
    await db.exec(`alter table ${table} add primary key(id)`);
  }
  await db.exec(`
    alter table usage_ledger add column reversed_usage_id uuid references usage_ledger(id);
    create unique index on usage_ledger(wallet_id, request_id);
    grant select, insert, update on usage_wallets, usage_ledger to service_role;
  `);

  for (const file of [
    "20261109120000_my_practice_bookings_a2.sql",
    "20261109130000_my_practice_bookings_a2_corrective.sql",
    "20261109140000_my_practice_bookings_a2_ttl_semantics.sql",
    "20261110022907_my_practice_bookings_a2_hardening.sql",
    "20261116090231_practice_booking_credit_payments.sql",
    "20261121083234_a381_scope_booking_availability.sql",
  ]) {
    await db.exec(await migration(file));
  }

  await db.query("insert into experts values ($1), ($2)", [expert, otherExpert]);
  await db.query("insert into organizations values ($1), ($2)", [organization, otherOrganization]);
  await db.query(`
    insert into practice_services(id, expert_id, organization_id, name, format, price_kop, duration_min, is_active)
    values ($1, $2, $3, 'A4.1 synthetic service', 'video', 1000, 60, true)
  `, [service, expert, organization]);
  await db.query(`
    insert into practice_availability(expert_id, organization_id, weekday, start_time, end_time)
    select $1, $2, day, '00:00', '23:59' from generate_series(1, 7) day
  `, [expert, organization]);
  await db.query(`
    insert into usage_wallets(id, owner_type, owner_id, module, balance, total_used, refill_mode)
    values ($1, 'anonymous_case', $2, 'support', 5000, 0, 'on_zero')
  `, [wallet, owner]);

  // A historical credit-backed row exists before A4.1. The new migration must
  // not infer its booking_flow from old data.
  const historicalBooking = id(40);
  await db.query(`
    insert into practice_bookings(
      id, expert_id, organization_id, service_id, owner_type, owner_id, session_id,
      status, starts_at, ends_at, idempotency_key, expires_at
    ) values (
      $1, $2, $3, $4, 'anonymous_case', $5, 'historical-session',
      'confirmed', '2099-01-01 08:00Z', '2099-01-01 09:00Z', 'historical-credit', null
    )
  `, [historicalBooking, expert, organization, service, owner]);
  await db.query(`
    insert into practice_booking_credits(booking_id, wallet_id, price_kop, charged_credits)
    values ($1, $2, 1000, 100)
  `, [historicalBooking, wallet]);

  await db.exec(await migration("20261204105318_a4_1_unpaid_booking.sql"));

  assert.equal(
    await value("select booking_flow from practice_bookings where id = $1", [historicalBooking]),
    null,
    "historical bookings remain deliberately unclassified",
  );

  // New authoritative credit rows mark only their own booking.
  const futureCreditBooking = id(41);
  await db.query(`
    insert into practice_bookings(
      id, expert_id, organization_id, service_id, owner_type, owner_id, session_id,
      status, starts_at, ends_at, idempotency_key, expires_at
    ) values (
      $1, $2, $3, $4, 'anonymous_case', $5, 'future-credit-session',
      'confirmed', '2099-01-01 09:00Z', '2099-01-01 10:00Z', 'future-credit', null
    )
  `, [futureCreditBooking, expert, organization, service, owner]);
  await db.query(`
    insert into practice_booking_credits(booking_id, wallet_id, price_kop, charged_credits)
    values ($1, $2, 1000, 100)
  `, [futureCreditBooking, wallet]);
  assert.equal(
    await value("select booking_flow from practice_bookings where id = $1", [futureCreditBooking]),
    "test_credits",
    "a future credit record supplies an authoritative flow marker",
  );

  const financeBefore = await financialSnapshot();

  const first = await request("a4-request-first", "2100-01-10T10:00:00.000Z");
  assert.equal(first.status, "requested");
  assert.equal(first.payment_required, false);
  assert.equal(await value("select booking_flow from practice_bookings where id = $1", [first.id]), "unpaid_request");
  assert.equal(await value("select count(*)::int from practice_booking_notifications where booking_id = $1", [first.id]), 1);

  const replay = await request("a4-request-first", "2100-01-10T10:00:00.000Z");
  assert.equal(replay.id, first.id);
  assert.equal(replay.idempotent_replay, true);
  assert.equal(await value("select count(*)::int from practice_booking_notifications where booking_id = $1", [first.id]), 1);
  await assert.rejects(
    request("a4-request-first", "2100-01-10T10:00:00.000Z", otherOwner, "other-session"),
    { code: "23505" },
    "request replay re-authorizes the canonical owner",
  );
  await assert.rejects(
    request("a4-request-first", "2100-01-10T15:00:00.000Z"),
    { code: "23505" },
    "one idempotency key cannot be reused with a conflicting slot",
  );

  await assert.rejects(
    request("a4-same-slot", "2100-01-10T10:00:00.000Z", otherOwner, "other-session"),
    { code: "23P01" },
    "requested blocks the occupied interval",
  );
  const adjacent = await request("a4-adjacent", "2100-01-10T11:00:00.000Z", otherOwner, "other-session");
  assert.equal(adjacent.status, "requested", "half-open adjacent slot remains available");
  assert.equal((await cancel(adjacent.id, "a4-adjacent-cancel", otherOwner)).status, "cancelled");

  await assert.rejects(respond(first.id, "confirmed", "wrong-expert", otherExpert), { code: "42501" });
  await assert.rejects(respond(first.id, "confirmed", "wrong-org", expert, otherOrganization), { code: "42501" });
  const confirmed = await respond(first.id, "confirmed", "a4-confirm-first");
  assert.equal(confirmed.status, "confirmed");
  assert.equal((await respond(first.id, "confirmed", "a4-confirm-first")).idempotent_replay, true);
  await assert.rejects(
    respond(first.id, "confirmed", "a4-confirm-first", otherExpert),
    { code: "42501" },
    "decision replay re-authorizes the specialist",
  );
  assert.equal(
    await value("select count(*)::int from practice_booking_notifications where booking_id = $1 and event = 'booking_confirmed'", [first.id]),
    1,
    "specialist decision creates one patient notification",
  );
  await assert.rejects(
    request("a4-confirmed-slot-still-busy", "2100-01-10T10:00:00.000Z", otherOwner, "other-session"),
    { code: "23P01" },
    "confirmed retains the occupied interval",
  );
  await assert.rejects(cancel(first.id, "cancel-confirmed"), { code: "P0003" }, "confirmed cancellation is not implemented");

  const declinedRequest = await request("a4-decline-request", "2100-01-10T12:00:00.000Z");
  assert.equal((await respond(declinedRequest.id, "declined", "a4-decline")).status, "declined");
  const replacement = await request("a4-released-after-decline", "2100-01-10T12:00:00.000Z", otherOwner, "other-session");
  assert.equal(replacement.status, "requested", "declined releases the slot");
  await assert.rejects(cancel(replacement.id, "wrong-owner-cancel", owner), { code: "42501" });
  assert.equal((await cancel(replacement.id, "replacement-cancel", otherOwner)).status, "cancelled");
  assert.equal((await cancel(replacement.id, "replacement-cancel", otherOwner)).idempotent_replay, true);
  await assert.rejects(
    cancel(replacement.id, "replacement-cancel", owner),
    { code: "42501" },
    "cancellation replay re-authorizes the canonical owner",
  );
  assert.equal(
    await value("select count(*)::int from practice_booking_notifications where booking_id = $1 and event = 'booking_cancelled'", [replacement.id]),
    1,
    "patient cancellation creates one specialist notification",
  );

  const race = await request("a4-decision-race", "2100-01-10T14:00:00.000Z");
  const raceResults = await Promise.allSettled([
    respond(race.id, "confirmed", "race-confirm"),
    respond(race.id, "declined", "race-decline"),
    cancel(race.id, "race-cancel"),
  ]);
  assert.equal(raceResults.filter(({ status }) => status === "fulfilled").length, 1);
  assert.equal(raceResults.filter(({ status }) => status === "rejected").length, 2);
  assert.equal(
    await value("select count(*)::int from practice_booking_notifications where booking_id = $1", [race.id]),
    2,
    "a request and exactly one terminal transition each notify once",
  );

  const slotRace = await Promise.allSettled([
    request("a4-slot-race-a", "2100-01-10T16:00:00.000Z"),
    request("a4-slot-race-b", "2100-01-10T16:00:00.000Z", otherOwner, "other-session"),
  ]);
  assert.equal(slotRace.filter(({ status }) => status === "fulfilled").length, 1);
  assert.equal(slotRace.filter(({ status }) => status === "rejected").length, 1);
  assert.equal(slotRace.find(({ status }) => status === "rejected").reason.code, "23P01");

  const financeAfter = await financialSnapshot();
  assert.deepEqual(financeAfter, financeBefore, "unpaid flow has a zero financial delta");

  const functionBodies = await db.query(`
    select pg_get_functiondef(p.oid) as definition
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in (
         'request_practice_booking_without_payment',
         'respond_practice_booking_request',
         'cancel_practice_booking_request'
       )
  `);
  for (const { definition } of functionBodies.rows) {
    assert.doesNotMatch(definition, /usage_wallets|usage_ledger|practice_booking_credits|practice_payments|practice_commissions/i);
  }
  assert.equal(
    await value("select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'practice_booking_notifications' and column_name = 'payload'"),
    0,
    "notifications cannot persist a clinical payload",
  );

  await db.exec("set role anon");
  await assert.rejects(db.query("select * from practice_booking_notifications"), { code: "42501" });
  await assert.rejects(
    request("anon-forbidden", "2100-01-10T18:00:00.000Z"),
    { code: "42501" },
  );
  await db.exec("reset role");

  await db.exec("set role service_role");
  const serviceRoleRequest = await request("service-role-unpaid", "2100-01-10T18:00:00.000Z");
  assert.equal(serviceRoleRequest.status, "requested");
  assert.equal((await cancel(serviceRoleRequest.id, "service-role-cancel")).status, "cancelled");
  await db.exec("reset role");

  console.log("A4.1 isolated PostgreSQL PASS: forward migration, historical preservation, request/decision/cancel idempotency, half-open and race guards, notification dedupe, scope checks, grants, and zero unpaid financial delta.");
} finally {
  await db.close();
}
