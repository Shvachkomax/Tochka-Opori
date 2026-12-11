import assert from "node:assert/strict";
import {
  isMyPracticeUiFlagEnabled,
  isPreviewTestEnvironment,
} from "../vite.config.js";
import { isMyPracticeServerEnabled } from "../lib/my-practice/workspace-handler.js";

const base = { VERCEL_ENV: "preview", DEPLOYMENT_PURPOSE: "test" };
assert.equal(isPreviewTestEnvironment(base), true, "Preview/test enables test-only UI");
assert.equal(isPreviewTestEnvironment({ VERCEL_ENV: "production", DEPLOYMENT_PURPOSE: "live" }), false, "Production/live disables test-only UI");
assert.equal(isPreviewTestEnvironment({ VERCEL_ENV: "preview", DEPLOYMENT_PURPOSE: "live" }), false, "Preview/live disables test-only UI");
assert.equal(isPreviewTestEnvironment({ VERCEL_ENV: "preview" }), false, "Preview without explicit test purpose disables test-only UI");
assert.equal(isPreviewTestEnvironment({}), false, "Local build without deployment variables disables test-only UI");
assert.equal(isPreviewTestEnvironment({ VERCEL_ENV: "production", DEPLOYMENT_PURPOSE: "test", VERCEL_PROJECT_ID: "prj_BSzyfSJjjrCTI0RieWuVxR8qh3el" }), true, "allowlisted Test project may use a production-shaped target");
assert.equal(isPreviewTestEnvironment({ VERCEL_ENV: "production", DEPLOYMENT_PURPOSE: "test", VERCEL_PROJECT_ID: "prj_SeESCUVqpuz1yNdfsbZohp1eFGIx" }), false, "real Production project is never allowlisted");
const testProjectEnv={ MY_PRACTICE_SERVER_ENABLED: "true", MY_PRACTICE_ALLOWED_SUPABASE_REF: "eehyehlhiyztciaezaus", SUPABASE_URL: "https://eehyehlhiyztciaezaus.supabase.co", DEPLOYMENT_PURPOSE: "test", VERCEL_ENV: "production", VERCEL_PROJECT_ID: "prj_BSzyfSJjjrCTI0RieWuR8qh3el" };
assert.equal(isMyPracticeServerEnabled({ ...testProjectEnv, VERCEL_PROJECT_ID: "prj_BSzyfSJjjrCTI0RieWuR8qh3el" }), false, "invalid project IDs fail closed");
assert.equal(isMyPracticeServerEnabled({ ...testProjectEnv, VERCEL_PROJECT_ID: "prj_BSzyfSJjjrCTI0RieWuVxR8qh3el" }), true, "allowlisted Test project server gate opens only for Test Supabase");

const production = {
  VERCEL_ENV: "production",
  DEPLOYMENT_PURPOSE: "live",
  MY_PRACTICE_SERVER_ENABLED: "true",
  MY_PRACTICE_ALLOWED_SUPABASE_REF: "blwogrdezfhprdpdnxtn",
  SUPABASE_URL: "https://blwogrdezfhprdpdnxtn.supabase.co",
  VITE_ENABLE_MY_PRACTICE_PILOT: "true",
  VITE_ENABLE_MY_PRACTICE_SERVER_UI: "true",
};
for (const key of ["VITE_ENABLE_MY_PRACTICE_PILOT", "VITE_ENABLE_MY_PRACTICE_SERVER_UI"]) {
  assert.equal(isMyPracticeUiFlagEnabled(key, production), true, `${key} opens in exact Production context`);
  assert.equal(isMyPracticeUiFlagEnabled(key, { ...production, [key]: undefined }), false, `${key} requires explicit opt-in`);
  assert.equal(isMyPracticeUiFlagEnabled(key, { ...production, MY_PRACTICE_SERVER_ENABLED: undefined }), false, `${key} requires the Production server opt-in`);
  assert.equal(isMyPracticeUiFlagEnabled(key, { ...production, MY_PRACTICE_ALLOWED_SUPABASE_REF: "eehyehlhiyztciaezaus" }), false, `${key} rejects the Test ref in Production`);
  assert.equal(isMyPracticeUiFlagEnabled(key, { ...production, VERCEL_ENV: "preview" }), false, `${key} rejects the wrong deployment context`);
  assert.equal(isMyPracticeUiFlagEnabled(key, { ...testProjectEnv, [key]: "true", VERCEL_PROJECT_ID: "prj_BSzyfSJjjrCTI0RieWuVxR8qh3el" }), true, `${key} preserves the accepted Test context`);
}
assert.equal(isMyPracticeServerEnabled(production), true, "exact Production server gate opens");
assert.equal(isMyPracticeServerEnabled({ ...production, MY_PRACTICE_SERVER_ENABLED: undefined }), false, "Production server gate requires explicit opt-in");
assert.equal(isMyPracticeServerEnabled({ ...production, MY_PRACTICE_ALLOWED_SUPABASE_REF: "eehyehlhiyztciaezaus" }), false, "Production server gate rejects the Test ref");
assert.equal(isMyPracticeServerEnabled({ ...production, VERCEL_ENV: "preview" }), false, "Production server gate rejects the wrong deployment context");

console.log("Release configuration matrix: PASS (explicit isolated Test or Production context required)");
