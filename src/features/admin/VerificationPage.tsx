import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import '../auth/auth.css';
import { useIsAdmin } from './useIsAdmin';

type PendingLink = {
  guardian_id: string;
  guardian_email: string;
  learner_id: string;
  learner_name: string | null;
  requested_at: string;
};

export function VerificationPage() {
  const isAdmin = useIsAdmin();
  const [links, setLinks] = useState<PendingLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: rpcError } = await supabase.rpc('list_pending_guardian_links');
    setLoading(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setError(null);
    setLinks((data as PendingLink[] | null) ?? []);
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  async function respond(link: PendingLink, accept: boolean) {
    const key = `${link.guardian_id}:${link.learner_id}`;
    setBusyKey(key);
    setError(null);
    const { error: rpcError } = await supabase.rpc('respond_guardian_link', {
      p_guardian_id: link.guardian_id,
      p_learner_id: link.learner_id,
      p_accept: accept,
    });
    setBusyKey(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    await load();
  }

  if (isAdmin === null) return <p className="auth-loading">Checking access...</p>;

  if (!isAdmin) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <h1>Not authorised</h1>
          <p>This page is for administrators only.</p>
          <p className="auth-switch"><Link to="/dashboard">Back to dashboard</Link></p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card wide-card">
        <h1>Guardian link requests</h1>
        <p className="field-note">Confirm a link only after you have checked the parent and learner relationship.</p>

        {error && <p className="auth-error" role="alert">{error}</p>}
        {loading && <p className="field-note">Loading requests...</p>}
        {!loading && links.length === 0 && <p className="field-note">No pending requests.</p>}

        {links.map((link) => {
          const key = `${link.guardian_id}:${link.learner_id}`;
          const busy = busyKey === key;
          return (
            <section className="role-section" key={key}>
              <p>
                <strong>Parent:</strong> {link.guardian_email}
              </p>
              <p>
                <strong>Learner:</strong> {link.learner_name ?? 'Name not set'}
              </p>
              <p className="field-note">Requested {new Date(link.requested_at).toLocaleString()}</p>
              <div className="step-actions">
                <button type="button" disabled={busy} onClick={() => respond(link, true)}>
                  Confirm
                </button>
                <button type="button" className="secondary-button" disabled={busy} onClick={() => respond(link, false)}>
                  Reject
                </button>
              </div>
            </section>
          );
        })}

        <p className="auth-switch"><Link to="/dashboard">Back to dashboard</Link></p>
      </div>
    </main>
  );
}