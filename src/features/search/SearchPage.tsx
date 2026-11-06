import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import '../auth/auth.css';
import './search.css';

type Person = {
  user_id: string;
  username: string | null;
  full_name: string | null;
  roles: string[] | null;
  subjects: string[] | null;
  district_name: string | null;
};

type Option = { value: string; label: string };

// Roles shown as filters. admin and general are never offered.
const HIDDEN_ROLES = ['admin', 'general'];

export function SearchPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [roleOptions, setRoleOptions] = useState<Option[]>([]);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({});
  const [districts, setDistricts] = useState<{ id: number; name: string }[]>([]);
  const [results, setResults] = useState<Person[]>([]);
  const [messageable, setMessageable] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    supabase
      .from('roles')
      .select('code, label')
      .order('label')
      .then(({ data }) => {
        const rows = (data ?? []) as { code: string; label: string }[];
        setRoleLabels(Object.fromEntries(rows.map((r) => [r.code, r.label])));
        setRoleOptions(
          rows
            .filter((r) => !HIDDEN_ROLES.includes(r.code))
            .map((r) => ({ value: r.code, label: r.label })),
        );
      });

    supabase
      .from('districts')
      .select('id, name')
      .order('name')
      .then(({ data }) => setDistricts((data ?? []) as { id: number; name: string }[]));

    void runSearch('', '', '');
    // Runs once on first load to show everyone available.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runSearch(q: string, r: string, d: string) {
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('search_people', {
      p_query: q.trim(),
      p_role: r === '' ? null : r,
      p_district_id: d === '' ? null : Number(d),
      p_subject: null,
      p_limit: 20,
      p_offset: 0,
    });
    setSearched(true);
    if (rpcError) {
      setLoading(false);
      setError(rpcError.message);
      return;
    }

    const people = (data ?? []) as Person[];
    setResults(people);

    // Ask the server, per person, whether a message is allowed. Only true values show the button.
    const checks = await Promise.all(
      people.map(async (p) => {
        const { data: ok } = await supabase.rpc('can_message_person', { p_user: p.user_id });
        return ok === true ? p.user_id : null;
      }),
    );
    setMessageable(new Set(checks.filter((id): id is string => id !== null)));
    setLoading(false);
  }

  async function startConversation(otherId: string) {
    setError(null);
    const { data: conversationId, error: startError } = await supabase.rpc('start_conversation', {
      p_other: otherId,
    });
    if (startError) {
      setError(startError.message);
      return;
    }
    navigate(`/messages/${conversationId}`);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void runSearch(query, role, districtId);
  }

  return (
    <main className="auth-page">
      <div className="auth-card wide-card">
        <h1>Find people</h1>

        <form onSubmit={handleSubmit} noValidate className="search-form">
          <label>
            Name or username
            <input
              placeholder="e.g. Sarah or parent_test"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <div className="filter-row">
            <label>
              Role
              <select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  void runSearch(query, e.target.value, districtId);
                }}
              >
                <option value="">All roles</option>
                {roleOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>

            <label>
              District
              <select
                value={districtId}
                onChange={(e) => {
                  setDistrictId(e.target.value);
                  void runSearch(query, role, e.target.value);
                }}
              >
                <option value="">All districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
          </div>

          <button type="submit" disabled={loading}>
            {loading ? 'Searching...' : 'Search'}
          </button>
        </form>

        {error && <p className="auth-error" role="alert">{error}</p>}

        {searched && !loading && results.length === 0 && !error && (
          <p className="field-note">No people match your search.</p>
        )}

        <div className="result-list">
          {results.map((p) => (
            <article className="result-card" key={p.user_id}>
              <strong>{p.full_name || p.username || 'Member'}</strong>
              {p.username && <span className="field-note">@{p.username}</span>}
              {p.roles && p.roles.length > 0 && (
                <span className="field-note">
                  {p.roles.map((code) => roleLabels[code] ?? code).join(', ')}
                </span>
              )}
              {p.subjects && p.subjects.length > 0 && (
                <span className="field-note">Subjects: {p.subjects.join(', ')}</span>
              )}
              {p.district_name && <span className="field-note">{p.district_name}</span>}
              {messageable.has(p.user_id) && (
                <button type="button" onClick={() => startConversation(p.user_id)}>
                  Message
                </button>
              )}
            </article>
          ))}
        </div>

        <p className="auth-switch">
          <Link to="/dashboard">Back to dashboard</Link>
        </p>
      </div>
    </main>
  );
}