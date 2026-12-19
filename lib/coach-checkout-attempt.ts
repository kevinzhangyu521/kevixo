export class PaddleCheckoutRejectedBeforeCreate extends Error {}

export type CheckoutAttempt = { attemptId: string; transactionId: string | null; createdAt?: string };
type ProviderTransaction = { id: string; status: string; subscriptionId: string | null };

export type CheckoutDependencies = {
  claim: () => Promise<{ attempt: CheckoutAttempt; created: boolean }>;
  createTransaction: (attempt: CheckoutAttempt) => Promise<ProviderTransaction>;
  persistTransaction: (attempt: CheckoutAttempt, id: string) => Promise<void>;
  recoverTransaction: (attempt: CheckoutAttempt) => Promise<string | null>;
  getTransaction: (id: string, attempt: CheckoutAttempt) => Promise<ProviderTransaction>;
  release: (attempt: CheckoutAttempt) => Promise<void>;
  releaseRejectedCreate: (attempt: CheckoutAttempt) => Promise<void>;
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
    try {
      transaction = await deps.createTransaction(attempt);
    } catch (error) {
      if (!(error instanceof PaddleCheckoutRejectedBeforeCreate)) throw error;
      await deps.releaseRejectedCreate(attempt);
      return { kind: "retry" };
    }
    await deps.persistTransaction(attempt, transaction.id);
    attempt = { ...attempt, transactionId: transaction.id };
  } else {
    const id = attempt.transactionId ?? await deps.recoverTransaction(attempt);
    if (!id) return { kind: "wait" };
    // A list result identifies the record, never its current payment state.
    transaction = await deps.getTransaction(id, attempt);
    if (transaction.id !== id) throw new Error("Checkout transaction mismatch.");
    if (!attempt.transactionId) {
      await deps.persistTransaction(attempt, id);
      attempt = { ...attempt, transactionId: id };
    }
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
