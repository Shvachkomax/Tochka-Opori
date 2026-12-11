// Anonymous Continuation Credential Pass
// Cross-device access credentials for support/health canonical owners.
// The user-visible value is one combined continuation code.
// Internally it has a lookup part (public identifier) and a secret part (bearer proof).

import crypto from "crypto";
import { generatePublicCode } from "../publicCode.js";

// No ambiguous characters: I, O, L, 0, 1 excluded.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const SECRET_LENGTH = 12; // raw chars, formatted as XXXX-XXXX-XXXX
const LEGACY_PEPPER_ENV = "CONTINUATION_SECRET_PEPPER";
const V2_PEPPER_ENV = "CONTINUATION_SECRET_PEPPER_V2";
const V2_WRITE_ENV = "CONTINUATION_CREDENTIAL_V2_WRITE_ENABLED";
const V2_HASH_PREFIX = "v2$";
const SHA256_HEX = /^[a-f0-9]{64}$/i;

export const CONTINUATION_HASH_VERSION = Object.freeze({
  legacy: "legacy",
  v2: "v2",
});

export const SUPPORTED_MODULES = ["support", "body"];
export const MODULE_OWNER_TYPES = {
  support: "anonymous_case",
  body: "anonymous_profile",
};

export class ContinuationConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "ContinuationConfigError";
  }
}

function getLegacyPepper() {
  const pepper = process.env[LEGACY_PEPPER_ENV];
  if (!pepper) {
    throw new ContinuationConfigError("Server configuration error: legacy continuation secret pepper missing");
  }
  return pepper;
}

function getV2Pepper() {
  const pepper = process.env[V2_PEPPER_ENV];
  if (typeof pepper !== "string" || Buffer.byteLength(pepper, "utf8") < 32) {
    throw new ContinuationConfigError("Server configuration error: V2 continuation secret pepper missing or too short");
  }
  const legacyPepper = getLegacyPepper();
  if (pepper === legacyPepper || pepper === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new ContinuationConfigError("Server configuration error: V2 continuation secret pepper is not independent");
  }
  return pepper;
}

export function isContinuationV2WriteEnabled(env = process.env) {
  return env[V2_WRITE_ENV] === "true";
}

export function shouldMigrateContinuationCredential(hashVersion, env = process.env) {
  return hashVersion === CONTINUATION_HASH_VERSION.legacy
    && isContinuationV2WriteEnabled(env);
}

function requireV2WriteEnabled() {
  if (!isContinuationV2WriteEnabled()) {
    throw new ContinuationConfigError("Server configuration error: V2 continuation credential writes are disabled");
  }
  return getV2Pepper();
}

function hmacSecret(secret, pepper) {
  return crypto.createHmac("sha256", pepper).update(secret.toUpperCase()).digest("hex");
}

function constantTimeHexEqual(left, right) {
  if (!SHA256_HEX.test(left || "") || !SHA256_HEX.test(right || "")) return false;
  return crypto.timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}

function randomSecretString(length) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

export function generateContinuationSecret() {
  const raw = randomSecretString(SECRET_LENGTH);
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

// Compatibility-only helper for existing hashes and synthetic legacy fixtures.
// Production creation and rotation paths use hashContinuationSecretV2 instead.
export function hashContinuationSecret(secret) {
  return hmacSecret(secret, getLegacyPepper());
}

export function hashContinuationSecretV2(secret) {
  return `${V2_HASH_PREFIX}${hmacSecret(secret, getV2Pepper())}`;
}

export function getContinuationSecretHashVersion(storedHash) {
  if (typeof storedHash !== "string") return null;
  if (SHA256_HEX.test(storedHash)) return CONTINUATION_HASH_VERSION.legacy;
  if (storedHash.startsWith(V2_HASH_PREFIX) && SHA256_HEX.test(storedHash.slice(V2_HASH_PREFIX.length))) {
    return CONTINUATION_HASH_VERSION.v2;
  }
  return null;
}

export function getContinuationAttemptKeyVersion(storedHash) {
  return getContinuationSecretHashVersion(storedHash) === CONTINUATION_HASH_VERSION.legacy
    ? CONTINUATION_HASH_VERSION.legacy
    : CONTINUATION_HASH_VERSION.v2;
}

export function verifyContinuationSecretVersion(secret, storedHash) {
  if (!secret || !storedHash) return null;
  const version = getContinuationSecretHashVersion(storedHash);
  if (version === CONTINUATION_HASH_VERSION.legacy) {
    const computed = hmacSecret(secret, getLegacyPepper());
    return constantTimeHexEqual(computed, storedHash) ? version : null;
  }
  if (version === CONTINUATION_HASH_VERSION.v2) {
    const computed = hmacSecret(secret, getV2Pepper());
    const expected = storedHash.slice(V2_HASH_PREFIX.length);
    return constantTimeHexEqual(computed, expected) ? version : null;
  }
  return null;
}

export function verifyContinuationSecret(secret, storedHash) {
  return verifyContinuationSecretVersion(secret, storedHash) !== null;
}

export function generateLookupCode(module) {
  if (module === "body") {
    const p1 = crypto.randomBytes(4).toString("hex").toUpperCase().slice(0, 4);
    const p2 = crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 3);
    return `HEALTH-${p1}-${p2}`;
  }
  return generatePublicCode();
}

export function formatContinuationCredential(module, lookupCode, secret) {
  return `${lookupCode}-${secret}`;
}

export function normalizeContinuationCredential(value) {
  if (!value || typeof value !== "string") return null;
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function parseContinuationCredential(value) {
  const normalized = normalizeContinuationCredential(value);
  if (!normalized) return null;

  // Support: ТОЧКА-XXXX-XXXX-XXXX-XXXX-XXXX
  const supportMatch = normalized.match(/^(ТОЧКА-[A-Z0-9]{4}-[A-Z0-9]{4})-([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})$/);
  if (supportMatch) {
    return { module: "support", lookupCode: supportMatch[1], secret: supportMatch[2] };
  }

  // Body: HEALTH-XXXX-XXX-XXXX-XXXX-XXXX
  const bodyMatch = normalized.match(/^(HEALTH-[A-Z0-9]{4}-[A-Z0-9]{3})-([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})$/);
  if (bodyMatch) {
    return { module: "body", lookupCode: bodyMatch[1], secret: bodyMatch[2] };
  }

  return null;
}

export function isLegacyShortCode(value) {
  const normalized = normalizeContinuationCredential(value);
  if (!normalized) return false;
  return /^(ТОЧКА-[A-Z0-9]{4}-[A-Z0-9]{4})$/.test(normalized) ||
         /^(HEALTH-[A-Z0-9]{4}-[A-Z0-9]{3})$/.test(normalized);
}

export function validateModuleOwnerType(module, ownerType) {
  return MODULE_OWNER_TYPES[module] === ownerType;
}

export function getOwnerType(module) {
  return MODULE_OWNER_TYPES[module];
}

export function getContinuationAttemptKey(clientIp, lookupCode, version) {
  const pepper = version === CONTINUATION_HASH_VERSION.legacy
    ? getLegacyPepper()
    : version === CONTINUATION_HASH_VERSION.v2
      ? getV2Pepper()
      : null;
  if (!pepper) {
    throw new ContinuationConfigError("Server configuration error: continuation attempt-key version missing");
  }
  const lookupHash = crypto.createHmac("sha256", pepper).update(lookupCode.toUpperCase()).digest("hex");
  return crypto.createHash("sha256").update(`${clientIp}:${lookupHash}`).digest("hex");
}

export function generateContinuationCredential(module) {
  if (!SUPPORTED_MODULES.includes(module)) {
    throw new Error(`Unsupported module for continuation credential: ${module}`);
  }
  requireV2WriteEnabled();
  const lookupCode = generateLookupCode(module);
  const secret = generateContinuationSecret();
  return {
    module,
    lookupCode,
    secret,
    combinedCode: formatContinuationCredential(module, lookupCode, secret),
    secretHash: hashContinuationSecretV2(secret),
  };
}
