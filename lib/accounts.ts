import "server-only";

// Server-only account loaders. They take a userId and do no session check:
// server actions (lib/actions/account.actions.ts) and the signed AgentStudio
// tool route authenticate first, then call these.

import { adminDb, COLLECTIONS, toDoc, toDocs } from "./firebase/admin";
import { parseStringify } from "./utils";
import { getTransactionsByAccountId } from "./actions/transaction.actions";

// Stored document shape (Firestore `accounts`).
export interface AccountDoc {
  $id: string;
  $createdAt: string;
  userId: string;
  name: string;
  holder?: string;
  institution: string;
  type: string;
  subtype?: string;
  mask?: string;
  currency?: string;
  balance?: number;
}

export const toAccount = (doc: AccountDoc): Account => ({
  id: doc.$id,
  userId: doc.userId,
  name: doc.name,
  holder: doc.holder || "",
  institution: doc.institution,
  type: doc.type,
  subtype: doc.subtype || "",
  mask: doc.mask || "",
  currency: doc.currency || "USD",
  currentBalance: Number(doc.balance) || 0,
  availableBalance: Number(doc.balance) || 0,
  $createdAt: doc.$createdAt,
});

const EMPTY_ACCOUNTS = { data: [], totalBanks: 0, totalCurrentBalance: 0, currency: "USD" };

/** Load an account only if it belongs to `userId`. */
export async function getOwnedAccount(userId: string, accountId: string): Promise<AccountDoc | null> {
  if (!accountId) return null;
  const doc = toDoc<AccountDoc>(await adminDb().collection(COLLECTIONS.accounts).doc(accountId).get());
  return doc && doc.userId === userId ? doc : null;
}

export const loadAccountsForUser = async ({ userId }: getAccountsProps) => {
  try {
    const snap = await adminDb().collection(COLLECTIONS.accounts).where("userId", "==", userId).get();
    const accounts = toDocs<AccountDoc>(snap)
      .map(toAccount)
      .sort((a, b) => (a.$createdAt || "").localeCompare(b.$createdAt || ""));

    // The headline total is in the first account's currency; balances in
    // other currencies are not converted, so they are left out of it.
    const currency = accounts[0]?.currency || "USD";
    const totalCurrentBalance = accounts
      .filter((a) => a.currency === currency)
      .reduce((total, a) => total + a.currentBalance, 0);

    return parseStringify({ data: accounts, totalBanks: accounts.length, totalCurrentBalance, currency });
  } catch (error) {
    console.error("An error occurred while getting the accounts:", error);
    return parseStringify(EMPTY_ACCOUNTS);
  }
};

/** One account plus its transfer history, only if it belongs to userId. */
export const loadAccountForUser = async (userId: string, accountId: string) => {
  try {
    const doc = await getOwnedAccount(userId, accountId);
    if (!doc) return parseStringify({ data: null, transactions: [] });

    const account = toAccount(doc);
    const history = await getTransactionsByAccountId({ accountId: account.id });

    const transactions: Transaction[] = (history?.documents || []).map((t: Transaction) => ({
      id: t.$id,
      name: t.name,
      amount: t.amount,
      date: t.$createdAt,
      paymentChannel: t.channel,
      category: t.category,
      type: t.senderBankId === account.id ? "debit" : "credit",
      // A transfer between the user's own accounts is complete once recorded.
      transferStatus: "processed",
    }));
    transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return parseStringify({ data: account, transactions });
  } catch (error) {
    console.error("An error occurred while getting the account:", error);
    return parseStringify({ data: null, transactions: [] });
  }
};
