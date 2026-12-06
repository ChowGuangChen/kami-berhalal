// File-based store for real surveys: one JSON file per survey in .survey-data/ (gitignored).
// Fine for a demo on one machine. For a hosted version, swap this file for a database (e.g. Supabase).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import type { Survey, SurveyResponse } from "./types";

// The project folder first; if it can't be written to (e.g. a locked OneDrive folder), the computer's temp folder.
const DIRS = [path.join(process.cwd(), ".survey-data"), path.join(os.tmpdir(), "kami-ber-halal-surveys")];

interface Doc {
  survey: Survey;
  ownerTokenHash: string;
  responses: SurveyResponse[];
}

let queue: Promise<unknown> = Promise.resolve();
/** Serialise writes so two answers arriving together don't overwrite each other. */
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}

const file = (id: string, dir = DIRS[0]) => path.join(dir, `${id.replace(/[^a-z0-9]/gi, "")}.json`);
export const newId = (bytes = 6) => randomBytes(bytes).toString("base64url").replace(/[-_]/g, "x");
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function load(id: string): Promise<Doc | null> {
  for (const dir of DIRS) {
    try {
      return JSON.parse(await readFile(file(id, dir), "utf8")) as Doc;
    } catch { /* try the next folder */ }
  }
  return null;
}

async function save(doc: Doc) {
  let last: unknown;
  for (const dir of DIRS) {
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(file(doc.survey.id, dir), JSON.stringify(doc, null, 1));
      return;
    } catch (e) { last = e; }
  }
  throw last;
}

export async function createSurvey(s: Omit<Survey, "id" | "createdAt" | "open">) {
  const survey: Survey = { ...s, id: newId(), createdAt: new Date().toISOString(), open: true };
  const token = newId(18);
  await locked(() => save({ survey, ownerTokenHash: sha(token), responses: [] }));
  return { survey, token };
}

export function ownerOk(doc: Doc, token: string | null) {
  if (!token) return false;
  const a = Buffer.from(sha(token)), b = Buffer.from(doc.ownerTokenHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function update<T>(id: string, fn: (doc: Doc) => T | Promise<T>): Promise<T | null> {
  return locked(async () => {
    const doc = await load(id);
    if (!doc) return null;
    const out = await fn(doc);
    await save(doc);
    return out;
  });
}
