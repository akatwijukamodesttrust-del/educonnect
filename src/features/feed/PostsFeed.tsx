import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';

type PublicPost = {
  id: string;
  body: string | null;
  image_path: string | null;
  created_at: string;
  author_id: string;
  author_name: string | null;
  author_username: string | null;
};

function imageUrl(path: string): string {
  return supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl;
}

export function PostsFeed() {
  const [posts, setPosts] = useState<PublicPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: postsData, error: postsError } = await supabase
        .from('posts')
        .select('id, body, image_path, created_at, author_id')
        .is('removed_at', null)
        .order('created_at', { ascending: false })
        .limit(10);

      if (postsError) {
        console.error('PostsFeed load error:', postsError);
        if (active) {
          setPosts([]);
          setLoading(false);
        }
        return;
      }

      const rows = (postsData ?? []) as Array<{
        id: string;
        body: string | null;
        image_path: string | null;
        created_at: string;
        author_id: string;
      }>;

      const authorIds = Array.from(new Set(rows.map((r) => r.author_id)));
      const { data: profilesData } = authorIds.length
        ? await supabase
            .from('profiles')
            .select('id, full_name, username')
            .in('id', authorIds)
        : { data: [] as Array<{ id: string; full_name: string | null; username: string | null }> };

      const authorMap = new Map(
        (profilesData ?? []).map((p) => [p.id, p]),
      );

      if (active) {
        setPosts(
          rows.map((r) => ({
            ...r,
            author_name: authorMap.get(r.author_id)?.full_name ?? null,
            author_username: authorMap.get(r.author_id)?.username ?? null,
          })),
        );
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <p className="feed-message">Loading posts...</p>;
  if (posts.length === 0)
    return <p className="feed-message">No posts yet. Members can share updates from their profile.</p>;

  return (
    <div className="posts-feed">
      {posts.map((p) => (
        <article className="posts-feed-item" key={p.id}>
          <header className="posts-feed-head">
            {p.author_username ? (
              <Link to={`/u/${p.author_username}`} className="posts-feed-author">
                {p.author_name ?? `@${p.author_username}`}
              </Link>
            ) : (
              <span className="posts-feed-author">{p.author_name ?? 'Member'}</span>
            )}
            <span className="posts-feed-time">
              {new Date(p.created_at).toLocaleString('en-UG', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </span>
          </header>
          {p.body && <p className="posts-feed-body">{p.body}</p>}
          {p.image_path && (
            <img
              className="posts-feed-image"
              src={imageUrl(p.image_path)}
              alt=""
              loading="lazy"
            />
          )}
        </article>
      ))}
    </div>
  );
}