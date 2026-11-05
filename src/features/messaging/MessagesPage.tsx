import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import '../auth/auth.css';
import './messaging.css';

type MembershipRow = {
  conversation_id: string;
  last_read_at: string | null;
  conversations: { last_message_at: string | null } | { last_message_at: string | null }[] | null;
};

type Row = {
  id: string;
  name: string;
  lastMessageAt: string | null;
  unread: boolean;
};

export function MessagesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);

    const { data: mine, error: membershipError } = await supabase
      .from('conversation_members')
      .select('conversation_id, last_read_at, conversations(last_message_at)')
      .eq('user_id', user.id);

    if (membershipError) {
      setError(membershipError.message);
      setLoading(false);
      return;
    }

    const memberships = (mine ?? []) as unknown as MembershipRow[];
    const ids = memberships.map((m) => m.conversation_id);

    const nameById = new Map<string, string>();
    const otherByConversation = new Map<string, string>();

    if (ids.length > 0) {
      const { data: others } = await supabase
        .from('conversation_members')
        .select('conversation_id, user_id')
        .in('conversation_id', ids)
        .neq('user_id', user.id);

      const otherIds = Array.from(new Set((others ?? []).map((o) => o.user_id)));
      (others ?? []).forEach((o) => otherByConversation.set(o.conversation_id, o.user_id));

      if (otherIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name, username')
          .in('id', otherIds);
        (profiles ?? []).forEach((p) => nameById.set(p.id, p.full_name || p.username || 'Member'));
      }
    }

    const built: Row[] = memberships.map((m) => {
      const convo = Array.isArray(m.conversations) ? m.conversations[0] : m.conversations;
      const lastMessageAt = convo?.last_message_at ?? null;
      const otherId = otherByConversation.get(m.conversation_id);
      const unread =
        lastMessageAt !== null &&
        (m.last_read_at === null || new Date(lastMessageAt) > new Date(m.last_read_at));
      return {
        id: m.conversation_id,
        name: (otherId && nameById.get(otherId)) || 'Conversation',
        lastMessageAt,
        unread,
      };
    });

    built.sort((a, b) => {
      const at = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const bt = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return bt - at;
    });

    setRows(built);
    setError(null);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function startChat(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const uname = username.trim().toLowerCase();
    if (uname === '') return;

    const { data: person, error: lookupError } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', uname)
      .maybeSingle();

    if (lookupError) {
      setError(lookupError.message);
      return;
    }
    if (!person) {
      setError('No user found with that username, or they cannot receive messages from you.');
      return;
    }

    const { data: conversationId, error: startError } = await supabase.rpc('start_conversation', {
      p_other: person.id,
    });
    if (startError) {
      setError(startError.message);
      return;
    }
    navigate(`/messages/${conversationId}`);
  }

  return (
    <main className="auth-page">
      <div className="auth-card wide-card">
        <h1>Messages</h1>

        {error && <p className="auth-error" role="alert">{error}</p>}
        {loading && <p className="field-note">Loading conversations...</p>}
        {!loading && rows.length === 0 && <p className="field-note">No conversations yet.</p>}

        <div className="message-list">
          {rows.map((row) => (
            <Link key={row.id} to={`/messages/${row.id}`} className={`conversation-row ${row.unread ? 'unread' : ''}`}>
              <span>{row.name}</span>
              {row.unread && <span className="field-note">New</span>}
            </Link>
          ))}
        </div>

        <form onSubmit={startChat} noValidate>
          <label>
            Start a conversation with a username
            <input
              placeholder="e.g. parent_test"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <button type="submit">Start conversation</button>
        </form>

        <p className="auth-switch">
          <Link to="/dashboard">Back to dashboard</Link>
        </p>
      </div>
    </main>
  );
}