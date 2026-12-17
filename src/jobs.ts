import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { config } from "./config.js";
export type Job = {
  id: string; packageName: string; amountSol: string; telegramUserId: number; sourceWallet: string; treasuryWallet: string;
  signature: string; slot: number; blockTime: number | null; status: "FUNDED_VERIFIED"; createdAt: string;
};
const filePath = join(config.DATA_DIR, "rep-amm-jobs.json");
let queue: Promise<void> = Promise.resolve();
async function readJobs(): Promise<Job[]> {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Job store has invalid format");
    return parsed as Job[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}
async function writeJobs(jobs: Job[]): Promise<void> {
  await mkdir(config.DATA_DIR, { recursive: true });
  const temp = filePath + ".tmp";
  await writeFile(temp, JSON.stringify(jobs, null, 2), { encoding: "utf8", mode: 0o600 });
  await rename(temp, filePath);
}
export async function listJobs(telegramUserId: number): Promise<Job[]> {
  const jobs = await readJobs();
  return jobs.filter(job => job.telegramUserId === telegramUserId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function addVerifiedJob(job: Job): Promise<void> {
  const operation = queue.then(async () => {
    const jobs = await readJobs();
    if (jobs.some(existing => existing.signature === job.signature)) throw new Error("This transaction signature has already been used for a REP package job.");
    jobs.push(job);
    await writeJobs(jobs);
  });
  queue = operation.catch(() => undefined);
  await operation;
}
