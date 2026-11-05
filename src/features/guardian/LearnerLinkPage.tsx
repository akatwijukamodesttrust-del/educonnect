import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import '../auth/auth.css';

type CodeResult = { link_code: string; link_expires_at: string };

export function LearnerLinkPage() {
  const [result, setResult] = useState<CodeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setError(null);
    setLoading(true);
    const { data, error: rpcError } = await supabase.rpc('create_guardian_link_code');
    setLoading(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setResult(((data as CodeResult[] | null) ?? [])[0] ?? null);
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Link a parent or guardian</h1>
        <p className="field-note">
          Generate a code and give it to your parent or guardian. They enter it on their account to
          request a link. An administrator reviews the request before the link takes effect.
        </p>

        {result ? (
          <div className="code-box">
            <span className="field-note">Your code</span>
            <strong className="link-code">{result.link_code}</strong>
            <span className="field-note">
              Valid until {new Date(result.link_expires_at).toLocaleString()}. Works once.
            </span>
          </div>
        ) : null}

        {error && <p className="auth-error" role="alert">{error}</p>}

        <button type="button" onClick={generate} disabled={loading}>
          {loading ? 'Generating...' : result ? 'Generate a new code' : 'Generate code'}
        </button>
        <p className="field-note">Generating a new code cancels any earlier unused code.</p>

        <p className="auth-switch">
          <Link to="/dashboard">Back to dashboard</Link>
        </p>
      </div>
    </main>
  );
}