import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import '../auth/auth.css';
import './messaging.css';

type Message = {
  id: number;
  sender_id: string;
  body: string;
  created_at: string;
};

export function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<Message[]>([]);
  const [otherId, setOtherId] = useState<string | null>(null);
  const [otherName, setOtherName] = useState('Conversation');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const { data, error: queryError } = await supabase
      .from('messages')
      .select('id, sender_id, body, created_at')
      .eq('conversation_id', id)
      .order('created_at');

    if (queryError) {
      setError(queryError.message);
    } else {
      setMessages((data ?? []) as Message[]);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    if (!id || !user) return;
    let active = true;

    (async () => {
      const { data: members } = await supabase
        .from('conversation_members')
        .select('user_id')
        .eq('conversation_id', id)
        .neq('user_id', user.id);

      const other = members?.[0]?.user_id ?? null;
      if (!active) return;
      setOtherId(other);

      if (other) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name, username')
          .eq('id', other)
          .maybeSingle();
        if (active && profile) setOtherName(profile.full_name || profile.username || 'Member');
      }
    })();

    void load();
    void supabase.rpc('mark_read', { p_conversation: id });

    return () => {
      active = false;
    };
  }, [id, user, load]);

  async function handleSend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const body = text.trim();
    if (!id || body === '') return;

    setSending(true);
    const { error: sendError } = await supabase.rpc('send_message', {
      p_conversation: id,
      p_body: body,
    });
    setSending(false);

    if (sendError) {
      setError(sendError.message);
      return;
    }
    setText('');
    await load();
    void supabase.rpc('mark_read', { p_conversation: id });
  }

  async function handleReport(messageId: number) {
    setError(null);
    setNotice(null);
    const reason = window.prompt('Why are you reporting this message? (3 to 500 characters)');
    if (reason === null) return;

    const { error: reportError } = await supabase.rpc('report_message', {
      p_message: messageId,
      p_reason: reason,
    });
    if (reportError) {
      setError(reportError.message);
      return;
    }
    setNotice('Thank you. An administrator will review this message.');
  }

  async function handleBlock() {
    if (!otherId) return;
    if (!window.confirm('Block this person? You will no longer be able to message each other.')) return;

    const { error: blockError } = await supabase.rpc('block_user', { p_user: otherId });
    if (blockError) {
      setError(blockError.message);
      return;
    }
    navigate('/messages', { replace: true });
  }

  return (
    <main className="auth-page">
      <div className="auth-card wide-card">
        <h1>{otherName}</h1>

        {loading && <p className="field-note">Loading messages...</p>}
        {!loading && messages.length === 0 && <p className="field-note">No messages yet. Say hello.</p>}

        <div className="message-list">
          {messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div key={m.id} className={`bubble ${mine ? 'mine' : ''}`}>
                <span className="bubble-body">{m.body}</span>
                <span className="bubble-meta">
                  {new Date(m.created_at).toLocaleString()}
                </span>
                {!mine && (
                  <div className="bubble-actions">
                    <button type="button" className="link-button" onClick={() => handleReport(m.id)}>
                      Report
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="field-note" role="status">{notice}</p>}

        <form onSubmit={handleSend} noValidate>
          <label>
            Message
            <textarea
              maxLength={2000}
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <button type="submit" disabled={sending || text.trim() === ''}>
            {sending ? 'Sending...' : 'Send'}
          </button>
        </form>

        <div className="step-actions">
          <button type="button" className="secondary-button" onClick={handleBlock} disabled={!otherId}>
            Block this person
          </button>
        </div>

        <p className="auth-switch">
          <Link to="/messages">Back to messages</Link>
        </p>
      </div>
    </main>
  );
}