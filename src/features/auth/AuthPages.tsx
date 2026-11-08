import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from './AuthContext';
import { DashboardLinks } from './DashboardLinks';
import './auth.css';

const credentialsSchema = z.object({
  email: z.email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export function LoginPage() {
  const { session, signIn, signInWithGoogle } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (session) return <Navigate to={from} replace />;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const parsed = credentialsSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    setSubmitting(true);
    try {
      await signIn(parsed.data.email, parsed.data.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Log in to EDUCONNECT</h1>
        <form onSubmit={handleSubmit} noValidate>
          <label>
            Email
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <p className="auth-switch"><Link to="/forgot-password">Forgot password?</Link></p>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Logging in...' : 'Log in'}
          </button>
        </form>

        <div className="auth-divider"><span>or</span></div>
        <button type="button" className="google-button" onClick={handleGoogle}>
          Continue with Google
        </button>

        <p className="auth-switch">
          New to EDUCONNECT? <Link to="/register">Create an account</Link>
        </p>
        <p className="auth-switch">
          <Link to="/">Back to homepage</Link>
        </p>
      </div>
    </main>
  );
}

export function RegisterPage() {
  const { session, signUp, signInWithGoogle } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (session) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const parsed = credentialsSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUp(parsed.data.email, parsed.data.password);
      if (result.needsVerification) setSentTo(parsed.data.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    }
  }

  if (sentTo) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h1>Check your email</h1>
          <p>We sent a verification link to <strong>{sentTo}</strong>. Open it to activate your account, then log in.</p>
          <p className="auth-switch"><Link to="/login">Go to log in</Link></p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Join EDUCONNECT</h1>
        <form onSubmit={handleSubmit} noValidate>
          <label>
            Email
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password (at least 8 characters)
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <div className="auth-divider"><span>or</span></div>
        <button type="button" className="google-button" onClick={handleGoogle}>
          Continue with Google
        </button>

        <p className="auth-switch">
          Already registered? <Link to="/login">Log in</Link>
        </p>
      </div>
    </main>
  );
}

export function DashboardPage() {
  const { user, signOut } = useAuth();
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setError(null);
    try {
      await signOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Your dashboard</h1>
        <p>Signed in as <strong>{user?.email}</strong></p>
        <DashboardLinks />
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="button" onClick={handleSignOut}>Sign out</button>
        <p className="auth-switch"><Link to="/">Back to homepage</Link></p>
      </div>
    </main>
  );
}