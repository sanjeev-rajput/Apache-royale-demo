import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SERVICE_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIRECTORY = path.resolve(SERVICE_DIRECTORY, "../../data");
const DEFAULT_FILE = path.join(DATA_DIRECTORY, "anonymous-usage-exemptions.json");

function getExemptionsFilePath() {
  return process.env.ANONYMOUS_USAGE_EXEMPTIONS_FILE
    ? path.resolve(process.env.ANONYMOUS_USAGE_EXEMPTIONS_FILE)
    : DEFAULT_FILE;
}

function normalizeId(value) {
  const id = String(value || "").trim();
  return /^[A-Za-z0-9_-]{20,80}$/.test(id) ? id : "";
}

async function readExemptions() {
  const filePath = getExemptionsFilePath();
  try {
    const parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !Array.isArray(parsed.exemptIds)) {
      throw new Error("Invalid anonymous usage exemptions file: expected an object with an exemptIds array.");
    }
    return parsed.exemptIds.map(normalizeId).filter(Boolean);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const initial = { exemptIds: [] };
    try {
      await fs.writeFile(filePath, JSON.stringify(initial, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
    } catch (writeError) {
      if (writeError.code !== "EEXIST") throw writeError;
    }
    return [];
  }
}

async function writeExemptions(exemptIds) {
  const filePath = getExemptionsFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(temporaryPath, JSON.stringify({ exemptIds }, null, 2) + "\n", "utf8");
  await fs.rename(temporaryPath, filePath);
}

export async function listAnonymousUsageExemptions() {
  return readExemptions();
}

export async function isAnonymousIdExempt(anonymousId) {
  const id = normalizeId(anonymousId);
  if (!id) return false;
  const exemptIds = await readExemptions();
  return exemptIds.includes(id);
}

export async function grantAnonymousUsageExemption(anonymousId) {
  const id = normalizeId(anonymousId);
  if (!id) throw new Error("A valid anonymous ID is required.");
  const exemptIds = await readExemptions();
  if (!exemptIds.includes(id)) {
    exemptIds.push(id);
    await writeExemptions(exemptIds);
  }
  return exemptIds;
}

export async function revokeAnonymousUsageExemption(anonymousId) {
  const id = normalizeId(anonymousId);
  if (!id) throw new Error("A valid anonymous ID is required.");
  const exemptIds = await readExemptions();
  const updated = exemptIds.filter(value => value !== id);
  if (updated.length !== exemptIds.length) await writeExemptions(updated);
  return updated;
}
