export async function paymentsDisabled(): Promise<never> {
  throw new Error("Payments are disabled");
}
