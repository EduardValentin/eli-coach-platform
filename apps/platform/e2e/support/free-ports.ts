import { createServer, type Server } from "node:net";

function listenOnAFreePort(): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function portOf(server: Server): number {
  const address = server.address();

  if (address === null || typeof address === "string") {
    throw new Error("A listening server reported no port.");
  }

  return address.port;
}

function close(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

export async function reserveFreePorts(count: number): Promise<number[]> {
  // All held open at once, so no two of them can be given the same port.
  const servers = await Promise.all(
    Array.from({ length: count }, listenOnAFreePort),
  );
  const ports = servers.map(portOf);
  await Promise.all(servers.map(close));

  return ports;
}
