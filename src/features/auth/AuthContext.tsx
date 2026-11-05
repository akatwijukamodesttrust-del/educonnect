import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';

const ACCOUNT_EXISTS_MESSAGE =
  'An account already exists with this email. Please log in instead.';
const WRONG_CREDENTIALS_MESSAGE =
  'Wrong email or password. Check them and try again, or use Forgot password.';

function mapSignInError(message: string): string {
  if (/invalid login credentials/i.test(message)) return WRONG_CREDENTIALS_MESSAGE;
  if (/email not confirmed/i.test(message)) {
    return 'Please verify your email first. Check your inbox for the verification link.';
  }
  return message;
}

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ needsVerification: boolean }>;
  signOut: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw new Error(mapSignInError(error.message));
  };

  const signUp = async (email: string, password: string) => {
    const normalised = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: normalised,
      password,
      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
    });

    if (error) {
      if (/already registered|already exists/i.test(error.message)) {
        throw new Error(ACCOUNT_EXISTS_MESSAGE);
      }
      throw error;
    }

    // Supabase returns a user with no identities when the email is already registered.
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      throw new Error(ACCOUNT_EXISTS_MESSAGE);
    }

    // With email verification on, Supabase returns no session until the address is confirmed.
    return { needsVerification: !data.session };
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });
    if (error) throw error;
  };

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, loading, signIn, signUp, signOut, signInWithGoogle }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}