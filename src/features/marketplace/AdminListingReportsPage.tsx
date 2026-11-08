import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import '../auth/auth.css';
import './marketplace.css';

type Report = {
  report_id: number;
  listing_id: string;
  listing_title: string;
  listing_status: string;
  seller_email: string;
  reporter_email: string;
  reason: string;
  reported_at: string;
};

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-UG', { dateStyle: 'medium', timeStyle: 'short' });
}

export function AdminListingReportsPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('list_open_listing_reports');
    setLoading(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setReports((data ?? []) as Report[]);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.rpc('i_am_marketplace_admin').then(({ data }) => {
      if (!active) return;
      const ok = data === true;
      setIsAdmin(ok);
      if (ok) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function review(report: Report, action: 'dismiss' | 'hide') {
    setError(null);
    setNotice(null);

    if (
      action === 'hide' &&
      !window.confirm(`Hide "${report.listing_title}" from the public and close this report?`)
    ) {
      return;
    }

    setBusyId(report.report_id);
    const { error: rpcError } = await supabase.rpc('review_listing_report', {
      p_report: report.report_id,
      p_action: action,
    });
    setBusyId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setNotice(action === 'hide' ? 'Listing hidden and report closed.' : 'Report dismissed.');
    await load();
  }

  if (isAdmin === null) return <p className="auth-loading">Loading...</p>;

  if (!isAdmin) {
    return (
      <main className="auth-page">
        <div className="auth-card market-wide">
          <h1>Listing reports</h1>
          <p className="market-meta">This page is not available for your account.</p>
          <p className="auth-switch"><Link to="/dashboard">Back to dashboard</Link></p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card market-wide">
        <h1>Listing reports</h1>

        <p className="market-meta">
          <Link to="/admin/listings">Go to listings admin</Link>
        </p>

        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="market-meta" role="status">{notice}</p>}
        {loading && <p className="market-meta">Loading...</p>}

        {!loading && reports.length === 0 && !error && (
          <p className="market-meta">There are no open reports.</p>
        )}

        <div className="market-list">
          {reports.map((r) => (
            <article className="market-item" key={r.report_id}>
              <h2><Link to={`/marketplace/${r.listing_id}`}>{r.listing_title}</Link></h2>
              <span className="market-meta">Listing status: {r.listing_status}</span>
              <span className="market-meta">Seller: {r.seller_email}</span>
              <span className="market-meta">
                Reported by {r.reporter_email} on {formatDate(r.reported_at)}
              </span>
              <span>Reason: {r.reason}</span>

              <div className="market-actions">
                <button
                  type="button"
                  className="market-secondary"
                  disabled={busyId === r.report_id}
                  onClick={() => void review(r, 'dismiss')}
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  className="market-secondary"
                  disabled={busyId === r.report_id}
                  onClick={() => void review(r, 'hide')}
                >
                  Hide listing
                </button>
                <Link to="/admin/listings">Open in listings admin</Link>
              </div>
            </article>
          ))}
        </div>

        <p className="auth-switch"><Link to="/dashboard">Back to dashboard</Link></p>
      </div>
    </main>
  );
}