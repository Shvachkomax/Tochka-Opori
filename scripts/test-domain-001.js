import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  applyCors,
  PRODUCTION_ALLOWED_ORIGINS,
} from "../lib/security/cors.js";
import { getInviteUrl } from "../lib/config/site-url.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

const LEGACY_ORIGINS = [
  "https://tochka-opori.online",
  "https://www.tochka-opori.online",
  "https://health.tochka-opori.online",
];
const DOMAIN_001_ORIGINS = [
  "https://strawberry-fields.ru",
  "https://health.strawberry-fields.ru",
  "https://zemlyanichnyepolyany.ru",
  "https://health.zemlyanichnyepolyany.ru",
];
const REJECTED_MISSPELLED_ORIGIN = `https://${["zemlyanich", "nie", "polyany"].join("")}.ru`;

function corsResult(origin) {
  const headers = {};
  const res = {
    setHeader(name, value) { headers[name] = value; },
  };
  return { allowed: applyCors({ headers: { origin } }, res), headers };
}

for (const origin of [...LEGACY_ORIGINS, ...DOMAIN_001_ORIGINS]) {
  assert.ok(PRODUCTION_ALLOWED_ORIGINS.includes(origin), `Missing allowed origin: ${origin}`);
  const result = corsResult(origin);
  assert.equal(result.allowed, true, `${origin} must pass strict CORS`);
  assert.equal(result.headers["Access-Control-Allow-Origin"], origin);
}

for (const origin of [
  "https://www.strawberry-fields.ru",
  "https://www.zemlyanichnyepolyany.ru",
  "https://zemlyanichnye-polyany.ru",
  "https://www.zemlyanichnye-polyany.ru",
  "https://fields-strawberry.ru",
  "https://ewcha.ru",
  "https://evil.strawberry-fields.ru",
  "https://strawberry-fields.ru.attacker.example",
  "https://evil.zemlyanichnyepolyany.ru",
  "https://zemlyanichnyepolyany.ru.attacker.example",
  REJECTED_MISSPELLED_ORIGIN,
  "https://xn--e1aaefocdjbcjl5hrcf7cj.xn--p1ai",
]) {
  assert.equal(corsResult(origin).allowed, false, `${origin} must remain outside the API allowlist`);
}

const specialistApi = read("api/specialist.js");
assert.match(
  specialistApi,
  /PRODUCTION_ALLOWED_ORIGINS/,
  "Specialist cookie-auth routes must use the shared strict Production allowlist",
);
assert.doesNotMatch(
  specialistApi,
  /const BASE_ALLOWED_ORIGINS\s*=\s*\[/,
  "Specialist routes must not maintain a divergent origin list",
);

const vercel = JSON.parse(read("vercel.json"));
const findRedirect = (hostPattern, source) => vercel.redirects.find(
  (redirect) => redirect.source === source && redirect.has?.[0]?.value === hostPattern,
);

const aliasRedirects = [
  ["^www\\.strawberry-fields\\.ru$", "https://strawberry-fields.ru/:path*"],
  ["^zemlyanichnyepolyany\\.ru$", "https://strawberry-fields.ru/:path*"],
  ["^www\\.zemlyanichnyepolyany\\.ru$", "https://strawberry-fields.ru/:path*"],
  ["^health\\.zemlyanichnyepolyany\\.ru$", "https://health.strawberry-fields.ru/:path*"],
  ["^zemlyanichnye-polyany\\.ru$", "https://strawberry-fields.ru/:path*"],
  ["^www\\.zemlyanichnye-polyany\\.ru$", "https://strawberry-fields.ru/:path*"],
];
assert.equal(
  vercel.redirects.length,
  aliasRedirects.length + 1,
  "DOMAIN-001 must contain only scoped alias redirects plus the canonical Support root redirect",
);

for (const [aliasHostPattern, destination] of aliasRedirects) {
  const redirect = findRedirect(aliasHostPattern, "/:path*");
  assert.ok(redirect, `Missing alias redirect for ${aliasHostPattern}`);
  assert.equal(redirect.destination, destination);
  assert.equal(redirect.permanent, false, "Activation redirects must remain rollback-friendly 307s");
}

const rootRedirect = findRedirect("^strawberry-fields\\.ru$", "/");
assert.ok(rootRedirect, "Missing canonical Support root redirect");
assert.deepEqual(
  {
    source: rootRedirect.source,
    destination: rootRedirect.destination,
    permanent: rootRedirect.permanent,
  },
  {
    source: "/",
    destination: "/strawberry-support",
    permanent: false,
  },
  "The new Support apex root must use a rollback-friendly 307 redirect",
);
assert.deepEqual(rootRedirect.has, [
  { type: "host", value: "^strawberry-fields\\.ru$" },
]);

const hostPattern = new RegExp(rootRedirect.has[0].value);
assert.equal(hostPattern.test("strawberry-fields.ru"), true);
for (const hostname of [
  "health.strawberry-fields.ru",
  "www.strawberry-fields.ru",
  "health.zemlyanichnyepolyany.ru",
  "www.zemlyanichnyepolyany.ru",
  "zemlyanichnye-polyany.ru",
  "www.zemlyanichnye-polyany.ru",
  new URL(REJECTED_MISSPELLED_ORIGIN).hostname,
  "tochka-opori.online",
  "www.tochka-opori.online",
  "health.tochka-opori.online",
  "tochka-opori.pro",
  "tochka-opori-test.vercel.app",
]) {
  assert.equal(hostPattern.test(hostname), false, `Root redirect must not match ${hostname}`);
}

const originalSiteUrl = process.env.SITE_URL;
try {
  process.env.SITE_URL = "https://strawberry-fields.ru";
  assert.equal(
    getInviteUrl("synthetic-token"),
    "https://strawberry-fields.ru/invite/synthetic-token",
    "Future Production SITE_URL must generate invitations on the canonical domain",
  );
} finally {
  if (originalSiteUrl === undefined) delete process.env.SITE_URL;
  else process.env.SITE_URL = originalSiteUrl;
}

function rebasePreservingPathAndQuery(source, targetOrigin) {
  const sourceUrl = new URL(source);
  return `${targetOrigin}${sourceUrl.pathname}${sourceUrl.search}`;
}

for (const relative of [
  "/invite/synthetic-token?source=specialist",
  "/expert-invite/synthetic-token?step=resume",
  "/specialist?module=body",
]) {
  const source = `https://tochka-opori.online${relative}`;
  assert.equal(
    rebasePreservingPathAndQuery(source, "https://strawberry-fields.ru"),
    `https://strawberry-fields.ru${relative}`,
    `Future domain redirect contract must preserve ${relative}`,
  );
}

for (const aliasOrigin of [
  "https://www.strawberry-fields.ru",
  "https://zemlyanichnyepolyany.ru",
  "https://www.zemlyanichnyepolyany.ru",
  "https://zemlyanichnye-polyany.ru",
  "https://www.zemlyanichnye-polyany.ru",
]) {
  const source = `${aliasOrigin}/invite/synthetic-token?source=specialist`;
  assert.equal(
    rebasePreservingPathAndQuery(source, "https://strawberry-fields.ru"),
    "https://strawberry-fields.ru/invite/synthetic-token?source=specialist",
  );
}

const legacyHealthSource = "https://health.zemlyanichnyepolyany.ru/specialist?resume=1";
assert.equal(
  rebasePreservingPathAndQuery(legacyHealthSource, "https://health.strawberry-fields.ru"),
  "https://health.strawberry-fields.ru/specialist?resume=1",
  "The previous Health hostname must redirect to the canonical Health hostname",
);

const sessionAccess = read("src/lib/sessionAccess.js");
assert.match(sessionAccess, /BODY_PAIR_KEY\s*=\s*"body_session_pair"/);
assert.match(sessionAccess, /SUPPORT_PAIR_KEY\s*=\s*"support_session_pair"/);
const specialistCookie = specialistApi.match(/function buildCookie[\s\S]*?return parts\.join\("; "\);/u)?.[0] || "";
assert.doesNotMatch(
  specialistCookie,
  /["'`]Domain=/,
  "Specialist cookie must remain host-only; migration requires one re-login on the new host",
);

console.log("DOMAIN-001 compatibility checks: PASS");
