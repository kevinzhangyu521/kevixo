export type CheckoutAttempt = { attemptId: string; transactionId: string | null };
type ProviderTransaction = { id: string; status: string; subscriptionId: string | null };

export type CheckoutDependencies = {
  claim: () => Promise<{ attempt: CheckoutAttempt; created: boolean }>;
  createTransaction: (attempt: CheckoutAttempt) => Promise<ProviderTransaction>;
  persistTransaction: (attempt: CheckoutAttempt, id: string) => Promise<void>;
  getTransaction: (id: string, attempt: CheckoutAttempt) => Promise<ProviderTransaction>;
  release: (attempt: CheckoutAttempt) => Promise<void>;
  hasSyncedTerminalSubscription: (id: string) => Promise<boolean>;
};

export async function resolveCoachCheckoutTransaction(deps: CheckoutDependencies): Promise<
  { kind: "open"; id: string } | { kind: "wait" } | { kind: "retry" }
> {
  const claimed = await deps.claim();
  let attempt = claimed.attempt;
  let transaction: ProviderTransaction;
  if (claimed.created) {
    // Do not retry this POST on an ambiguous result. Only a confirmed provider
    // record can recover a reservation; an elapsed timer is not evidence.
    transaction = await deps.createTransaction(attempt);
    await deps.persistTransaction(attempt, transaction.id);
    attempt = { ...attempt, transactionId: transaction.id };
  } else {
    if (!attempt.transactionId) return { kind: "wait" };
    transaction = await deps.getTransaction(attempt.transactionId, attempt);
    if (transaction.id !== attempt.transactionId) throw new Error("Checkout transaction mismatch.");
  }

  if (transaction.status === "draft" || transaction.status === "ready") {
    return { kind: "open", id: transaction.id };
  }
  if (transaction.status === "canceled" ||
      (transaction.status === "completed" && transaction.subscriptionId &&
       await deps.hasSyncedTerminalSubscription(transaction.subscriptionId))) {
    await deps.release(attempt);
    return { kind: "retry" };
  }
  // paid, completed without authoritative sync, billed/past_due and unknown
  // states cannot create a replacement or grant rights.
  return { kind: "wait" };
}
