import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import '../auth/auth.css';

export function ParentLinkPage() {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmed = code.trim();
    if (!/^[0-9]{6}$/.test(trimmed)) {
      setError('Enter the 6-digit code from your child\u2019s account.');
      return;
    }

    setSubmitting(true);
    const { data, error: rpcError } = await supabase.rpc('request_guardian_link', {
      p_code: trimmed,
    });
    setSubmitting(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    if (data === 'ok') {
      setSent(true);
      return;
    }

    if (data === 'locked') {
      setError('Too many incorrect codes. Please wait an hour and try again.');
      return;
    }

    if (data === 'invalid') {
      setError('That code is invalid or has expired. Ask your child to generate a new one.');
      return;
    }

    setError('Something went wrong. Please try again.');
  }

  if (sent) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h1>Request sent</h1>
          <p>
            An administrator will review your request. You will be able to connect with your
            child once it is confirmed.
          </p>
          <p className="auth-switch"><Link to="/dashboard">Back to dashboard</Link></p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Link my child</h1>
        <p className="field-note">
          Enter the 6-digit code your child generated. It works once and expires after 24 hours.
        </p>
        <form onSubmit={handleSubmit} noValidate>
          <label>
            Link code
            <input
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Sending...' : 'Send link request'}
          </button>
        </form>
        <p className="auth-switch">
          <Link to="/dashboard">Back to dashboard</Link>
        </p>
      </div>
    </main>
  );
}