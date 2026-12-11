import React, { useEffect, useRef, useState } from "react";
import { readFiniteWalletAmount } from "../../lib/walletBalance.js";
import "./PracticePatientBooking.css";

const formats = { offline: "Очно", online: "Онлайн", phone: "По телефону", video: "Видеосвязь" };
const statuses = {
  held: "Ожидает подтверждения", requested: "Ожидает подтверждения", confirmed: "Подтверждена", declined: "Отклонена специалистом",
  completed: "Приём состоялся", cancelled: "Отменена", expired: "Время брони истекло",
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

function AppointmentList({ title, bookings }) {
  if (!bookings.length) return null;
  return (
    <>
      <h4>{title}</h4>
      <ul className="practice-patient-list">
        {bookings.map((booking) => {
          const service = booking.practice_services;
          const status = booking.status === "held" && Date.parse(booking.expires_at) <= Date.now()
            ? "expired" : booking.status;
          return (
            <li key={booking.id} className="practice-patient-card">
              <strong>{booking.experts?.name || "Специалист"} · {service?.name || "Приём"}</strong>
              <span>{[booking.organizations?.name, booking.practice_places?.name, formats[service?.format]].filter(Boolean).join(" · ")}</span>
              <time dateTime={booking.starts_at}>{dateFormat.format(new Date(booking.starts_at))} UTC</time>
              <span>{statuses[status] || "Статус не распознан"}</span>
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
  return (
    <section className="practice-patient" data-testid="a2-patient-panel" data-tour-target="patient-specialist" {...tourState}>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!cabinet ? (
        <button type="button" onClick={() => { setError(""); refresh(); }}>Обновить кабинет</button>
      ) : (
        <>
          <p role="status">Каталог и расписание доступны только для просмотра. Создание, подтверждение, отмена и оплата записей будут включены отдельным релизом.</p>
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
                      <ul className="practice-patient-list" aria-label="Услуги специалиста">
                        {specialist.services.map((service) => <li key={service.service_id} className="practice-patient-card">
                          <strong>{service.name}</strong>
                          <span>{[service.place_name || formats[service.format], `${Number(service.price_kop || 0) / 100} ₽`, `${service.duration_min} мин`].filter(Boolean).join(" · ")}</span>
                          <span>Онлайн-запись будет доступна после отдельного релиза бронирования.</span>
                        </li>)}
                      </ul>
                    ) : <p>У этого специалиста пока нет активных серверных услуг.</p>)}
                  </li>
                );
              })}
            </ul>

            <h3>Мои записи</h3>
            {!bookings.length && <p>Здесь появятся ваши записи на приём.</p>}
            <AppointmentList title="Ближайшие" bookings={[...upcoming].reverse()} />
            <AppointmentList title="История" bookings={history} />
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
