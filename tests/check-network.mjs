// Optional Linux integration check. Trace only the npm/Next process tree.
// The browser is a separate client so its own background traffic isn't attributed to Next.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "@playwright/test";

const directory = await mkdtemp(join(tmpdir(), "network-"));
const origin = "http://127.0.0.1:3000";
const env = { ...process.env, MANGA_STUDIO_DATA: join(directory, "data") };
delete env.NEXT_TELEMETRY_DISABLED;

async function exercise() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    const external = [];
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === origin) return route.continue();
      external.push(url.origin);
      return route.abort();
    });
    await page.routeWebSocket("**/*", socket => {
      if (new URL(socket.url()).origin === "ws://127.0.0.1:3000") {
        socket.connectToServer(); // Next dev hot reload
      } else {
        external.push(socket.url());
        socket.close();
      }
    });
    await page.goto(origin);
    await page.getByLabel("Your story idea").fill("A lamplighter loses her shadow.");
    await page.getByRole("button", { name: "Start" }).click();
    await page.getByRole("group", { name: "Pick an answer" }).waitFor();
    await page.getByRole("navigation", { name: "Project", exact: true }).getByRole("button", { name: "Chapter" }).click();
    await page.getByRole("button", { name: "Blank picture" }).click();
    await page.getByRole("tab", { name: "Edit" }).click();
    await page.getByLabel("What it shows").fill("A lamp goes out.");
    await page.getByRole("tab", { name: "Draw" }).click();
    await page.getByRole("button", { name: "Draw 2 takes" }).click();
    await page.getByRole("button", { name: "Preview Take 2" }).waitFor();
    await wait(10000);
    assert.deepEqual(external, []);
  } finally {
    await browser.close();
  }
}

for (const command of ["build", "dev", "start"]) {
  const trace = join(directory, command);
  const server = command !== "build";
  if (server) {
    await assert.rejects(fetch(origin), "Port 3000 must be free");
  }
  const child = spawn("strace", [
    "-f", "-e", "connect,sendto,sendmmsg", "-s", "128", "-o", trace, "npm", "run", command,
  ], { env, detached: true, stdio: ["ignore", "inherit", "inherit"] });
  const done = once(child, "close");
  if (server) {
    try {
      const ready = async () => {
        for (let i = 0; i < 100; i++) {
          if (await fetch(origin).then(r => r.ok, () => false)) return;
          await wait(250);
        }
        throw new Error("Server failed to become ready");
      };
      await Promise.race([ready(), done.then(() => { throw new Error("Server exited early"); })]);
      await exercise();
      assert.equal(child.exitCode, null);
    } finally {
      if (child.exitCode === null && !child.signalCode) process.kill(-child.pid, "SIGINT");
      await done;
    }
  } else {
    assert.equal((await done)[0], 0);
  }
  const log = await readFile(trace, "utf8");
  assert.ok(log.length, "Missing strace output");
  const unexpected = log.split("\n").filter(line =>
    /telemetry\.nextjs\.org/.test(line) ||
    (line.includes("AF_INET") && !/"(127\.0\.0\.1|::1)"/.test(line)));
  assert.deepEqual(unexpected, [], command + " attempted external traffic");
  console.log(command + " passed. Trace: " + trace);
}
