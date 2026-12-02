import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configProp } from "../configProp.js";
import { isAnonymousIdExempt } from "./anonymousUsageExemptionService.js";

const settings = configProp.anonymousUsage;
const SERVICE_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIRECTORY = path.resolve(SERVICE_DIRECTORY, "../../data");
let writeQueue = Promise.resolve();

function localDateKey(timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getSecret() {
  const secret = String(process.env.ANONYMOUS_USAGE_HASH_SECRET || "");
  if (secret.length < 32) {
    const error = new Error("ANONYMOUS_USAGE_HASH_SECRET must be configured with at least 32 characters.");
    error.code = "ANONYMOUS_USAGE_HASH_SECRET_MISSING";
    throw error;
  }
  return secret;
}

function normalizeAnonymousId(value) {
  const id = String(value || "").trim();
  return /^[A-Za-z0-9_-]{20,80}$/.test(id) ? id : "";
}

async function readLedger(filePath) {
  try {
    const parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

async function writeLedger(filePath, ledger) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(temporaryPath, JSON.stringify(ledger, null, 2), "utf8");
  await fs.rename(temporaryPath, filePath);
}

function getLedgerPath() {
  return process.env.ANONYMOUS_USAGE_LEDGER_FILE
    ? path.resolve(process.env.ANONYMOUS_USAGE_LEDGER_FILE)
    : path.join(DATA_DIRECTORY, "anonymous-usage-ledger.json");
}

function getUsageKey(hash, date) {
  return `${date}:${hash}`;
}

async function getIdentityState(anonymousId) {
  if (!settings?.enabled) {
    return { allowed: true, disabled: true, exempt: false, limit: null, used: null, remaining: null, date: null };
  }

  const id = normalizeAnonymousId(anonymousId);
  if (!id) return { allowed: false, reason: "ANONYMOUS_ID_REQUIRED" };

  // Read the exemption file for every check so grants/revocations take effect
  // without restarting Node.js. The exemption file is never exposed to clients.
  if (await isAnonymousIdExempt(id)) {
    return { allowed: true, exempt: true, limit: null, used: null, remaining: null, date: null };
  }

  const hash = crypto.createHmac("sha256", getSecret()).update(id).digest("hex");
  const date = localDateKey(settings.timezone || "UTC");
  const key = getUsageKey(hash, date);
  const ledger = await readLedger(getLedgerPath());
  const used = Number.isInteger(ledger[key]) ? ledger[key] : 0;
  const limit = Number(settings.dailyPromptLimit);
  return { allowed: used < limit, reason: used >= limit ? "DAILY_LIMIT_REACHED" : undefined, limit, used, remaining: Math.max(0, limit - used), date };
}

export async function getAnonymousUsageStatus({ anonymousId }) {
  return getIdentityState(anonymousId);
}

export async function reserveAnonymousPrompt({ anonymousId }) {
  if (!settings?.enabled) return { allowed: true, disabled: true, remaining: null, limit: null, date: null };

  const id = normalizeAnonymousId(anonymousId);
  if (!id) return { allowed: false, reason: "ANONYMOUS_ID_REQUIRED" };

  if (await isAnonymousIdExempt(id)) {
    return { allowed: true, exempt: true, remaining: null, limit: null, date: null };
  }

  const hash = crypto.createHmac("sha256", getSecret()).update(id).digest("hex");
  const date = localDateKey(settings.timezone || "UTC");
  const key = `${date}:${hash}`;

  // Keep the usage ledger in node-server/data alongside the exemption list.
  const filePath = getLedgerPath();

  let release;
  const previous = writeQueue;
  writeQueue = new Promise(resolve => { release = resolve; });
  await previous;
  try {
    const ledger = await readLedger(filePath);
    const used = Number.isInteger(ledger[key]) ? ledger[key] : 0;
    const limit = Number(settings.dailyPromptLimit);
    if (used >= limit) {
      return { allowed: false, reason: "DAILY_LIMIT_REACHED", limit, used, remaining: 0, date };
    }
    ledger[key] = used + 1;
    await writeLedger(filePath, ledger);
    return { allowed: true, limit, used: used + 1, remaining: limit - used - 1, date };
  } finally {
    release();
  }
}
