import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import type { ClerkClient } from "@clerk/backend";
import type pg from "pg";

import { insertAccount } from "../support/account-records";
import { recordCreatedEmail } from "../support/clerk-users";
import { resolveRunId, runEmailPrefix } from "../support/run-id";

export class ParityFailure extends Error {}

export type ParityRunRecord<Extra> = {
  runId: string;
  coachAuthSubjectId: string | null;
} & Extra;

type ScriptIdentity = {
  name: string;
  emailInfix: string;
  missingEnvSuffix: string;
};

export class ParityRun<Extra extends object> {
  constructor(
    readonly file: string,
    private readonly runRecord: ParityRunRecord<Extra>,
    private readonly emailInfix: string,
  ) {}

  get record(): Readonly<ParityRunRecord<Extra>> {
    return this.runRecord;
  }

  mintEmail(): string {
    const email = `${runEmailPrefix(this.runRecord.runId)}${this.emailInfix}-${randomUUID().slice(0, 8)}+clerk_test@evoa.fit`;
    recordCreatedEmail(email, this.runRecord.runId);

    return email;
  }

  async provisionCoach(
    clerk: ClerkClient,
    pool: pg.Pool,
  ): Promise<{ email: string; authSubjectId: string }> {
    const email = this.mintEmail();
    const coach = await clerk.users.createUser({ emailAddress: [email] });

    this.runRecord.coachAuthSubjectId = coach.id;
    this.save();
    await insertAccount(pool, coach.id, "COACH");

    return { email, authSubjectId: coach.id };
  }

  update(change: Partial<Extra>): void {
    Object.assign(this.runRecord, change);
    this.save();
  }

  removeFolder(): void {
    rmSync(dirname(this.file), { recursive: true, force: true });
  }

  save(): void {
    writeFileSync(this.file, `${JSON.stringify(this.runRecord, null, 2)}\n`);
  }
}

export class ParityScript {
  constructor(private readonly identity: ScriptIdentity) {}

  get logPrefix(): string {
    return `[${this.identity.name}]`;
  }

  log(message: string): void {
    process.stderr.write(`${this.logPrefix} ${message}\n`);
  }

  requireEnv(name: string): string {
    const value = process.env[name];

    if (!value) {
      throw new ParityFailure(
        `${name} is not set${this.identity.missingEnvSuffix}`,
      );
    }

    return value;
  }

  createRun<Extra extends object>(
    file: string,
    extra: (runId: string) => Extra,
  ): ParityRun<Extra> {
    mkdirSync(dirname(file), { recursive: true });
    const runId = resolveRunId();
    const run = new ParityRun<Extra>(
      file,
      { runId, coachAuthSubjectId: null, ...extra(runId) },
      this.identity.emailInfix,
    );
    run.save();

    return run;
  }

  readRun<Extra extends object>(file: string): ParityRun<Extra> {
    return new ParityRun<Extra>(
      file,
      JSON.parse(readFileSync(file, "utf8")) as ParityRunRecord<Extra>,
      this.identity.emailInfix,
    );
  }

  async run(
    actions: Record<string, () => Promise<void>>,
    usage: string,
  ): Promise<void> {
    // The e2e support modules report cleanup through console.log, and stdout
    // is reserved for each script's hand-off line.
    console.log = (...parts: unknown[]) => console.error(...parts);

    const action = actions[process.argv[2] ?? ""];

    if (!action) {
      this.log(usage);
      process.exit(2);
    }

    try {
      await action();
    } catch (error) {
      this.log(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  }
}
