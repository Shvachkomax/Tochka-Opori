import React, { useEffect, useRef, useState } from "react";
import { readFiniteWalletAmount } from "../../lib/walletBalance.js";
import "./PracticePatientBooking.css";

const formats = { offline: "Очно", online: "Онлайн", phone: "По телефону", video: "Видеосвязь" };
const statuses = {
  held: "Ожидает подтверждения", requested: "Ожидает подтверждения", confirmed: "Подтверждена", declined: "Отклонена специалистом",
  completed: "Приём состоялся", cancelled: "Отменена", expired: "Время брони истекло",
};
const patientNotificationLabels = {
  booking_confirmed: "Специалист подтвердил вашу заявку.",
  booking_declined: "Специалист отклонил заявку. Это время снова доступно для записи.",
};
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
});
const isActive = (status) => status === "held" || status === "requested" || status === "confirmed";

async function post(path, data, signal) {
  const response = await fetch(path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data), signal,
  });
  const result = await response.json().catch(() => ({}));
  // The booking route's 503 also covers deliberately disabled environments.
  if (!response.ok || !result.ok) {
    const error = new Error(result.error || "Не удалось выполнить запрос. Попробуйте ещё раз.");
    error.status = response.status;
    error.details = result;
    throw error;
  }
  return result;
}

function NewBookingForm({ services, request, onSaved }) {
  const [serviceId, setServiceId] = useState(services[0].service_id);
  const [day, setDay] = useState("");
  const [slots, setSlots] = useState([]);
  const [startTime, setStartTime] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const reservation = useRef(null);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!day) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    request("getPracticeSlots", { service_id: serviceId, day }, controller.signal)
      .then(({ free }) => {
        if (!controller.signal.aborted) {
          setSlots((free || []).filter((slot) => Date.parse(slot.starts_at) > Date.now()));
        }
      })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, serviceId, day]);

  function resetSlot() {
    setStartTime("");
    setSlots([]);
    setError("");
    reservation.current = null;
  }

  async function reserve(event) {
    event.preventDefault();
    if (!accepted || busy || !startTime) return;
    setBusy(true);
    setError("");
    const key = reservation.current ||= crypto.randomUUID();
    try {
      await request("reservePracticeBooking", {
        service_id: serviceId,
        day,
        start_time: startTime,
        idempotency_key: key,
      });
      resetSlot();
      setDay("");
      setAccepted(false);
      await onSaved();
    } catch (err) {
      if (err.status === 409) reservation.current = null;
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="practice-patient-fields" onSubmit={reserve} data-testid="a2-patient-booking" data-tour-target="patient-booking-form">
      <label>Услуга и место приёма
        <select data-testid="a2-patient-service" value={serviceId} disabled={busy}
          onChange={(event) => { resetSlot(); setServiceId(event.target.value); }}>
          {services.map((service) => (
            <option key={service.service_id} value={service.service_id}>
              {[service.name, service.place_name || formats[service.format], `${Number(service.price_kop || 0) / 100} ₽`, `${service.duration_min} мин`].filter(Boolean).join(" · ")}
            </option>
          ))}
        </select>
      </label>
      <label>Дата приёма
        <input data-testid="a2-patient-day" type="date" min={today} value={day} disabled={busy}
          onChange={(event) => { resetSlot(); setDay(event.target.value); }} required />
      </label>
      {day && (
        <label>Свободное время (UTC)
          <select data-testid="a2-patient-slot" value={startTime} required disabled={busy || loading || !slots.length}
            onChange={(event) => { reservation.current = null; setStartTime(event.target.value); }}>
            <option value="">{loading ? "Загружаем время…" : slots.length ? "Выберите время" : "Свободного времени нет"}</option>
            {slots.map((slot) => <option key={slot.starts_at} value={slot.start_time}>{slot.start_time}</option>)}
          </select>
        </label>
      )}
      <p>Будет создана заявка без оплаты. Специалист отдельно подтвердит или отклонит её.</p>
      <label className="practice-patient-consent">
        <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} required />
        Согласен отправить заявку без списания средств и без подтверждения платежа.
      </label>
      <button type="submit" data-testid="a2-patient-reserve" disabled={busy || loading || !startTime || !accepted}>
        {busy ? "Сохраняем…" : "Отправить заявку без оплаты"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function AppointmentList({ title, bookings, busy, onCancel }) {
  if (!bookings.length) return null;
  return (
    <>
      <h4>{title}</h4>
      <ul className="practice-patient-list">
        {bookings.map((booking) => {
          const service = booking.practice_services;
          const status = booking.status === "held" && Date.parse(booking.expires_at) <= Date.now()
            ? "expired" : booking.status;
          const canCancel = booking.booking_flow === "unpaid_request" && status === "requested";
          return (
            <li key={booking.id} className="practice-patient-card">
              <strong>{booking.experts?.name || "Специалист"} · {service?.name || "Приём"}</strong>
              <span>{[booking.organizations?.name, booking.practice_places?.name, formats[service?.format]].filter(Boolean).join(" · ")}</span>
              <time dateTime={booking.starts_at}>{dateFormat.format(new Date(booking.starts_at))} UTC</time>
              <span>{statuses[status] || "Статус не распознан"}</span>
              {canCancel && Date.parse(booking.starts_at) > Date.now() && (
                <div className="practice-patient-actions">
                  <button type="button" className="practice-patient-secondary" data-testid="a2-patient-cancel" disabled={busy}
                    onClick={() => onCancel(booking)}>Отменить заявку</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function PracticePatientBooking({ sessionId, accessToken, module, cabinetVersion, onBalanceChange }) {
  const [cabinet, setCabinet] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [selected, setSelected] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancellation, setCancellation] = useState(null);
  const balanceCallback = useRef(onBalanceChange);
  balanceCallback.current = onBalanceChange;
  const peerModule = module === "support" ? "body" : "support";
  const peerLabel = module === "support" ? "Health" : "Support";

  const request = React.useCallback((action, body = {}, signal) => post("/api/practice-booking", {
    action, ...body, session_id: sessionId, access_token: accessToken,
  }, signal), [sessionId, accessToken]);

  const refresh = React.useCallback(async (signal) => {
    try {
      const result = await request("getPracticePatientCabinet", {}, signal);
      if (!signal?.aborted) {
        setUnavailable(false);
        setCabinet(result);
        const availableCredits = readFiniteWalletAmount(result.available_credits);
        if (availableCredits !== null) balanceCallback.current?.(availableCredits);
      }
    } catch (err) {
      if (signal?.aborted) return;
      if (err.status === 503) setUnavailable(true);
      else {
        if (err.status === 401) setCabinet(null);
        setError(err.message);
      }
    }
  }, [request]);

  useEffect(() => {
    const controller = new AbortController();
    const reloadOnFocus = () => refresh(controller.signal);
    reloadOnFocus();
    window.addEventListener("focus", reloadOnFocus);
    return () => {
      controller.abort();
      window.removeEventListener("focus", reloadOnFocus);
    };
  }, [refresh, cabinetVersion]);

  async function perform(work, successMessage) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      setNotice(successMessage);
    } catch (err) {
      setError(err.message);
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  function link(event) {
    event.preventDefault();
    const input = code.trim();
    setCode("");
    perform(() => post("/api/session", {
      action: "linkPracticePatientProfiles", module: peerModule, continuation_code: input,
      session_id: sessionId, access_token: accessToken,
    }), "Профили связаны. Общая история записей доступна в обоих разделах; специалисты и услуги показываются по назначению Support или Health.");
  }

  const bookings = cabinet?.bookings || [];
  const specialists = cabinet?.specialists || [];
  const serviceCount = specialists.reduce((total, specialist) => total + (specialist.services?.length || 0), 0);
  const tourState = {
    "data-tour-unavailable": unavailable ? "true" : "false",
    "data-tour-specialist-count": cabinet ? specialists.length : undefined,
    "data-tour-service-count": cabinet ? serviceCount : undefined,
  };

  if (!cabinet) {
    return (
      <section className="practice-patient" data-testid="a2-patient-panel" data-tour-target="patient-specialist" {...tourState}>
        <h3>Мои специалисты и запись</h3>
        <div data-tour-target="patient-booking" {...tourState}>
          {unavailable ? (
            <p role="status">Серверный раздел записи временно недоступен. Это не означает, что прикреплённый специалист отсутствует.</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : (
            <p role="status" aria-live="polite">Загружаем прикреплённых специалистов и доступные услуги…</p>
          )}
          {(unavailable || error) && (
            <button type="button" className="practice-patient-secondary" onClick={() => {
              setUnavailable(false);
              setError("");
              refresh();
            }}>Повторить загрузку</button>
          )}
        </div>
      </section>
    );
  }
  const upcoming = bookings.filter((booking) => isActive(booking.status)
    && Date.parse(booking.starts_at) > Date.now()
    && (booking.status !== "held" || Date.parse(booking.expires_at) > Date.now()));
  const history = bookings.filter((booking) => !upcoming.includes(booking));
  async function requestCancellation(booking) {
    setBusy(true);
    setError("");
    try {
      const quote = await request("quotePracticeCancellation", { booking_id: booking.id });
      setCancellation({ ...quote, idempotency_key: crypto.randomUUID() });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function cancelBooking() {
    setBusy(true);
    setError("");
    try {
      const result = await request("cancelPracticeBookingPublic", {
        booking_id: cancellation.booking_id,
        idempotency_key: cancellation.idempotency_key,
      });
      setCancellation(null);
      setNotice(result.status === "cancelled"
        ? "Неоплаченная заявка отменена. Платёж и возврат не выполнялись."
        : "Статус заявки обновлён.");
    } catch (err) {
      setError(err.message);
    } finally { await refresh(); setBusy(false); }
  }
  return (
    <section className="practice-patient" data-testid="a2-patient-panel" data-tour-target="patient-specialist" {...tourState}>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {cancellation && (
        <section className="practice-patient-card" role="dialog" aria-label="Подтверждение отмены">
          <strong>Отменить заявку?</strong>
          <p>Списаний и возвратов не будет. После отмены слот снова станет доступен.</p>
          {cancellation.can_cancel ? (
            <button type="button" disabled={busy} onClick={cancelBooking}>Подтвердить отмену</button>
          ) : <p>Эту заявку уже нельзя отменить.</p>}
          <button type="button" className="practice-patient-secondary" disabled={busy} onClick={() => setCancellation(null)}>Сохранить заявку</button>
        </section>
      )}
      {!cabinet ? (
        <button type="button" onClick={() => { setError(""); refresh(); }}>Обновить кабинет</button>
      ) : (
        <>
          <p role="status">Оплата не подключена: цены и свободное время доступны, а запись сохраняется только как неоплаченная заявка.</p>
          {(cabinet.notifications || []).length > 0 && (
            <section aria-label="Уведомления о записях">
              <h3>Уведомления</h3>
              <ul className="practice-patient-list">
                {(cabinet.notifications || []).map((notification) => {
                  const booking = notification.practice_bookings || {};
                  return (
                    <li key={notification.id} className="practice-patient-card">
                      <strong>{patientNotificationLabels[notification.event] || "Статус заявки изменён."}</strong>
                      <span>{[booking.experts?.name, booking.practice_services?.name].filter(Boolean).join(" · ")}</span>
                      {booking.starts_at && <time dateTime={booking.starts_at}>{dateFormat.format(new Date(booking.starts_at))} UTC</time>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <div data-tour-target="patient-booking" {...tourState}>
            <h3>Мои специалисты</h3>
            {specialists.length === 0 && (
              <p>У вас пока нет прикреплённых специалистов для серверной записи. В Support можно пригласить своего специалиста или запросить подбор. Если связь уже есть в другом профиле, свяжите профили ниже.</p>
            )}
            {specialists.length > 0 && serviceCount === 0 && (
              <p role="status">Специалист прикреплён, но активных серверных услуг для записи пока нет. Связь со специалистом сохранена.</p>
            )}
            <ul className="practice-patient-list">
              {specialists.map((specialist) => {
                const key = `${specialist.expert_id}:${specialist.organization_id || ""}`;
                return (
                  <li key={key} className="practice-patient-card">
                    <strong>{specialist.name}</strong>
                    {((specialist.specialty && specialist.specialty !== "Учебная проверка") || specialist.organization_name) && (
                      <span>{[specialist.specialty !== "Учебная проверка" ? specialist.specialty : null, specialist.organization_name].filter(Boolean).join(" · ")}</span>
                    )}
                    <button type="button" className="practice-patient-secondary" aria-expanded={selected === key}
                      onClick={() => setSelected(selected === key ? "" : key)}>
                      {selected === key ? "Скрыть услуги" : "Услуги и запись"}
                    </button>
                    <button type="button" className="practice-patient-secondary" disabled={busy}
                      onClick={() => {
                        if (!window.confirm(`Открепить специалиста «${specialist.name}»? Доступ к данным будет отозван в обоих кабинетах.`)) return;
                        setSelected("");
                        perform(() => request("revokePracticeSpecialist", {
                          expert_id: specialist.expert_id,
                          organization_id: specialist.organization_id || null,
                        }), "Связь со специалистом отозвана в обоих кабинетах.");
                      }}>
                      Открепить специалиста
                    </button>
                    {selected === key && (specialist.services.length ? (
                      <NewBookingForm
                        key={specialist.services.map(({ service_id }) => service_id).join(",")}
                        services={specialist.services} request={request}
                        onSaved={() => { setNotice("Заявка отправлена специалисту. Оплата и списание не выполнялись."); return refresh(); }}
                      />
                    ) : <p>У этого специалиста пока нет активных серверных услуг для записи.</p>)}
                  </li>
                );
              })}
            </ul>

            <h3>Мои записи</h3>
            {!bookings.length && <p>Здесь появятся ваши записи на приём.</p>}
            <AppointmentList title="Ближайшие" bookings={[...upcoming].reverse()} busy={busy} onCancel={requestCancellation} />
            <AppointmentList title="История" bookings={history} busy={busy} onCancel={requestCancellation} />
          </div>

          {cabinet.linking_available && (
            <details>
              <summary>{cabinet.linked ? "Связанные профили Health и Support" : `Связать с профилем ${peerLabel}`}</summary>
              {cabinet.linked ? (
                <button type="button" className="practice-patient-secondary" disabled={busy} onClick={() =>
                  perform(() => request("unlinkPracticePatientProfiles"), "Связь профилей удалена.")}>
                  Отвязать профиль
                </button>
              ) : (
                <form className="practice-patient-fields" onSubmit={link}>
                  <p>После привязки общая история записей будет видна в обоих профилях. Специалисты и опубликованные услуги останутся разделены по Support и Health.</p>
                  <label>Код продолжения {peerLabel}
                    <input type="password" value={code} onChange={(event) => setCode(event.target.value)}
                      autoComplete="off" spellCheck={false} maxLength={64} required />
                  </label>
                  <button type="submit" disabled={busy || !code.trim()}>Связать профили</button>
                </form>
              )}
            </details>
          )}
        </>
      )}
    </section>
  );
}
