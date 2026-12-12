import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");
const exists = (relativePath) => fs.existsSync(path.join(root, relativePath));
const hash = (relativePath) => crypto
  .createHash("sha256")
  .update(fs.readFileSync(path.join(root, relativePath)))
  .digest("hex");

const supportScreens = [
  "Welcome",
  "Conversation",
  "Questions",
  "Report",
  "Cabinet",
  "Diary",
  "Practices",
  "History",
  "Specialist",
  "Information",
];

for (const screen of supportScreens) {
  assert.ok(exists(`src/components/Strawberry${screen}.jsx`), `Missing Support screen: ${screen}`);
  assert.ok(exists(`src/components/Strawberry${screen}.css`), `Missing Support stylesheet: ${screen}`);
  assert.match(
    read(`src/components/Strawberry${screen}.jsx`),
    /strawberry-support-wordmark-v4\.png/,
    `Support screen must use the complete wordmark: ${screen}`,
  );
}

const expectedAssets = {
  "public/strawberry-support-mark-v2.webp": "ec35e82ce5e9ef182e9bf2170f636c6b9ec91bb61e70f91f1b66e10b8d50de01",
  "public/strawberry-support-shadow-v3.webp": "0c3810a606875e063421a732869cd13f32bd67e78f3c76df4c3711fb4ade5691",
  "public/strawberry-support-window.webp": "8fcef3d93da382dcca933c6f65126d00ad60905f550c47df2208c536f52f2fd5",
  "public/strawberry-support-wordmark-v4.png": "d9af9029e6b462953baf7d9d00945da5d918f55eabd63941d8d9b2c1bbce3f5a",
  "public/health-design/brand.webp": "e4b2cd65e2b215238629eea62848f12e0d0a656646e4f6d25e35813458b16fbb",
  "public/health-design/ripe.webp": "1109786d2e28b92db5c133f65c3cfb24d66f0919102308ec190c6bc0a8f6549f",
  "public/health-design/still-life.webp": "e5aa507b39ea263a87b0396de2818b69cbd6dde8d5a4b62d4f282dda731f4601",
};

for (const [asset, expectedHash] of Object.entries(expectedAssets)) {
  assert.equal(hash(asset), expectedHash, `Approved design asset changed: ${asset}`);
}

const app = read("src/App.jsx");
assert.match(app, /const strawberryRoute[\s\S]*\/strawberry-support/);
assert.match(app, /<StrawberryWelcome/);
assert.match(app, /<StrawberryReport/);
assert.match(app, /<StrawberryCabinet/);
assert.match(app, /className=\{healthPageClass\}/);
assert.match(app, /health-design\/brand\.webp/);

const healthCss = read("src/healthLanding.css");
assert.match(healthCss, /@media\s*\(max-width:\s*800px\)/);
assert.match(healthCss, /health-overview/);
assert.match(healthCss, /health-diary-form/);

const specialist = read("src/pages/specialist/SpecialistCabinet.jsx");
assert.match(specialist, /specialist-strawberry-brand/);
assert.match(specialist, /strawberry-support-wordmark-v4\.png/);

const cabinet = read("src/components/StrawberryCabinet.jsx");
assert.match(cabinet, /readWalletBalance/);
assert.match(cabinet, /Баланс временно недоступен/);

const roadmap = read("docs/ROADMAP.md");
assert.ok(
  roadmap.indexOf("DESIGN-001") < roadmap.indexOf("DOMAIN-001") &&
    roadmap.indexOf("DOMAIN-001") < roadmap.indexOf("CLEANUP-002") &&
    roadmap.indexOf("CLEANUP-002") < roadmap.indexOf("A4.1"),
  "Roadmap order must remain DESIGN-001 -> DOMAIN-001 -> CLEANUP-002 -> A4.1",
);

const vercel = JSON.parse(read("vercel.json"));
assert.equal(
  vercel.git?.deploymentEnabled?.["codex/design-001"],
  false,
  "The design branch must not trigger an automatic deployment",
);

console.log("DESIGN-001 regression checks: PASS");
