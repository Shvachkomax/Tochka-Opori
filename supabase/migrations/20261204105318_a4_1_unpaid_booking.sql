-- A4.1: explicitly unpaid booking requests with specialist decisions.
--
-- This is a forward-only migration from the active A2/A3 schema. Historical
-- bookings intentionally keep booking_flow = null: a prior row is not assumed
-- to be unpaid or credit-backed without an authoritative financial record.

alter table public.practice_bookings
  add column booking_flow text null,
  add column decision_at timestamptz null,
  add column decision_by_expert_id uuid null references public.experts(id) on delete restrict,
  add column decision_idempotency_key text null,
  add column cancellation_idempotency_key text null;

-- Refuse to guess which CHECK is the status contract. The expected active
-- schema has exactly one status CHECK; any drift must be investigated first.
do $$
declare
  v_constraint_names text[];
  v_constraint_name text;
begin
  select array_agg(conname order by conname)
    into v_constraint_names
    from pg_constraint
   where conrelid = 'public.practice_bookings'::regclass
     and contype = 'c'
     and pg_get_constraintdef(oid) ~ '\mstatus\M';

  if coalesce(cardinality(v_constraint_names), 0) <> 1 then
    raise exception using
      errcode = 'P0004',
      message = 'Unexpected practice_bookings status constraint set',
      detail = coalesce(array_to_string(v_constraint_names, ', '), 'none');
  end if;

  if exists (
    select 1
      from public.practice_bookings
     where status not in ('held', 'requested', 'confirmed', 'declined', 'completed', 'cancelled', 'expired')
  ) then
    raise exception using
      errcode = '23514',
      message = 'Unknown historical practice booking status';
  end if;

  v_constraint_name := v_constraint_names[1];
  execute format('alter table public.practice_bookings drop constraint %I', v_constraint_name);
end
$$;

alter table public.practice_bookings
  add constraint practice_bookings_status_check
  check (status in ('held', 'requested', 'confirmed', 'declined', 'completed', 'cancelled', 'expired'));

alter table public.practice_bookings
  add constraint practice_bookings_booking_flow_check
    check (booking_flow is null or booking_flow in ('unpaid_request', 'test_credits')),
  add constraint practice_bookings_unpaid_status_flow_check
    check (status not in ('requested', 'declined') or booking_flow = 'unpaid_request'),
  add constraint practice_bookings_decision_metadata_check
    check (
      (decision_at is null and decision_by_expert_id is null and decision_idempotency_key is null)
      or (
        booking_flow = 'unpaid_request'
        and decision_at is not null
        and decision_by_expert_id is not null
        and decision_idempotency_key is not null
        and length(btrim(decision_idempotency_key)) between 1 and 128
      )
    ),
  add constraint practice_bookings_cancellation_idempotency_check
    check (
      cancellation_idempotency_key is null
      or (
        booking_flow = 'unpaid_request'
        and length(btrim(cancellation_idempotency_key)) between 1 and 128
      )
    );

-- requested and confirmed both occupy the half-open appointment interval.
-- declined and cancelled rows no longer participate in the exclusion index.
alter table public.practice_bookings
  drop constraint practice_bookings_no_double_booking_halfopen;

alter table public.practice_bookings
  add constraint practice_bookings_no_double_booking_halfopen
  exclude using gist (
    expert_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('held', 'requested', 'confirmed'));

create unique index practice_bookings_decision_idem_idx
  on public.practice_bookings (decision_by_expert_id, decision_idempotency_key)
  where decision_idempotency_key is not null;

create unique index practice_bookings_cancellation_idem_idx
  on public.practice_bookings (owner_type, owner_id, cancellation_idempotency_key)
  where cancellation_idempotency_key is not null;

-- Cabinet-only notifications. There is deliberately no free-form payload:
-- only a booking reference and a closed event vocabulary can be persisted.
create table public.practice_booking_notifications (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.practice_bookings(id) on delete cascade,
  recipient_type text not null,
  recipient_owner_type text null,
  recipient_owner_id uuid null,
  recipient_expert_id uuid null references public.experts(id) on delete cascade,
  event text not null,
  dedupe_key text not null,
  read_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint practice_booking_notifications_recipient_check check (
    (
      recipient_type = 'patient'
      and recipient_owner_type in ('anonymous_case', 'anonymous_profile')
      and recipient_owner_id is not null
      and recipient_expert_id is null
    )
    or (
      recipient_type = 'specialist'
      and recipient_owner_type is null
      and recipient_owner_id is null
      and recipient_expert_id is not null
    )
  ),
  constraint practice_booking_notifications_event_check check (
    (event in ('booking_confirmed', 'booking_declined') and recipient_type = 'patient')
    or (event in ('booking_requested', 'booking_cancelled') and recipient_type = 'specialist')
  ),
  constraint practice_booking_notifications_dedupe_check
    check (length(btrim(dedupe_key)) between 1 and 180),
  constraint practice_booking_notifications_dedupe_key unique (dedupe_key)
);

create index practice_booking_notifications_patient_idx
  on public.practice_booking_notifications (
    recipient_owner_type, recipient_owner_id, created_at desc
  ) where recipient_type = 'patient';

create index practice_booking_notifications_specialist_idx
  on public.practice_booking_notifications (
    recipient_expert_id, created_at desc
  ) where recipient_type = 'specialist';

alter table public.practice_booking_notifications enable row level security;
revoke all on table public.practice_booking_notifications
  from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.practice_booking_notifications
  to service_role;

-- Future credit-backed bookings receive an authoritative flow marker when the
-- financial record is created. Existing historical rows remain null.
create function public.mark_practice_booking_credit_flow()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.practice_bookings
     set booking_flow = 'test_credits',
         updated_at = now()
   where id = new.booking_id
     and booking_flow is null;
  return new;
end;
$$;

create trigger practice_booking_credit_flow_marker
after insert on public.practice_booking_credits
for each row execute function public.mark_practice_booking_credit_flow();

revoke all on function public.mark_practice_booking_credit_flow()
  from public, anon, authenticated, service_role;

-- Patient request. The API resolves the canonical owner and validates the
-- attached service before invoking this service-role-only transaction.
create function public.request_practice_booking_without_payment(
  p_expert_id uuid,
  p_organization_id uuid,
  p_place_id uuid,
  p_service_id uuid,
  p_owner_type text,
  p_owner_id uuid,
  p_session_id text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_idempotency_key text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
  v_booking public.practice_bookings%rowtype;
  v_booking_id uuid;
begin
  if p_idempotency_key is null
     or length(btrim(p_idempotency_key)) not between 1 and 128 then
    raise exception using errcode = '22023', message = 'Invalid idempotency key';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('practice-unpaid:' || p_idempotency_key, 0)
  );

  select * into v_booking
    from public.practice_bookings
   where idempotency_key = p_idempotency_key;

  if found then
    -- Authorization and the complete semantic payload are checked before an
    -- idempotent response is returned.
    if v_booking.expert_id is distinct from p_expert_id
       or v_booking.organization_id is distinct from p_organization_id
       or v_booking.place_id is distinct from p_place_id
       or v_booking.service_id is distinct from p_service_id
       or v_booking.owner_type is distinct from p_owner_type
       or v_booking.owner_id is distinct from p_owner_id
       or v_booking.session_id is distinct from p_session_id
       or v_booking.starts_at is distinct from p_starts_at
       or (p_ends_at is not null and v_booking.ends_at is distinct from p_ends_at)
       or v_booking.booking_flow is distinct from 'unpaid_request' then
      raise exception using errcode = '23505', message = 'Idempotency conflict';
    end if;
    return jsonb_build_object(
      'id', v_booking.id,
      'status', v_booking.status,
      'idempotent_replay', true,
      'payment_required', false
    );
  end if;

  v_result := public.reserve_practice_booking(
    p_expert_id,
    p_organization_id,
    p_place_id,
    p_service_id,
    p_owner_type,
    p_owner_id,
    p_session_id,
    p_starts_at,
    p_ends_at,
    p_idempotency_key,
    10
  );
  v_booking_id := (v_result ->> 'id')::uuid;

  select * into v_booking
    from public.practice_bookings
   where id = v_booking_id
   for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Booking not found after reservation';
  end if;
  if v_booking.status <> 'held' then
    raise exception using errcode = 'P0003', message = 'Booking is not requestable';
  end if;

  update public.practice_bookings
     set status = 'requested',
         booking_flow = 'unpaid_request',
         expires_at = null,
         updated_at = now()
   where id = v_booking.id
   returning * into v_booking;

  insert into public.practice_events (booking_id, event, actor, payload)
  values (
    v_booking.id,
    'unpaid_booking_requested',
    p_owner_id::text,
    jsonb_build_object('payment_performed', false)
  );

  insert into public.practice_booking_notifications (
    booking_id, recipient_type, recipient_expert_id, event, dedupe_key
  ) values (
    v_booking.id,
    'specialist',
    v_booking.expert_id,
    'booking_requested',
    'a4.1:booking_requested:' || v_booking.id::text
  );

  return jsonb_build_object(
    'id', v_booking.id,
    'status', v_booking.status,
    'idempotent_replay', false,
    'payment_required', false
  );
end;
$$;

-- Specialist decision. Confirm and decline share one row lock, therefore a
-- concurrent decision or patient cancellation can have exactly one winner.
create function public.respond_practice_booking_request(
  p_booking_id uuid,
  p_expert_id uuid,
  p_organization_id uuid,
  p_decision text,
  p_idempotency_key text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking public.practice_bookings%rowtype;
  v_event text;
begin
  if p_decision is null or p_decision not in ('confirmed', 'declined') then
    raise exception using errcode = '22023', message = 'Invalid booking decision';
  end if;
  if p_idempotency_key is null
     or length(btrim(p_idempotency_key)) not between 1 and 128 then
    raise exception using errcode = '22023', message = 'Invalid idempotency key';
  end if;

  select * into v_booking
    from public.practice_bookings
   where id = p_booking_id
   for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Booking not found';
  end if;

  -- Scope checks precede replay handling so a copied idempotency key never
  -- becomes an authorization oracle.
  if v_booking.expert_id is distinct from p_expert_id
     or v_booking.organization_id is distinct from p_organization_id then
    raise exception using errcode = '42501', message = 'Booking scope mismatch';
  end if;
  if v_booking.booking_flow is distinct from 'unpaid_request' then
    raise exception using errcode = 'P0003', message = 'Booking is not an unpaid request';
  end if;

  if v_booking.status = p_decision
     and v_booking.decision_by_expert_id = p_expert_id
     and v_booking.decision_idempotency_key = p_idempotency_key then
    return jsonb_build_object(
      'booking_id', v_booking.id,
      'status', v_booking.status,
      'idempotent_replay', true,
      'payment_performed', false
    );
  end if;
  if v_booking.status <> 'requested' then
    raise exception using errcode = 'P0003', message = 'Booking request already resolved';
  end if;

  update public.practice_bookings
     set status = p_decision,
         decision_at = clock_timestamp(),
         decision_by_expert_id = p_expert_id,
         decision_idempotency_key = p_idempotency_key,
         updated_at = now()
   where id = v_booking.id
   returning * into v_booking;

  v_event := case p_decision
    when 'confirmed' then 'booking_confirmed'
    else 'booking_declined'
  end;

  insert into public.practice_events (booking_id, event, actor, payload)
  values (
    v_booking.id,
    'unpaid_' || p_decision,
    p_expert_id::text,
    jsonb_build_object('payment_performed', false)
  );

  insert into public.practice_booking_notifications (
    booking_id,
    recipient_type,
    recipient_owner_type,
    recipient_owner_id,
    event,
    dedupe_key
  ) values (
    v_booking.id,
    'patient',
    v_booking.owner_type,
    v_booking.owner_id,
    v_event,
    'a4.1:' || v_event || ':' || v_booking.id::text
  );

  return jsonb_build_object(
    'booking_id', v_booking.id,
    'status', v_booking.status,
    'idempotent_replay', false,
    'payment_performed', false
  );
end;
$$;

-- Patient cancellation is intentionally limited to an unresolved request.
-- Cancellation of a confirmed appointment remains a product decision.
create function public.cancel_practice_booking_request(
  p_booking_id uuid,
  p_owner_type text,
  p_owner_id uuid,
  p_idempotency_key text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_booking public.practice_bookings%rowtype;
begin
  if p_owner_type is null
     or p_owner_type not in ('anonymous_case', 'anonymous_profile')
     or p_owner_id is null then
    raise exception using errcode = '22023', message = 'Invalid booking owner';
  end if;
  if p_idempotency_key is null
     or length(btrim(p_idempotency_key)) not between 1 and 128 then
    raise exception using errcode = '22023', message = 'Invalid idempotency key';
  end if;

  select * into v_booking
    from public.practice_bookings
   where id = p_booking_id
   for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Booking not found';
  end if;

  -- Verify the canonical booking owner before acknowledging a replay.
  if v_booking.owner_type is distinct from p_owner_type
     or v_booking.owner_id is distinct from p_owner_id then
    raise exception using errcode = '42501', message = 'Booking owner mismatch';
  end if;
  if v_booking.booking_flow is distinct from 'unpaid_request' then
    raise exception using errcode = 'P0003', message = 'Booking is not an unpaid request';
  end if;

  if v_booking.status = 'cancelled'
     and v_booking.cancellation_idempotency_key = p_idempotency_key then
    return jsonb_build_object(
      'booking_id', v_booking.id,
      'status', v_booking.status,
      'idempotent_replay', true,
      'payment_performed', false
    );
  end if;
  if v_booking.status <> 'requested' then
    raise exception using errcode = 'P0003', message = 'Only a pending unpaid request can be cancelled';
  end if;

  update public.practice_bookings
     set status = 'cancelled',
         cancelled_at = clock_timestamp(),
         cancellation_idempotency_key = p_idempotency_key,
         updated_at = now()
   where id = v_booking.id
   returning * into v_booking;

  insert into public.practice_events (booking_id, event, actor, payload)
  values (
    v_booking.id,
    'unpaid_booking_cancelled',
    p_owner_id::text,
    jsonb_build_object('payment_performed', false)
  );

  insert into public.practice_booking_notifications (
    booking_id, recipient_type, recipient_expert_id, event, dedupe_key
  ) values (
    v_booking.id,
    'specialist',
    v_booking.expert_id,
    'booking_cancelled',
    'a4.1:booking_cancelled:' || v_booking.id::text
  );

  return jsonb_build_object(
    'booking_id', v_booking.id,
    'status', v_booking.status,
    'idempotent_replay', false,
    'payment_performed', false
  );
end;
$$;

revoke all on function public.request_practice_booking_without_payment(
  uuid, uuid, uuid, uuid, text, uuid, text, timestamptz, timestamptz, text
) from public, anon, authenticated, service_role;
revoke all on function public.respond_practice_booking_request(
  uuid, uuid, uuid, text, text
) from public, anon, authenticated, service_role;
revoke all on function public.cancel_practice_booking_request(
  uuid, text, uuid, text
) from public, anon, authenticated, service_role;

grant execute on function public.request_practice_booking_without_payment(
  uuid, uuid, uuid, uuid, text, uuid, text, timestamptz, timestamptz, text
) to service_role;
grant execute on function public.respond_practice_booking_request(
  uuid, uuid, uuid, text, text
) to service_role;
grant execute on function public.cancel_practice_booking_request(
  uuid, text, uuid, text
) to service_role;

comment on column public.practice_bookings.booking_flow is
  'Authoritative flow for new bookings. Historical null values are deliberately not inferred.';
comment on table public.practice_booking_notifications is
  'Dedupe-protected in-cabinet booking status notifications without clinical payloads.';
comment on function public.request_practice_booking_without_payment(
  uuid, uuid, uuid, uuid, text, uuid, text, timestamptz, timestamptz, text
) is 'Creates an unpaid requested booking and specialist notification atomically; no financial tables are mutated.';
comment on function public.respond_practice_booking_request(
  uuid, uuid, uuid, text, text
) is 'Atomically confirms or declines an unpaid request and notifies its canonical patient owner.';
comment on function public.cancel_practice_booking_request(
  uuid, text, uuid, text
) is 'Atomically cancels an unresolved unpaid request and notifies its specialist; no refund path exists.';
