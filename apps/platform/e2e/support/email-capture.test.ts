import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  EMAIL_CAPTURE_URL,
  forgetEmailsTo,
  refuseEmailsTo,
  startEmailCapture,
  stopEmailCapture,
  subjectsTo,
} from "./email-capture";

let coach = "";
let client = "";
let scenario = 0;

async function sendEmail(to: string, subject: string): Promise<number> {
  const response = await fetch(`${EMAIL_CAPTURE_URL}/emails`, {
    body: JSON.stringify({ to, subject, text: subject }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });

  return response.status;
}

// One capture server for the file: restarting it per test leaves fetch with
// pooled connections to a closed server. Each test gets its own addresses.
describe("forgetEmailsTo", () => {
  beforeAll(async () => {
    await startEmailCapture();
  });

  afterAll(async () => {
    await stopEmailCapture();
  });

  beforeEach(() => {
    scenario += 1;
    coach = `coach-notifications-${scenario}@e2e.invalid`;
    client = `client-${scenario}@e2e.invalid`;
  });

  it("forgets the emails captured for the address", async () => {
    // arrange
    await sendEmail(coach, "New check-in request");

    // act
    await forgetEmailsTo(coach);

    // assert
    expect(await subjectsTo(coach)).toEqual([]);
  });

  it("accepts emails to the address again after it was refused", async () => {
    // arrange
    await refuseEmailsTo(coach);

    // act
    await forgetEmailsTo(coach);

    // assert
    expect(await sendEmail(coach, "Check-in cancelled")).toBe(200);
  });

  it("keeps the emails captured for another address", async () => {
    // arrange
    await sendEmail(client, "Your check-in is booked");
    await sendEmail(coach, "New check-in request");

    // act
    await forgetEmailsTo(coach);

    // assert
    expect(await subjectsTo(client)).toEqual(["Your check-in is booked"]);
  });

  it("keeps refusing another address", async () => {
    // arrange
    await refuseEmailsTo(client);

    // act
    await forgetEmailsTo(coach);

    // assert
    expect(await sendEmail(client, "Your check-in is booked")).toBe(422);
  });

  it.each([
    ["no recipient", `${EMAIL_CAPTURE_URL}/emails`],
    ["an empty recipient", `${EMAIL_CAPTURE_URL}/emails?to=`],
  ])("refuses to forget with %s and keeps every email", async (_name, url) => {
    // arrange
    await sendEmail(client, "Kept");

    // act
    const response = await fetch(url, { method: "DELETE" });

    // assert
    expect(response.status).toBe(400);
    expect(await subjectsTo(client)).toEqual(["Kept"]);
  });
});
