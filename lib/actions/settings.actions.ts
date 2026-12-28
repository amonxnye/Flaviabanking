'use server';

import { z } from "zod";
import { adminAuth, adminDb, COLLECTIONS, toDoc, toDocs } from "../firebase/admin";
import { clearSessionCookie, getSessionUid } from "../session";
import { parseStringify } from "../utils";

// Firestore allows 500 writes per batch; stay under it.
const DELETE_BATCH_SIZE = 400;

const optionalText = (max: number) => z.string().trim().max(max).optional().default('');

const profileUpdateSchema = z.object({
  firstName: z.string().trim().min(2).max(50).regex(/^[a-zA-Z\s'-]+$/),
  lastName: z.string().trim().min(2).max(50).regex(/^[a-zA-Z\s'-]+$/),
  organization: optionalText(100),
  address1: optionalText(100),
  city: optionalText(50),
  state: optionalText(50),
  postalCode: optionalText(20),
});

async function requireSelf(userId: string) {
  const uid = await getSessionUid();
  if (!uid || uid !== userId) {
    throw new Error('Unauthorized');
  }
  return uid;
}

async function listUserAccounts(userId: string) {
  const snap = await adminDb().collection(COLLECTIONS.accounts).where('userId', '==', userId).get();
  return toDocs<{ userId: string }>(snap);
}

async function listAccountTransactions(accountId: string) {
  const col = adminDb().collection(COLLECTIONS.transactions);
  const [sent, received] = await Promise.all([
    col.where('senderBankId', '==', accountId).get(),
    col.where('receiverBankId', '==', accountId).get(),
  ]);
  return { sent: toDocs(sent), received: toDocs(received) };
}

export const updateUserProfile = async (
  userId: string,
  data: {
    firstName: string;
    lastName: string;
    organization?: string;
    address1?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  }
) => {
  try {
    const validated = profileUpdateSchema.parse(data);
    await requireSelf(userId);

    const ref = adminDb().collection(COLLECTIONS.users).doc(userId);
    const existing = await ref.get();
    if (!existing.exists) {
      throw new Error('User not found');
    }

    await ref.update({
      ...validated,
      name: `${validated.firstName} ${validated.lastName}`,
    });

    return parseStringify(toDoc(await ref.get()));
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new Error(`Validation failed: ${error.errors.map(e => e.message).join(', ')}`);
    }
    throw error;
  }
};

export const exportUserData = async (userId: string) => {
  try {
    await requireSelf(userId);

    const profileDoc = toDoc<Record<string, string>>(
      await adminDb().collection(COLLECTIONS.users).doc(userId).get()
    );
    const banks = await listUserAccounts(userId);

    const allTransactions: any[] = [];
    for (const bank of banks) {
      const { sent, received } = await listAccountTransactions(bank.$id);
      allTransactions.push(...sent, ...received);
    }

    const exportData = {
      exportDate: new Date().toISOString(),
      profile: profileDoc ? {
        firstName: profileDoc.firstName,
        lastName: profileDoc.lastName,
        organization: profileDoc.organization,
        email: profileDoc.email,
        address1: profileDoc.address1,
        city: profileDoc.city,
        state: profileDoc.state,
        postalCode: profileDoc.postalCode,
      } : null,
      accounts: banks.map(b => ({ name: (b as any).name, institution: (b as any).institution, currency: (b as any).currency, balance: (b as any).balance })),
      transactions: allTransactions.map(t => ({
        name: t.name,
        amount: t.amount,
        category: t.category,
        channel: t.channel,
        from: t.senderBankId,
        to: t.receiverBankId,
        date: t.$createdAt,
      })),
    };

    return parseStringify(exportData);
  } catch (error) {
    console.error('Error exporting user data:', error);
    throw error;
  }
};

/**
 * Delete the signed-in user's account.
 *
 * Deleted: profile, accounts, the transfers between them, wallet history,
 * and the login. Kept: security audit logs.
 *
 * Order: Firestore in batches, then the login last. If a step fails the user can still sign in and retry; a
 * login left without a profile can finish sign-up again.
 */
export const deleteUserAccount = async (userId: string) => {
  try {
    await requireSelf(userId);

    const db = adminDb();
    const userRef = db.collection(COLLECTIONS.users).doc(userId);
    const accounts = await listUserAccounts(userId);

    // Transfers are always between the user's own accounts, so both
    // directions belong to them.
    // A transfer is listed under both of its accounts; collect each id once.
    const transferIds = new Set<string>();
    const refs: FirebaseFirestore.DocumentReference[] = [];
    for (const account of accounts) {
      const { sent, received } = await listAccountTransactions(account.$id);
      [...sent, ...received].forEach((txn) => transferIds.add(txn.$id));
      refs.push(db.collection(COLLECTIONS.accounts).doc(account.$id));
    }
    transferIds.forEach((id) => refs.push(db.collection(COLLECTIONS.transactions).doc(id)));
    const wallet = await db.collection(COLLECTIONS.walletTransactions).where('userId', '==', userId).get();
    refs.push(...wallet.docs.map((d) => d.ref));
    refs.push(userRef); // profile last, so a partial failure can be retried

    for (let i = 0; i < refs.length; i += DELETE_BATCH_SIZE) {
      const batch = db.batch();
      refs.slice(i, i + DELETE_BATCH_SIZE).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    // The login.
    await adminAuth().deleteUser(userId);

    clearSessionCookie();

    return { success: true };
  } catch (error) {
    console.error('Error deleting account:', error);
    throw error;
  }
};
