import "server-only";

import { adminDb, COLLECTIONS } from "./firebase/admin";

/** Transfers the user started since the first day of this month (UTC). */
export async function countTransfersThisMonth(uid: string): Promise<number> {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const snap = await adminDb()
    .collection(COLLECTIONS.transactions)
    .where("senderId", "==", uid)
    .where("createdAt", ">=", monthStart)
    .count()
    .get();
  return snap.data().count;
}

export interface SetupProgress {
  accountCount: number;
  collectedPayment: boolean;
  recordedTransfer: boolean;
}

/**
 * The first-value steps a new user can take on their own. Each step is read
 * from real data, so the checklist on Home can never claim a step that did
 * not happen. Callers must authenticate the user first.
 */
export async function getSetupProgress(uid: string, accountCount: number): Promise<SetupProgress> {
  const db = adminDb();
  try {
    const [collected, sent] = await Promise.all([
      db.collection(COLLECTIONS.walletTransactions)
        .where("userId", "==", uid)
        .where("status", "==", "Success")
        .limit(1)
        .get(),
      db.collection(COLLECTIONS.transactions).where("senderId", "==", uid).limit(1).get(),
    ]);
    return { accountCount, collectedPayment: !collected.empty, recordedTransfer: !sent.empty };
  } catch (error) {
    console.error("Failed to load setup progress:", error);
    // Unknown is shown as "not done yet": the user still sees a next step.
    return { accountCount, collectedPayment: false, recordedTransfer: false };
  }
}
