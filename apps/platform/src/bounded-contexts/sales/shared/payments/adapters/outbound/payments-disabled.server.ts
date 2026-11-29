export async function paymentsDisabled(): Promise<never> {
  throw new Response("Payments are unavailable", { status: 503 });
}
