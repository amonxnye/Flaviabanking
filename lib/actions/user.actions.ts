'use server';

import { parseStringify } from "../utils";
import { createAuditLog } from "../audit";
import { adminAuth, adminDb, COLLECTIONS, serverTimestamp, toDoc } from "../firebase/admin";
import { clearSessionCookie, createSessionCookie, getSessionUid } from "../session";

// User profile documents live at users/{uid}, so a profile's $id is the
// Firebase Auth uid. `userId` is stored too for backwards-compatible reads.
// Not exported: as a server action it would let anyone read any profile.
const getUserInfo = async ({ userId }: getUserInfoProps) => {
  try {
    const snap = await adminDb().collection(COLLECTIONS.users).doc(userId).get();
    const user = toDoc(snap);
    return user ? parseStringify(user) : null;
  } catch (error) {
    console.log(error)
    return null;
  }
}

/**
 * Called after the browser signed in with Firebase Auth. Verifies the ID token,
 * checks a profile exists, then stores an httpOnly session cookie.
 * Errors are returned, not thrown: Next.js masks thrown Server Action messages
 * in production, which would hide the real cause from the user.
 */
export const signIn = async ({ idToken }: signInProps) => {
  try {
    const uid = (await adminAuth().verifyIdToken(idToken)).uid;

    const user = await getUserInfo({ userId: uid });
    if (!user) {
      return { error: 'Your sign-up was not finished. Go to Sign up and use the same email and password to finish it.' };
    }

    await createSessionCookie(idToken);
    await createAuditLog({ userId: uid, action: 'user.login' });

    return parseStringify(user);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid email or password';
    return { error: message };
  }
}

/**
 * Google (or any Firebase provider) sign-in: the browser already authenticated,
 * so a missing profile is created from the token's name and email instead of
 * sending the user through the sign-up form.
 */
export const signInWithProvider = async ({ idToken }: signInProps) => {
  try {
    const decoded = await adminAuth().verifyIdToken(idToken);
    const uid = decoded.uid;

    let user = await getUserInfo({ userId: uid });
    if (!user) {
      const displayName = (decoded.name as string | undefined)?.trim() || decoded.email?.split('@')[0] || 'User';
      const [firstName, ...rest] = displayName.split(/\s+/);
      const profile = {
        email: decoded.email || '',
        firstName,
        lastName: rest.join(' ') || '',
        organization: '',
        userId: uid,
        name: displayName,
      };
      await adminDb().collection(COLLECTIONS.users).doc(uid).set({ ...profile, createdAt: serverTimestamp() });
      await createAuditLog({ userId: uid, action: 'user.signup' });
      user = parseStringify({ $id: uid, ...profile });
    }

    await createSessionCookie(idToken);
    await createAuditLog({ userId: uid, action: 'user.login' });

    return user;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Sign-in failed';
    return { error: message };
  }
}

/**
 * Called after the browser created (or, to finish an earlier attempt, signed
 * in to) the Firebase Auth user. Creates the profile document, then starts the
 * session. If anything fails before the profile is written, the auth user is
 * removed so the email can be retried. An auth user that already has a profile
 * is never removed.
 */
export const signUp = async ({ idToken, ...userData }: CompleteSignUpParams) => {
  const { email, firstName, lastName } = userData;
  let uid: string | undefined;
  let rollbackAuthUser = false;

  try {
    const decoded = await adminAuth().verifyIdToken(idToken);
    uid = decoded.uid;
    if (decoded.email?.toLowerCase() !== email.toLowerCase()) {
      throw new Error('Email does not match the signed-in account');
    }

    if (await getUserInfo({ userId: uid })) {
      return { error: 'An account with this email already exists. Please sign in.' };
    }
    rollbackAuthUser = true;

    // Only these fields are stored: a direct call to this action could send
    // others (for example planTier), and none may reach the profile.
    const profile = {
      email,
      firstName,
      lastName,
      organization: userData.organization?.trim() || '',
      userId: uid,
      name: `${firstName} ${lastName}`,
    };

    await adminDb().collection(COLLECTIONS.users).doc(uid).set({
      ...profile,
      createdAt: serverTimestamp(),
    });
    rollbackAuthUser = false;

    await createSessionCookie(idToken);
    await createAuditLog({ userId: uid, action: 'user.signup' });

    return parseStringify({ $id: uid, ...profile });
  } catch (error) {
    if (uid && rollbackAuthUser) {
      await adminAuth().deleteUser(uid).catch((e) => console.error('Rollback of auth user failed:', e));
    }
    const message = error instanceof Error ? error.message : 'Failed to create account';
    return { error: message };
  }
}

export async function getLoggedInUser() {
  try {
    const uid = await getSessionUid();
    if (!uid) return null;

    return await getUserInfo({ userId: uid });
  } catch (error) {
    console.log(error)
    return null;
  }
}

export const logoutAccount = async () => {
  try {
    const uid = await getSessionUid();
    if (uid) {
      await createAuditLog({ userId: uid, action: 'user.logout' });
      await adminAuth().revokeRefreshTokens(uid);
    }
    return true;
  } catch (error) {
    return true;
  } finally {
    clearSessionCookie();
  }
}
