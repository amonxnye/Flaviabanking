"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { adminDb, COLLECTIONS, serverTimestamp, toDoc } from "../firebase/admin";
import { getSessionUid } from "../session";
import { parseStringify } from "../utils";
import { createAuditLog } from "../audit";
import { checkBankLimit, type PlanTier } from "../plans";
import { getOwnedAccount, loadAccountForUser, loadAccountsForUser } from "../accounts";

/**
 * Manually managed financial-institution accounts (Firestore `accounts`).
 * Every action resolves the user from the session cookie and only ever
 * touches documents whose userId matches it.
 */

const ACCOUNT_TYPES = ["depository", "credit", "loan", "investment", "other"] as const;

const accountSchema = z.object({
  name: z.string().trim().min(2, "Account name is too short").max(60),
  // Empty = the user's own account; otherwise the client it is managed for.
  holder: z.string().trim().max(80).optional().default(""),
  institution: z.string().trim().min(2, "Institution name is too short").max(80),
  type: z.enum(ACCOUNT_TYPES),
  subtype: z.string().trim().max(40).optional().default(""),
  mask: z
    .string()
    .trim()
    .regex(/^\d{0,4}$/, "Enter the last 4 digits only")
    .optional()
    .default(""),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code (e.g. UGX)"),
  balance: z.number({ invalid_type_error: "Enter a valid balance" }).finite(),
});

export type AccountInput = z.input<typeof accountSchema>;

const accountsRef = () => adminDb().collection(COLLECTIONS.accounts);

// Write actions return { error } instead of throwing: Next.js hides thrown
// messages in production, so the user would not see why it failed.
type WriteResult = { id: string; error?: never } | { success: true; error?: never } | { error: string };

// Server actions are public endpoints: always take the user from the session.
export const getAccounts = async ({ userId }: getAccountsProps) => {
  const uid = await getSessionUid();
  if (!uid || uid !== userId) {
    return parseStringify({ data: [], totalBanks: 0, totalCurrentBalance: 0, currency: "USD" });
  }
  return loadAccountsForUser({ userId: uid });
};

/** One account plus its transfer history. Only the owner can read it. */
export const getAccount = async ({ accountId }: getAccountProps) => {
  const uid = await getSessionUid();
  if (!uid) return parseStringify({ data: null, transactions: [] });
  return loadAccountForUser(uid, accountId);
};

export const createAccount = async (input: AccountInput): Promise<WriteResult> => {
  const uid = await getSessionUid();
  if (!uid) return { error: "Please sign in again." };
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.errors.map((e) => e.message).join(", ") };

  const existing = await accountsRef().where("userId", "==", uid).count().get();
  const user = toDoc<{ planTier?: PlanTier }>(await adminDb().collection(COLLECTIONS.users).doc(uid).get());
  const limit = checkBankLimit(existing.data().count, user?.planTier || "free");
  if (!limit.allowed) return { error: limit.message || "Your plan's account limit is reached." };

  const ref = await accountsRef().add({ ...parsed.data, userId: uid, createdAt: serverTimestamp() });

  await createAuditLog({ userId: uid, action: "bank.connect", resourceType: "account", resourceId: ref.id });
  revalidatePath("/");
  revalidatePath("/my-banks");

  return parseStringify({ id: ref.id });
};

export const updateAccount = async (accountId: string, input: AccountInput): Promise<WriteResult> => {
  const uid = await getSessionUid();
  if (!uid) return { error: "Please sign in again." };
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.errors.map((e) => e.message).join(", ") };

  const doc = await getOwnedAccount(uid, accountId);
  if (!doc) return { error: "Account not found." };

  await accountsRef().doc(accountId).update(parsed.data);

  await createAuditLog({ userId: uid, action: "settings.update", resourceType: "account", resourceId: accountId });
  revalidatePath("/");
  revalidatePath("/my-banks");

  return parseStringify({ id: accountId });
};

export const deleteAccount = async (accountId: string): Promise<WriteResult> => {
  const uid = await getSessionUid();
  if (!uid) return { error: "Please sign in again." };
  const doc = await getOwnedAccount(uid, accountId);
  if (!doc) return { error: "Account not found." };

  await accountsRef().doc(accountId).delete();

  await createAuditLog({ userId: uid, action: "bank.unlink", resourceType: "account", resourceId: accountId });
  revalidatePath("/");
  revalidatePath("/my-banks");

  return { success: true as const };
};
