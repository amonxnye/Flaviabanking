"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { adminDb, COLLECTIONS, serverTimestamp } from "../firebase/admin";
import { getSessionUid } from "../session";
import { createAuditLog } from "../audit";
import { getPlanForUser } from "../plans";

const transferSchema = z.object({
  idempotencyKey: z.string().uuid("Invalid request. Refresh the page and try again."),
  senderBankId: z.string().min(1, "Choose the account the money leaves from"),
  receiverBankId: z.string().min(1, "Choose the account the money goes to"),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter an amount like 25 or 25.50"),
  name: z.string().trim().min(1, "Add a short note").max(200),
});

export type TransferFundsInput = z.infer<typeof transferSchema>;

/** ok: the transfer is recorded (or was already recorded with this key). */
export type TransferFundsResult =
  | { ok: true; transactionId: string }
  | { ok: false; error: string };

const fail = (error: string): TransferFundsResult => ({ ok: false, error });

interface AccountRow {
  userId: string;
  name: string;
  currency?: string;
  balance?: number;
}

/**
 * Record a transfer between two of the signed-in user's own accounts. Both
 * balances and the ledger entry change in one Firestore transaction, so either
 * everything changes or nothing does. The ledger entry's id is the
 * idempotency key, so a double click or a retry never records it twice.
 * Errors are returned, not thrown: Next.js hides thrown messages in production.
 */
export async function transferFunds(input: TransferFundsInput): Promise<TransferFundsResult> {
  const uid = await getSessionUid();
  if (!uid) return fail("Please sign in again.");

  const parsed = transferSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.errors.map((e) => e.message).join(", "));
  const data = parsed.data;

  const amount = Number(data.amount);
  if (!(amount > 0)) return fail("Amount must be greater than zero.");
  if (data.senderBankId === data.receiverBankId) return fail("Choose two different accounts.");

  const db = adminDb();
  const senderRef = db.collection(COLLECTIONS.accounts).doc(data.senderBankId);
  const receiverRef = db.collection(COLLECTIONS.accounts).doc(data.receiverBankId);
  const txnRef = db.collection(COLLECTIONS.transactions).doc(data.idempotencyKey);

  const existing = await txnRef.get();
  if (existing.exists) {
    return existing.data()?.senderId === uid
      ? { ok: true, transactionId: txnRef.id }
      : fail("Invalid request. Refresh the page and try again.");
  }

  const limitError = await checkMonthlyLimit(uid);
  if (limitError) return fail(limitError);

  try {
    await db.runTransaction(async (tx) => {
      const [senderSnap, receiverSnap, txnSnap] = await Promise.all([
        tx.get(senderRef),
        tx.get(receiverRef),
        tx.get(txnRef),
      ]);
      if (txnSnap.exists) return; // a concurrent click already recorded it

      const sender = senderSnap.data() as AccountRow | undefined;
      const receiver = receiverSnap.data() as AccountRow | undefined;
      if (!sender || sender.userId !== uid || !receiver || receiver.userId !== uid) {
        throw new TransferRejected("Choose two of your own accounts.");
      }
      if ((sender.currency || "USD") !== (receiver.currency || "USD")) {
        throw new TransferRejected("Both accounts must use the same currency.");
      }
      const senderBalance = Number(sender.balance) || 0;
      if (senderBalance < amount) throw new TransferRejected(`Not enough money in ${sender.name}.`);

      tx.update(senderRef, { balance: Math.round((senderBalance - amount) * 100) / 100 });
      tx.update(receiverRef, { balance: Math.round(((Number(receiver.balance) || 0) + amount) * 100) / 100 });
      tx.set(txnRef, {
        channel: "online",
        category: "Transfer",
        name: data.name,
        amount: data.amount,
        senderId: uid,
        receiverId: uid,
        senderBankId: data.senderBankId,
        receiverBankId: data.receiverBankId,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof TransferRejected) return fail(error.message);
    console.error("Failed to record transfer:", error);
    return fail("The transfer could not be recorded. No balance changed. Please try again.");
  }

  await createAuditLog({
    userId: uid,
    action: "transfer.create",
    resourceType: "transaction",
    resourceId: txnRef.id,
    metadata: { amount: data.amount, from: data.senderBankId, to: data.receiverBankId },
  });

  revalidatePath("/");
  revalidatePath("/transaction-history");
  return { ok: true, transactionId: txnRef.id };
}

class TransferRejected extends Error {}

// Only the monthly count is enforced. The plans' per-transfer caps are in USD,
// and accounts hold any currency (UGX by default), so a USD cap would be wrong.
async function checkMonthlyLimit(uid: string): Promise<string | null> {
  const profile = await adminDb().collection(COLLECTIONS.users).doc(uid).get();
  const plan = getPlanForUser(profile.data()?.planTier);

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const sentThisMonth = await adminDb()
    .collection(COLLECTIONS.transactions)
    .where("senderId", "==", uid)
    .where("createdAt", ">=", monthStart)
    .count()
    .get();

  return sentThisMonth.data().count >= plan.limits.maxTransfersPerMonth
    ? `You've reached your plan's limit of ${plan.limits.maxTransfersPerMonth} transfers this month. Upgrade for more.`
    : null;
}
