import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const port = 5193;
const baseUrl = `http://127.0.0.1:${port}`;
const organizationId = "00000000-0000-4000-8000-000000000038";
const defaultAvailability = () => Array.from({ length: 7 }, (_, index) => ({
  id: `a38-availability-${index + 1}`, weekday: index + 1, exception_date: null,
  start_time: "09:00", end_time: "18:00", is_active: true,
}));
const state = { places: [], services: [], availability: defaultAvailability(), bookings: [] };
let serverServiceWrites = 0;
let failNextServiceLoad = false;
let failNextServiceSave = false;
let browser;
const server = spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
  stdio: "ignore",
  env: {
    ...process.env,
    BROWSER: "none",
    VERCEL_ENV: "preview",
    DEPLOYMENT_PURPOSE: "test",
    VITE_ENABLE_MY_PRACTICE_PILOT: "true",
    VITE_ENABLE_MY_PRACTICE_SERVER_UI: "true",
  },
});

const ok = (route, json = {}) => route.fulfill({ json: { ok: true, ...json } });

async function installMocks(context) {
  await context.addInitScript((org) => sessionStorage.setItem("specialist_org_id", org), organizationId);
  await context.route("**/api/specialist", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action === "me") return route.fulfill({ status: 401, json: { ok: false, error: "Требуется авторизация" } });
    if (body.action === "login") return ok(route, {
      expert: { id: "synthetic-a38-doctor", name: "A38 Synthetic Specialist", specialty: "Synthetic", allowed_modules: ["support", "body"] },
      memberships: [{
        membership_id: "a38-membership",
        organization_id: organizationId,
        organization_name: "A38-Synthetic-Organization-With-A-Very-Long-Compatibility-Acceptance-Name-0123456789",
        status: "active",
      }],
    });
    if (body.action === "listClients") return ok(route, { clients: [] });
    if (body.action === "listInvitations") return ok(route, { invitations: [] });
    if (body.action === "listServiceRequests") return ok(route, { requests: [] });
    if (body.action === "getPartnerProgram") return ok(route, { account: null, entries: [] });
    return ok(route);
  });
  await context.route("**/api/practice-booking", async (route) => {
    const body = route.request().postDataJSON();
    assert.equal(body.organization_id ?? null, organizationId, `${body.action} keeps organization context`);
    if (body.action === "listPracticePlaces") return ok(route, { places: state.places });
    if (body.action === "listPracticeServices" && failNextServiceLoad) {
      failNextServiceLoad = false;
      return route.fulfill({ status: 503, json: { ok: false, error: "Синтетическая частичная ошибка услуг." } });
    }
    if (body.action === "listPracticeServices") return ok(route, { services: state.services });
    if (body.action === "listPracticeAvailability") return ok(route, { availability: state.availability });
    if (body.action === "listPracticeBookings") return ok(route, { bookings: state.bookings });
    if (body.action === "getPracticeFinance") return ok(route, { financial_mode: "test_credits", payments_available: true, specialist_credits: 0, service_fee_credits: 0, cancellation_fee_credits: 0 });
    if (body.action === "savePracticePlace") {
      const row = {
        id: body.id || (state.places.length ? `a38-place-${state.places.length + 1}` : "a38-place"),
        name: body.name,
        address: body.address || null,
      };
      state.places = body.id
        ? state.places.map((entry) => entry.id === body.id ? row : entry)
        : [...state.places, row];
      return ok(route, { place: row });
    }
    if (body.action === "savePracticeService" && failNextServiceSave) {
      failNextServiceSave = false;
      return route.fulfill({ status: 503, json: { ok: false, error: "Синтетическая ошибка сохранения услуги." } });
    }
    if (body.action === "savePracticeService") {
      serverServiceWrites++;
      const row = {
        id: body.id || "a38-service", expert_id: "synthetic-a38-doctor", organization_id: organizationId,
        place_id: body.place_id, name: body.name, format: body.format, price_kop: body.price_kop,
        price_credits: body.price_kop / 10, duration_min: body.duration_min, modules: body.modules, is_active: body.is_active,
      };
      state.services = [row]; return ok(route, { service: row });
    }
    if (body.action === "savePracticeAvailability") {
      const row = { id: body.id || `a38-availability-${state.availability.length + 1}`, weekday: body.weekday,
        exception_date: body.exception_date || null, start_time: body.start_time, end_time: body.end_time,
        note: body.note || null, is_active: true };
      state.availability = body.id
        ? state.availability.map((entry) => entry.id === body.id ? row : entry)
        : [...state.availability, row];
      return ok(route, { entry: row });
    }
    if (body.action === "setPracticeAvailabilityStatus") {
      state.availability = state.availability.map((entry) => entry.id === body.id ? { ...entry, is_active: body.is_active } : entry);
      return ok(route);
    }
    if (body.action === "resetPracticeAvailabilityDefaults") {
      assert.equal(body.confirmed, true);
      state.availability = defaultAvailability();
      return ok(route, { restored: 7 });
    }
    if (body.action === "deletePracticeAvailability") {
      state.availability = state.availability.filter((entry) => entry.id !== body.id);
      return ok(route);
    }
    if (body.action === "deletePracticePlace") {
      state.places = state.places.filter((entry) => entry.id !== body.id);
      return ok(route);
    }
    if (body.action === "deactivatePracticeService") {
      state.services = state.services.map((entry) => entry.id === body.id ? { ...entry, is_active: false } : entry);
      return ok(route);
    }
    if (body.action === "completePracticeBooking") return ok(route);
    return route.fulfill({ status: 400, json: { ok: false, error: `Unexpected ${body.action}` } });
  });
  await context.route("**/api/clinical-knowledge", async (route) => {
    const body = route.request().postDataJSON();
    assert.equal(body.action, "searchGuidelines");
    return ok(route, {
      provider: "minzdrav_guidelines", real_charge_performed: false,
      charge: { price_rub: 0, billing_enabled: false },
      results: [{ id: "official-guideline", title: "Официальная клиническая рекомендация", content: "Материал требует профессиональной оценки.", source_name: "Минздрав России", source_url: "https://cr.minzdrav.gov.ru/" }],
    });
  });
}

async function login(page, module = null) {
  await page.goto(`${baseUrl}/specialist${module ? `?module=${module}` : ""}`, { waitUntil: "networkidle" });
  await page.getByPlaceholder("Код специалиста").fill("A38-SYNTHETIC");
  await page.getByRole("button", { name: "Войти" }).click();
  await page.getByTestId("a2-booking-panel").waitFor();
}

async function overlappingControls(page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('[data-testid="mp-tour-dialog"]');
    if (!dialog) return ["missing-dialog"];
    const box = dialog.getBoundingClientRect();
    return [...document.querySelectorAll("input,select,textarea,button")].filter((element) => {
      if (dialog.contains(element)) return false;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      return box.left < rect.right && box.right > rect.left && box.top < rect.bottom && box.bottom > rect.top;
    }).map((element) => {
      const rect = element.getBoundingClientRect();
      return `${element.tagName}:${element.getAttribute("data-testid") || element.textContent?.trim().slice(0, 50) || element.getAttribute("aria-label") || "control"}@${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(rect.right)},${Math.round(rect.bottom)} dialog=${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.right)},${Math.round(box.bottom)}`;
    });
  });
}

async function useNarrowVisualViewport(page) {
  await page.evaluate(() => {
    const listeners = new Map();
    const visualViewport = {
      width: 360,
      height: 844,
      offsetLeft: 15,
      offsetTop: 0,
      pageLeft: 15,
      pageTop: 0,
      scale: 1,
      addEventListener(type, listener) {
        const entries = listeners.get(type) || new Set();
        entries.add(listener);
        listeners.set(type, entries);
      },
      removeEventListener(type, listener) {
        listeners.get(type)?.delete(listener);
      },
    };
    Object.defineProperty(window, "visualViewport", { configurable: true, value: visualViewport });
    window.dispatchEvent(new Event("resize"));
  });
}

async function assertMobileTourAlignment(page, label) {
  await page.waitForTimeout(120);
  const metrics = await page.evaluate(() => {
    const dialog = document.querySelector('[data-testid="mp-tour-dialog"]');
    const next = document.querySelector('[data-testid="mp-tour-next"]');
    const dialogRect = dialog?.getBoundingClientRect();
    const nextRect = next?.getBoundingClientRect();
    const left = window.visualViewport?.offsetLeft || 0;
    const right = left + (window.visualViewport?.width || window.innerWidth);
    return {
      dialog: dialogRect ? { left: dialogRect.left, right: dialogRect.right } : null,
      next: nextRect ? { left: nextRect.left, right: nextRect.right } : null,
      viewport: { left, right },
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      overflowWrap: dialog ? getComputedStyle(dialog).overflowWrap : "",
    };
  });
  assert(metrics.dialog, label + ": dialog exists");
  assert(metrics.dialog.left >= metrics.viewport.left - 1, label + ": dialog starts inside Visual Viewport");
  assert(metrics.dialog.right <= metrics.viewport.right + 1, label + ": dialog ends inside Visual Viewport");
  assert(Math.abs((metrics.dialog.left - metrics.viewport.left) - (metrics.viewport.right - metrics.dialog.right)) <= 1.5,
    label + ": dialog has symmetric Visual Viewport gutters");
  assert(metrics.next && metrics.next.left >= metrics.viewport.left - 1 && metrics.next.right <= metrics.viewport.right + 1,
    label + ": Next remains fully visible");
  assert.equal(metrics.scrollWidth <= metrics.clientWidth + 1, true, label + ": long organization text creates no horizontal overflow");
  assert.equal(metrics.overflowWrap, "anywhere", label + ": long tour text is allowed to wrap");
}

async function completeReadyTour(page, label) {
  await page.getByTestId("specialist-nav-overview").click();
  await page.getByTestId("mp-start-tour").click();
  for (let step = 1; step <= 3; step++) {
    await page.getByText("Шаг " + step + " из 3").waitFor();
    if (label.includes("mobile")) await assertMobileTourAlignment(page, label + ": step " + step);
    assert.deepEqual(await overlappingControls(page), [], label + ": step " + step + " does not cover visible controls");
    const next = page.getByTestId("mp-tour-next");
    assert.equal(await next.isEnabled(), true, label + ": step " + step + " is ready");
    if (step === 2) {
      assert.equal(await page.getByText("Черновик", { exact: true }).count() > 0, true, label + ": draft remains visible");
      assert.equal(state.services[0]?.is_active, false, label + ": tour never publishes the service");
    }
    await next.click();
  }
  assert.equal(await page.getByTestId("mp-tour-dialog").count(), 0, label + ": all three steps finish");
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error("A3.8 Vite server exited before startup");
    try { if ((await fetch(baseUrl)).ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert(ready, "A3.8 Vite server starts");
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  await installMocks(context);
  const page = await context.newPage();
  await login(page);
  assert.equal(await page.getByTestId("my-practice-pilot").count(), 0, "authenticated cabinet has no browser-only pilot");

  await page.getByTestId("specialist-nav-services").click();
  await page.getByTestId("a2-service-name").fill("A38 Invalid Offline Service");
  await page.getByTestId("a2-service-price").fill("100");
  await page.getByTestId("a2-service-published").check();
  await page.getByTestId("a2-service-save").click();
  await page.getByRole("alert").filter({ hasText: "выберите место работы" }).waitFor();
  assert.equal(serverServiceWrites, 0, "offline service without a workplace is blocked before the API write");

  await page.getByTestId("specialist-nav-places").click();
  await page.getByTestId("a2-place-name").fill("A38 Synthetic Place");
  await page.getByLabel("Адрес (необязательно)").fill("TEST 1");
  await page.getByTestId("a2-place-save").click();
  await page.getByTestId("a2-place-row").waitFor();
  await page.getByTestId("a2-place-row").getByRole("button", { name: "Редактировать" }).click();
  await page.getByTestId("a2-place-name").fill("A38 Synthetic Place Updated");
  await page.getByLabel("Адрес (необязательно)").fill("TEST 2");
  await page.getByTestId("a2-place-save").click();
  await page.getByText(/A38 Synthetic Place Updated.*TEST 2/).waitFor();
  await page.getByRole("button", { name: "Добавить место" }).waitFor();
  await page.getByTestId("a2-place-name").fill("A38 Temporary Place");
  await page.getByTestId("a2-place-save").click();
  await page.getByText("A38 Temporary Place").waitFor();
  assert.equal(await page.getByTestId("a2-place-row").count(), 2, "specialist can create a second workplace");
  await page.getByTestId("a2-place-row").last().getByRole("button", { name: "Удалить" }).click();
  await page.getByText("A38 Temporary Place").waitFor({ state: "hidden" });
  assert.equal(await page.getByTestId("a2-place-row").count(), 1, "specialist can delete a synthetic workplace");
  await page.getByTestId("specialist-nav-overview").click();
  await page.getByTestId("mp-start-tour").click();
  await page.getByText("Шаг 1 из 3").waitFor();
  assert.deepEqual(await overlappingControls(page), [], "Support desktop: step 1 does not cover visible controls");
  assert.equal(await page.getByTestId("mp-tour-next").isEnabled(), true, "saved workplace completes step 1");
  await page.getByTestId("mp-tour-next").click();
  await page.getByText("Шаг 2 из 3").waitFor();
  assert.equal(await page.getByTestId("mp-tour-next").isDisabled(), true, "service step starts blocked without a saved service");
  await page.getByTestId("a2-service-name").fill("A38 Synthetic Service");
  await page.getByTestId("a2-service-price").fill("0");
  await page.getByTestId("a2-service-place").selectOption("a38-place");
  await page.getByTestId("a2-service-module-body").check();
  assert.equal(await page.getByTestId("a2-service-published").isChecked(), false, "new service starts as an explicit draft");
  failNextServiceSave = true;
  await page.getByTestId("a2-service-save").click();
  await page.getByRole("alert").filter({ hasText: "Синтетическая ошибка сохранения услуги" }).waitFor();
  assert.equal(serverServiceWrites, 0, "failed service save never reaches confirmed writes");
  assert.equal(state.services.length, 0, "failed service save creates no service");
  assert.equal(await page.getByTestId("mp-tour-next").isDisabled(), true, "failed save keeps Next disabled");
  failNextServiceLoad = true;
  await page.getByTestId("a2-service-save").click();
  await page.getByText("Черновик", { exact: true }).waitFor();
  await page.getByTestId("a2-partial-load-error").waitFor();
  assert.equal(serverServiceWrites, 1, "successful service save is confirmed by the server action");
  assert.deepEqual(state.services[0].modules.sort(), ["body", "support"], "draft service belongs to Support and Health");
  assert.equal(state.services[0].is_active, false, "successful tour save remains a draft");
  assert.equal(await page.getByTestId("a2-service-published").isChecked(), false, "publication remains a separate unchecked action");
  assert.equal(await page.getByTestId("mp-tour-next").isEnabled(), true, "server-confirmed draft enables Next even when follow-up reload fails");
  await page.getByTestId("mp-tour-next").click();
  await page.getByText("Шаг 3 из 3").waitFor();
  assert.deepEqual(await overlappingControls(page), [], "Support desktop: step 3 does not cover visible controls");
  assert.equal(await page.getByTestId("mp-tour-next").isEnabled(), true, "saved schedule completes step 3");
  await page.getByTestId("mp-tour-next").click();
  assert.equal(await page.getByTestId("mp-tour-dialog").count(), 0, "Support desktop tour finishes all three steps");

  await page.getByTestId("specialist-nav-services").click();
  failNextServiceLoad = true;
  await page.getByTestId("a2-refresh-data").click();
  await page.getByTestId("a2-partial-load-error").waitFor();
  assert.equal(await page.getByTestId("a2-service-row").count(), 1, "partial reload preserves the previously loaded service");
  assert.equal(await page.getByText(/Услуг пока нет/).count(), 0, "partial reload never shows a false empty state");
  await page.getByTestId("specialist-nav-calendar").click();
  await page.getByTestId("a2-availability-row").first().waitFor();
  assert.equal(await page.getByTestId("a2-availability-row").count(), 7, "new cabinet shows seven default days");
  const mondayRow = page.getByTestId("a2-availability-row").first();
  await mondayRow.getByRole("button", { name: "Редактировать" }).click();
  await page.getByTestId("a2-availability-start").fill("10:00");
  await page.getByTestId("a2-availability-save").click();
  await page.getByText("10:00–18:00").waitFor();
  await page.getByTestId("a2-availability-row").first().getByRole("button", { name: "Сделать выходным" }).click();
  await page.getByText("Выходной").waitFor();
  await page.getByRole("button", { name: "Добавить исключение", exact: true }).click();
  await page.getByTestId("a2-availability-exception-date").fill("2026-12-01");
  await page.getByTestId("a2-availability-exception-save").click();
  await page.getByTestId("a2-availability-exception-row").waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByTestId("a2-availability-reset").click();
  await page.getByText("Стандартное расписание восстановлено.").waitFor();
  assert.equal(await page.getByTestId("a2-availability-row").count(), 7, "explicit reset restores seven days");
  assert.equal(await page.getByTestId("a2-availability-exception-row").count(), 0, "explicit reset clears active exceptions");

  await page.getByTestId("specialist-nav-services").click();
  const serviceRow = page.getByTestId("a2-service-row");
  await serviceRow.getByRole("button", { name: "Редактировать" }).click();
  await page.getByTestId("a2-service-price").fill("100");
  await page.getByLabel("Формат").selectOption("online");
  assert.equal(await page.getByTestId("a2-service-place").isEnabled(), false, "online service disables the physical workplace");
  await page.getByTestId("a2-service-published").uncheck();
  await page.getByTestId("a2-service-save").click();
  await page.getByText("Черновик").waitFor();
  assert.equal(state.services[0].format, "online", "online format is persisted");
  assert.equal(state.services[0].place_id, null, "online format clears the physical workplace");
  assert.equal(state.services[0].is_active, false, "specialist can save an explicit draft");
  assert.equal(serverServiceWrites, 2, "draft create and draft edit were persisted without publication");

  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "support");
  await page.getByText(/Рабочее пространство: Точка Опоры/).waitFor();
  await useNarrowVisualViewport(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true, "Support cabinet has no horizontal overflow on a phone");
  await completeReadyTour(page, "Support mobile");
  assert.equal(state.services[0].is_active, false, "Support mobile tour leaves the service unpublished");

  await page.setViewportSize({ width: 1440, height: 1100 });
  await login(page, "body");
  await page.getByText(/Рабочее пространство: Здоровье & Стройность/).waitFor();
  await page.getByTestId("specialist-nav-services").click();
  assert.equal(await page.getByTestId("a2-service-module-body").isChecked(), true, "Health deep link opens the Health service context after login");
  assert.equal(await page.getByTestId("mp-tour-dialog").count(), 0, "doctor tour does not auto-start on repeat entry");
  await completeReadyTour(page, "Health desktop");
  assert.equal(state.services[0].is_active, false, "Health desktop tour leaves the service unpublished");

  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "body");
  await page.getByText(/Рабочее пространство: Здоровье & Стройность/).waitFor();
  await useNarrowVisualViewport(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true, "practice cabinet has no horizontal overflow on a phone");
  await completeReadyTour(page, "Health mobile");
  assert.equal(state.services[0].is_active, false, "all four tour variants preserve the draft");

  await page.getByTestId("specialist-nav-services").click();
  await page.getByTestId("a2-service-row").getByRole("button", { name: "Редактировать" }).click();
  assert.equal(await page.getByTestId("a2-service-published").isChecked(), false, "publication is still opt-in after all tours");
  await page.getByTestId("a2-service-published").check();
  await page.getByTestId("a2-service-save").click();
  await page.getByText("1 000 кредитов").waitFor();
  await page.getByText("Опубликована").waitFor();
  assert.equal(state.services[0].is_active, true, "separate explicit action publishes the service");
  assert.equal(serverServiceWrites, 3, "draft creation, draft edit and explicit publication are distinct server writes");

  await page.goto(`${baseUrl}/specialist/knowledge`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Клиническая библиотека" }).waitFor();
  assert.equal(await page.getByText(/Демо-режим|демонстрационные \(mock\)|тестовые данные/i).count(), 0, "clinical library has no demo labels");
  await page.getByRole("button", { name: "Клинические рекомендации" }).click();
  await page.getByLabel("Поисковый запрос").fill("тревога");
  await page.getByRole("button", { name: "Найти" }).click();
  await page.getByText("Официальная клиническая рекомендация").waitFor();
  await page.getByText(/Клинические рекомендации Минздрава России/).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true, "clinical library fits a phone viewport");
  console.log("A3.8 server practice UI PASS: server-confirmed draft unlock, failed-save lock, explicit publication, Support/Health desktop/mobile tours.");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
