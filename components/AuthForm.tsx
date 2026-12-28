'use client';

import Link from 'next/link'
import React, { useState } from 'react'

import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import CustomInput from './CustomInput';
import { authFormSchema } from '@/lib/utils';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { signIn, signInWithProvider, signUp } from '@/lib/actions/user.actions';
import Logo from './Logo';
import { getFirebaseAuth } from '@/lib/firebase/client';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';

// Firebase Auth error codes → messages a customer can act on.
const friendlyAuthError = (error: unknown): string => {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-email':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'This sign-in method is not enabled for this app yet.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorised for Google sign-in yet.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.';
    default:
      return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
  }
};

const AuthForm = ({ type }: { type: string }) => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [resetNotice, setResetNotice] = useState('');

  const formSchema = authFormSchema(type);

    // 1. Define your form.
    const form = useForm<z.infer<typeof formSchema>>({
      resolver: zodResolver(formSchema),
      defaultValues: {
        email: "",
        password: ''
      },
    })
   
    // 2. Define a submit handler.
    // Auth happens in the browser with Firebase; the ID token is then exchanged
    // for an httpOnly session cookie by a server action. Once the cookie is set
    // the browser-side Firebase session is no longer needed, so we sign it out.
    const onSubmit = async (data: z.infer<typeof formSchema>) => {
      setIsLoading(true);
      setErrorMessage('');

      try {
        const auth = getFirebaseAuth();

        if(type === 'sign-up') {
          let credential;
          try {
            credential = await createUserWithEmailAndPassword(auth, data.email, data.password);
          } catch (error) {
            // An earlier sign-up may have stopped after the login was created.
            // Sign in with the same password; the server then finishes the
            // profile, or says the account already exists.
            if ((error as { code?: string })?.code !== 'auth/email-already-in-use') throw error;
            credential = await signInWithEmailAndPassword(auth, data.email, data.password).catch(() => {
              throw error;
            });
          }
          const idToken = await credential.user.getIdToken();

          const userData = {
            firstName: data.firstName!,
            lastName: data.lastName!,
            organization: data.organization || '',
            email: data.email,
            idToken,
          }

          const newUser = await signUp(userData);
          await signOut(auth);

          if (newUser?.error) {
            setErrorMessage(newUser.error);
            return;
          }

          if (newUser) router.push('/')
        }

        if(type === 'sign-in') {
          const credential = await signInWithEmailAndPassword(auth, data.email, data.password);
          const idToken = await credential.user.getIdToken();

          const response = await signIn({ idToken });
          await signOut(auth);

          if (response?.error) {
            setErrorMessage(response.error);
            return;
          }

          if(response) router.push('/')
        }
      } catch (error) {
        setErrorMessage(friendlyAuthError(error));
      } finally {
        setIsLoading(false);
      }
    }

  // Firebase emails a one-time reset link. The reply is the same whether or
  // not the email has an account, so the form cannot be used to find accounts.
  const sendReset = async () => {
    const email = form.getValues('email');
    if (!z.string().email().safeParse(email).success) {
      form.setError('email', { message: 'Enter your email, then press Forgot password' });
      return;
    }
    setErrorMessage('');
    setResetNotice('');
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), email);
    } catch (error) {
      if ((error as { code?: string })?.code !== 'auth/user-not-found') {
        setErrorMessage(friendlyAuthError(error));
        return;
      }
    }
    setResetNotice(`If ${email} has an account, we sent it a link to reset the password. Check your inbox.`);
  };

  const title = type === 'sign-in' ? 'Sign in' : 'Create your account';
  const subtitle = type === 'sign-in'
    ? 'Use the email and password for your Horizon account'
    : 'Free to start. You can add your accounts after this step.';

    // Google: works for both sign-in and sign-up — a first-time Google user
    // gets a profile created from their Google name and email.
    const onGoogle = async () => {
      setIsLoading(true);
      setErrorMessage('');

      try {
        const auth = getFirebaseAuth();
        const credential = await signInWithPopup(auth, new GoogleAuthProvider());
        const idToken = await credential.user.getIdToken();

        const response = await signInWithProvider({ idToken });
        await signOut(auth);

        if (response?.error) {
          setErrorMessage(response.error);
          return;
        }

        router.push('/');
      } catch (error) {
        setErrorMessage(friendlyAuthError(error));
      } finally {
        setIsLoading(false);
      }
    }

  return (
    <section className="auth-form">
      <header className="flex flex-col gap-8">
        <Link href="/" className="w-fit" aria-label="Horizon home">
          <Logo />
        </Link>

        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-medium text-ink">{title}</h1>
          <p className="text-14 text-ink-2">{subtitle}</p>
        </div>
      </header>
      <>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5">
              {type === 'sign-up' && (
                <>
                  <div className="flex gap-4">
                    <CustomInput control={form.control} name='firstName' label="First name" placeholder='Amara' />
                    <CustomInput control={form.control} name='lastName' label="Last name" placeholder='Nakato' />
                  </div>
                  <CustomInput control={form.control} name='organization' label="Business name (optional)" placeholder='Leave empty for a personal account' />
                </>
              )}

              <CustomInput control={form.control} name='email' label="Email" placeholder='name@company.com' />

              <CustomInput control={form.control} name='password' label="Password" placeholder={type === 'sign-in' ? 'Your password' : '8+ characters with A-Z, 0-9 and a symbol'} />

              {type === 'sign-in' && (
                <button type="button" onClick={sendReset} className="form-link -mt-2 self-end">
                  Forgot password?
                </button>
              )}

              {resetNotice && (
                <div className="notice bg-positive-soft text-positive" role="status">
                  {resetNotice}
                </div>
              )}

              {errorMessage && (
                <div className="notice bg-negative-soft text-negative" role="alert">
                  {errorMessage}
                </div>
              )}

              <Button type="submit" disabled={isLoading} className="btn-primary mt-1 w-full">
                {isLoading ? (
                  <>
                    <Loader2 size={16} className="mr-2 animate-spin" aria-hidden="true" />
                    {type === 'sign-in' ? 'Signing in…' : 'Creating account…'}
                  </>
                ) : type === 'sign-in'
                  ? 'Sign in' : 'Create account'}
              </Button>
            </form>
          </Form>

          <div className="flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-gray-200" />
            <span className="text-12 text-ink-3">or</span>
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <Button
            type="button"
            disabled={isLoading}
            onClick={onGoogle}
            className="btn-secondary w-full gap-3"
          >
            <Image src="/icons/google.svg" width={18} height={18} alt="" aria-hidden="true" />
            Continue with Google
          </Button>

          <footer className="flex justify-center gap-1 text-14">
            <p className="text-ink-2">
              {type === 'sign-in'
              ? "No account yet?"
              : "Already have an account?"}
            </p>
            <Link href={type === 'sign-in' ? '/sign-up' : '/sign-in'} className="form-link">
              {type === 'sign-in' ? 'Create one' : 'Sign in'}
            </Link>
          </footer>
      </>
    </section>
  )
}

export default AuthForm
