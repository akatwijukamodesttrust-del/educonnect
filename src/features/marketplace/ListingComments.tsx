import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';

type CommentRow = {
  id: number;
  author_id: string;
  author_username: string | null;
  author_name: string | null;
  body: string;
  created_at: string;
  can_remove: boolean;
};

const PAGE_SIZE = 20;
const MAX_LENGTH = 500;

function timeAgo(iso: string) {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-UG', { dateStyle: 'medium' });
}

export function ListingComments({ listingId }: { listingId: string }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [comments, setComments] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const requestId = useRef(0);

  async function load(offset: number) {
    const id = ++requestId.current;
    setLoading(true);
    const { data, error: rpcError } = await supabase.rpc('list_listing_comments', {
      p_listing: listingId,
      p_limit: PAGE_SIZE,
      p_offset: offset,
    });
    if (id !== requestId.current) return;
    setLoading(false);
    if (rpcError) {
      setError('Comments could not be loaded.');
      return;
    }
    const rows = (data ?? []) as CommentRow[];
    setComments((prev) => (offset === 0 ? rows : [...prev, ...rows]));
    setHasMore(rows.length === PAGE_SIZE);
  }

  useEffect(() => {
    void load(0);
    // Reload when the listing or the signed-in user changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listingId, userId]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = text.trim();
    if (!body || posting) return;
    setError(null);
    setNotice(null);
    setPosting(true);
    const { error: addError } = await supabase.rpc('add_listing_comment', {
      p_listing: listingId,
      p_body: body,
    });
    setPosting(false);
    if (addError) {
      setError(addError.message);
      return;
    }
    setText('');
    setNotice('Your comment was posted.');
    await load(0);
  }

  async function handleRemove(commentId: number) {
    if (!window.confirm('Remove this comment?')) return;
    setError(null);
    setNotice(null);
    const { error: removeError } = await supabase.rpc('remove_listing_comment', {
      p_comment: commentId,
    });
    if (removeError) {
      setError(removeError.message);
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  }

  async function handleReport(commentId: number) {
    const reason = window.prompt('Why are you reporting this comment? (3 to 500 characters)');
    if (reason === null) return;
    setError(null);
    setNotice(null);
    const { error: reportError } = await supabase.rpc('report_comment', {
      p_comment: commentId,
      p_reason: reason,
    });
    if (reportError) {
      setError(reportError.message);
      return;
    }
    setNotice('Thank you. An administrator will review this comment.');
  }

  return (
    <section className="comments-section">
      <h2>Comments</h2>

      {session ? (
        <form className="comment-form" onSubmit={handleSubmit}>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_LENGTH}
            placeholder="Write a comment..."
            aria-label="Write a comment"
          />
          <div className="comment-form-row">
            <span className="comment-count">{text.length}/{MAX_LENGTH}</span>
            <button type="submit" disabled={posting || text.trim().length === 0}>
              {posting ? 'Posting...' : 'Post comment'}
            </button>
          </div>
        </form>
      ) : (
        <p className="market-meta">
          <Link to="/login" state={{ from: `/marketplace/${listingId}` }}>Sign in</Link> to comment.
        </p>
      )}

      {error && <p className="auth-error" role="alert">{error}</p>}
      {notice && <p className="market-meta" role="status">{notice}</p>}

      {!loading && comments.length === 0 && (
        <p className="market-meta">No comments yet.</p>
      )}

      {comments.map((c) => {
        const author = c.author_name || c.author_username || 'Member';
        return (
          <div className="comment-item" key={c.id}>
            <div className="comment-head">
              {c.author_username ? (
                <Link to={`/u/${c.author_username}`}>{author}</Link>
              ) : (
                <strong>{author}</strong>
              )}
              <span> &middot; {timeAgo(c.created_at)}</span>
            </div>
            <p className="comment-body">{c.body}</p>
            <div className="comment-actions">
              {c.can_remove && (
                <button type="button" onClick={() => void handleRemove(c.id)}>Remove</button>
              )}
              {session && c.author_id !== userId && (
                <button type="button" onClick={() => void handleReport(c.id)}>Report</button>
              )}
            </div>
          </div>
        );
      })}

      {loading && <p className="market-meta">Loading comments...</p>}

      {hasMore && !loading && (
        <button type="button" className="market-secondary" onClick={() => void load(comments.length)}>
          Load more comments
        </button>
      )}
    </section>
  );
}