import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  CONTINUATION_HASH_VERSION,
  ContinuationConfigError,
  generateContinuationCredential,
  getContinuationAttemptKey,
  getContinuationAttemptKeyVersion,
  getContinuationSecretHashVersion,
  hashContinuationSecret,
  hashContinuationSecretV2,
  shouldMigrateContinuationCredential,
  verifyContinuationSecret,
  verifyContinuationSecretVersion,
} from "../lib/session/continuation-credential.js";
import {
  ContinuationCredentialConflictError,
  migrateContinuationCredentialHashToV2,
  rotateContinuationCredential,
} from "../lib/session/continuation-store.js";

const LEGACY_PEPPER = "legacy-pepper-under-32";
const V2_PEPPER = "synthetic-v2-pepper-with-at-least-32-random-bytes";
const SECRET = "ABCD-EFGH-JKMP";
const WRONG_SECRET = "ZZZZ-YYYY-XXXX";
const CLIENT_IP = "192.0.2.10";
const LOOKUP = "ТОЧКА-ABCD-EFGH";

function configure({ legacy = LEGACY_PEPPER, v2 = V2_PEPPER, writes = "true" } = {}) {
  if (legacy === null) delete process.env.CONTINUATION_SECRET_PEPPER;
  else process.env.CONTINUATION_SECRET_PEPPER = legacy;
  if (v2 === null) delete process.env.CONTINUATION_SECRET_PEPPER_V2;
  else process.env.CONTINUATION_SECRET_PEPPER_V2 = v2;
  if (writes === null) delete process.env.CONTINUATION_CREDENTIAL_V2_WRITE_ENABLED;
  else process.env.CONTINUATION_CREDENTIAL_V2_WRITE_ENABLED = writes;
}

configure();

const legacyHash = hashContinuationSecret(SECRET);
const v2Hash = hashContinuationSecretV2(SECRET);
assert.match(legacyHash, /^[a-f0-9]{64}$/);
assert.match(v2Hash, /^v2\$[a-f0-9]{64}$/);
assert.equal(getContinuationSecretHashVersion(legacyHash), CONTINUATION_HASH_VERSION.legacy);
assert.equal(getContinuationSecretHashVersion(v2Hash), CONTINUATION_HASH_VERSION.v2);
assert.equal(getContinuationSecretHashVersion("invalid"), null);
assert.equal(verifyContinuationSecretVersion(SECRET, legacyHash), CONTINUATION_HASH_VERSION.legacy);
assert.equal(verifyContinuationSecretVersion(SECRET, v2Hash), CONTINUATION_HASH_VERSION.v2);
assert.equal(verifyContinuationSecret(WRONG_SECRET, legacyHash), false);
assert.equal(verifyContinuationSecret(WRONG_SECRET, v2Hash), false);

const legacyAttemptKey = getContinuationAttemptKey(CLIENT_IP, LOOKUP, CONTINUATION_HASH_VERSION.legacy);
const previousAlgorithmLookupHash = crypto.createHmac("sha256", LEGACY_PEPPER).update(LOOKUP.toUpperCase()).digest("hex");
const previousAlgorithmAttemptKey = crypto.createHash("sha256").update(`${CLIENT_IP}:${previousAlgorithmLookupHash}`).digest("hex");
assert.equal(legacyAttemptKey, previousAlgorithmAttemptKey, "legacy attempt key stays byte-for-byte compatible");
assert.equal(getContinuationAttemptKeyVersion(legacyHash), CONTINUATION_HASH_VERSION.legacy);
assert.equal(getContinuationAttemptKeyVersion(v2Hash), CONTINUATION_HASH_VERSION.v2);
assert.equal(getContinuationAttemptKeyVersion(null), CONTINUATION_HASH_VERSION.v2);
assert.notEqual(
  getContinuationAttemptKey(CLIENT_IP, LOOKUP, CONTINUATION_HASH_VERSION.v2),
  legacyAttemptKey,
  "V2 credentials and unknown lookups use the V2 limiter namespace",
);
const existingLimiterState = new Map([[legacyAttemptKey, { failed_attempt_count: 4, locked_until: null }]]);
const selectedLegacyAttemptKey = getContinuationAttemptKey(
  CLIENT_IP,
  LOOKUP,
  getContinuationAttemptKeyVersion(legacyHash),
);
assert.equal(existingLimiterState.get(selectedLegacyAttemptKey)?.failed_attempt_count, 4);
existingLimiterState.set(selectedLegacyAttemptKey, {
  failed_attempt_count: existingLimiterState.get(selectedLegacyAttemptKey).failed_attempt_count + 1,
  locked_until: "2099-01-01T00:00:00.000Z",
});
assert.equal(existingLimiterState.get(legacyAttemptKey).failed_attempt_count, 5, "legacy failure state is not reset at cutover");
assert.ok(existingLimiterState.get(legacyAttemptKey).locked_until, "the preserved fifth attempt remains locked");

configure({ writes: "false" });
assert.equal(verifyContinuationSecret(SECRET, legacyHash), true, "rollback baseline verifies legacy credentials");
assert.equal(verifyContinuationSecret(SECRET, v2Hash), true, "rollback baseline verifies V2 credentials");
assert.equal(
  shouldMigrateContinuationCredential(CONTINUATION_HASH_VERSION.legacy),
  false,
  "B0 never schedules lazy migration",
);
assert.throws(
  () => generateContinuationCredential("support"),
  (error) => error instanceof ContinuationConfigError,
  "rollback baseline blocks new credentials instead of returning to the legacy pepper",
);

configure({ legacy: null });
assert.throws(
  () => verifyContinuationSecret(SECRET, legacyHash),
  (error) => error instanceof ContinuationConfigError,
  "legacy verification fails closed if the legacy pepper is absent",
);
configure({ v2: "short", writes: "true" });
assert.throws(
  () => generateContinuationCredential("support"),
  (error) => error instanceof ContinuationConfigError,
  "new credential creation rejects a short V2 pepper",
);
configure({ writes: "false" });

function createCredentialStore(initialRow, { synchronizeInitialReads = 0 } = {}) {
  const store = { row: structuredClone(initialRow), initialWaiters: [] };
  const matches = (filters) => Object.entries(filters).every(([column, value]) => store.row?.[column] === value);

  store.from = (table) => {
    assert.equal(table, "continuation_credentials");
    return {
      select() {
        const filters = {};
        let ordered = false;
        const query = {
          eq(column, value) { filters[column] = value; return query; },
          is(column, value) { filters[column] = value; return query; },
          order() { ordered = true; return query; },
          async maybeSingle() {
            return { data: matches(filters) ? structuredClone(store.row) : null, error: null };
          },
          then(resolve, reject) {
            const snapshot = matches(filters) ? [structuredClone(store.row)] : [];
            if (!ordered || synchronizeInitialReads === 0) {
              return Promise.resolve({ data: snapshot, error: null }).then(resolve, reject);
            }
            return new Promise((release) => {
              store.initialWaiters.push(() => release({ data: snapshot, error: null }));
              if (store.initialWaiters.length === synchronizeInitialReads) {
                for (const waiter of store.initialWaiters.splice(0)) waiter();
              }
            }).then(resolve, reject);
          },
        };
        return query;
      },
      update(patch) {
        const filters = {};
        const query = {
          eq(column, value) { filters[column] = value; return query; },
          is(column, value) { filters[column] = value; return query; },
          select() { return query; },
          async maybeSingle() {
            if (!matches(filters)) return { data: null, error: null };
            Object.assign(store.row, structuredClone(patch));
            return { data: structuredClone(store.row), error: null };
          },
        };
        return query;
      },
    };
  };
  return store;
}

const migrationRow = {
  id: "11111111-1111-4111-8111-111111111111",
  module: "support",
  owner_type: "anonymous_case",
  owner_id: "22222222-2222-4222-8222-222222222222",
  lookup_code: LOOKUP,
  secret_hash: legacyHash,
  secret_version: 3,
  revoked_at: null,
};
const b0Store = createCredentialStore(migrationRow);
const b0Migration = await migrateContinuationCredentialHashToV2({
  credentialId: migrationRow.id,
  legacyHash,
  secret: SECRET,
  supabase: b0Store,
});
assert.deepEqual(b0Migration, { migrated: false, concurrent: false, skipped: true });
assert.equal(b0Store.row.secret_hash, legacyHash, "B0 leaves the stored legacy hash unchanged");

configure({ writes: "true" });
assert.equal(
  shouldMigrateContinuationCredential(CONTINUATION_HASH_VERSION.legacy),
  true,
  "B1 schedules lazy migration for a verified legacy credential",
);
assert.equal(
  shouldMigrateContinuationCredential(CONTINUATION_HASH_VERSION.v2),
  false,
  "B1 never rewrites an existing V2 credential",
);
const migrationStore = createCredentialStore(migrationRow);
const migrated = await migrateContinuationCredentialHashToV2({
  credentialId: migrationRow.id,
  legacyHash,
  secret: SECRET,
  supabase: migrationStore,
});
assert.deepEqual(migrated, { migrated: true, concurrent: false });
assert.equal(migrationStore.row.lookup_code, LOOKUP, "lazy migration preserves the user-visible lookup code");
assert.equal(migrationStore.row.secret_version, 3, "lazy migration does not reuse the rotation counter");
assert.equal(verifyContinuationSecretVersion(SECRET, migrationStore.row.secret_hash), CONTINUATION_HASH_VERSION.v2);

const concurrentStore = createCredentialStore(migrationRow);
const concurrentResults = await Promise.all([
  migrateContinuationCredentialHashToV2({ credentialId: migrationRow.id, legacyHash, secret: SECRET, supabase: concurrentStore }),
  migrateContinuationCredentialHashToV2({ credentialId: migrationRow.id, legacyHash, secret: SECRET, supabase: concurrentStore }),
]);
assert.equal(concurrentResults.filter((result) => result.migrated).length, 1);
assert.equal(concurrentResults.filter((result) => result.concurrent).length, 1);

const conflictStore = createCredentialStore({ ...migrationRow, secret_hash: hashContinuationSecretV2(WRONG_SECRET) });
await assert.rejects(
  migrateContinuationCredentialHashToV2({ credentialId: migrationRow.id, legacyHash, secret: SECRET, supabase: conflictStore }),
  (error) => error instanceof ContinuationCredentialConflictError,
  "lazy migration fails closed if a rotation wins the race",
);

configure();
const rotationStore = createCredentialStore(migrationRow, { synchronizeInitialReads: 2 });
const rotations = await Promise.allSettled([
  rotateContinuationCredential({ module: "support", ownerId: migrationRow.owner_id, supabase: rotationStore }),
  rotateContinuationCredential({ module: "support", ownerId: migrationRow.owner_id, supabase: rotationStore }),
]);
assert.equal(rotations.filter((result) => result.status === "fulfilled").length, 1);
assert.equal(rotations.filter((result) => result.status === "rejected" && result.reason instanceof ContinuationCredentialConflictError).length, 1);
assert.equal(getContinuationSecretHashVersion(rotationStore.row.secret_hash), CONTINUATION_HASH_VERSION.v2);

const generated = generateContinuationCredential("body");
assert.equal(getContinuationSecretHashVersion(generated.secretHash), CONTINUATION_HASH_VERSION.v2);
assert.equal(verifyContinuationSecret(generated.secret, generated.secretHash), true);

console.log("Continuation dual-pepper compatibility tests passed.");
