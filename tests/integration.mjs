import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";

async function start(t, secret) {
  const dir = await mkdtemp(join(tmpdir(), "qrovia-test-"));
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const url = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: { ...process.env, QROVIA_DATA_DIR: dir, DATABASE_URL: "", AUTH_SECRET_FILE_CONTENTS: "", AUTH_SECRET: secret, NODE_ENV: "production" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const stopped = once(child, "exit");
  t.after(async () => {
    child.kill();
    await stopped;
    await rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error("Next.js exited before accepting requests");
    if (await fetch(url + "/login").then(r => r.ok).catch(() => false)) break;
    await delay(100);
  }
  return (path, body, cookie = "", method = "POST") => fetch(url + path, {
    method, headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });
}

const account = (name) => ({ name, email: name + "@example.test", password: "integration-fixture" });

test("unconfigured production authentication rejects registration", async (t) => {
  const call = await start(t, "");
  assert.equal((await call("/api/auth/register", account("Missing"))).status, 503);
});

test("concurrent dynamic campaigns respect the free plan and static QR stays available", async (t) => {
  const call = await start(t, "qrovia-integration-secret");
  const session = await call("/api/auth/register", account("Campaigns"));
  assert.ok(session.ok);
  const cookie = session.headers.get("set-cookie").split(";")[0];
  const create = () => call("/api/campaigns", { name: "Print", type: "dynamic", targetUrl: "https://example.org/menu" }, cookie);
  assert.equal((await create()).status, 201);
  assert.equal((await create()).status, 201);
  const outcomes = await Promise.all([create(), create()]);
  assert.deepEqual(outcomes.map(r => r.status).sort(), [201, 402]);
  const blocked = outcomes.find(r => r.status === 402);
  assert.equal((await blocked.json()).code, "PLAN_LIMIT");
  const fixed = await call("/api/campaigns", { name: "Static", type: "static", staticPayload: "Menu" }, cookie);
  assert.equal(fixed.status, 201);
});

test("QR preview rejects malformed input and never silently truncates a destination", async (t) => {
  const call = await start(t, "qrovia-integration-secret");
  for (const body of [
    null, [], { text: 123 }, { text: "javascript:alert(1)" },
    { text: "https://example.com/" + "x".repeat(1200) },
  ]) {
    assert.equal((await call("/api/qr/preview", body)).status, 400, JSON.stringify(body).slice(0, 120));
  }
  const response = await call("/api/qr/preview", { text: "https://example.com/menu", size: "invalid", margin: "invalid" });
  assert.equal(response.status, 200);
  assert.match((await response.json()).svg, /<svg/);
});
