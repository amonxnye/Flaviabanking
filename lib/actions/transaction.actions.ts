import "server-only";

// Server-only (not "use server"): callers check the session and account owner.
// Transfers are recorded by transferFunds in ./transfer.actions.ts.

import { adminDb, COLLECTIONS, toDocs } from "../firebase/admin";
import { parseStringify } from "../utils";

export const getTransactionsByAccountId = async ({ accountId }: getTransactionsByAccountIdProps) => {
  try {
    const col = adminDb().collection(COLLECTIONS.transactions);

    const [sent, received] = await Promise.all([
      col.where('senderBankId', '==', accountId).get(),
      col.where('receiverBankId', '==', accountId).get(),
    ]);

    const documents = [...toDocs(sent), ...toDocs(received)];

    return parseStringify({ total: documents.length, documents });
  } catch (error) {
    console.log(error);
  }
}
