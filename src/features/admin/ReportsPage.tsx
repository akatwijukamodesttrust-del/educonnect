import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import '../auth/auth.css';
import '../messaging/messaging.css';
import { useIsAdmin } from './useIsAdmin';

type Report = {
  report_id: number;
  message_id: number;
  conversation_id: string;
  body: string;
  sender_email: string;
  reporter_email: string;
  reason: string;
  reported_at: string;
};

export function ReportsPage() {
  const isAdmin = useIsAdmin();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: rpcError } = await supabase.rpc('list_open_message_reports');
    setLoading(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setError(null);
    setReports((data as Report[] | null) ?? []);
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  async function review(reportId: number, action: 'dismiss' | 'hide') {
    setBusyId(reportId);
    const { error: rpcError } = await supabase.rpc('review_message_report', {
      p_report: reportId,
      p_action: action,
    });
    setBusyId(null);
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
        <h1>Reported messages</h1>
        <p className="field-note">Hide a message to remove it for everyone. Dismiss it to keep it visible.</p>

        {error && <p className="auth-error" role="alert">{error}</p>}
        {loading && <p className="field-note">Loading reports...</p>}
        {!loading && reports.length === 0 && <p className="field-note">No open reports.</p>}

        {reports.map((r) => {
          const busy = busyId === r.report_id;
          return (
            <section className="role-section" key={r.report_id}>
              <p><strong>Message:</strong> {r.body}</p>
              <p><strong>Sender:</strong> {r.sender_email}</p>
              <p><strong>Reported by:</strong> {r.reporter_email}</p>
              <p><strong>Reason:</strong> {r.reason}</p>
              <p className="field-note">Reported {new Date(r.reported_at).toLocaleString()}</p>
              <div className="step-actions">
                <button type="button" disabled={busy} onClick={() => review(r.report_id, 'hide')}>
                  Hide message
                </button>
                <button type="button" className="secondary-button" disabled={busy} onClick={() => review(r.report_id, 'dismiss')}>
                  Dismiss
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