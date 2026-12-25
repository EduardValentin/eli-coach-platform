import { createServer, type Server } from "node:net";

import { describe, expect, it } from "vitest";

import { reserveFreePorts } from "./free-ports";

function listen(port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

async function listenOnce(port: number): Promise<void> {
  await closeServer(await listen(port));
}

async function holdAPort() {
  const server = await listen(0);
  const address = server.address();

  if (address === null || typeof address === "string") {
    throw new Error("The held server has no port.");
  }

  return { port: address.port, close: () => closeServer(server) };
}

describe("reserveFreePorts", () => {
  it("returns as many distinct ports as asked, each bindable afterwards", async () => {
    // act
    const ports = await reserveFreePorts(3);

    // assert
    expect(new Set(ports).size).toBe(3);

    for (const port of ports) {
      await expect(listenOnce(port)).resolves.toBeUndefined();
    }
  });

  it("skips a port that is already listening", async () => {
    // arrange
    const busy = await holdAPort();

    // act
    const ports = await reserveFreePorts(5);

    // assert
    expect(ports).not.toContain(busy.port);
    await busy.close();
  });
});
