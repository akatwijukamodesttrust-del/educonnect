import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../../lib/supabase';
import '../auth/auth.css';

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

const profileSchema = z
  .object({
    username: z.string().trim().toLowerCase(),
    fullName: z
      .string()
      .trim()
      .min(2, 'Enter your full name (at least 2 characters).')
      .max(120, 'Full name must be 120 characters or fewer.'),
    bio: z.string().trim().max(1000, 'Bio must be 1000 characters or fewer.'),
  })
  .refine((d) => d.username === '' || USERNAME_PATTERN.test(d.username), {
    message:
      'Username must be 3 to 30 characters: lowercase letters, digits or underscores. Leave it empty to skip.',
    path: ['username'],
  });

export function ProfilePage() {
  const { user } = useAuth();
  const userId = user?.id;

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    supabase
      .from('profiles')
      .select('username, full_name, bio')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          setError(queryError.message);
        } else if (data) {
          setUsername(data.username ?? '');
          setFullName(data.full_name ?? '');
          setBio(data.bio ?? '');
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!userId) return;

    const parsed = profileSchema.safeParse({ username, fullName, bio });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        username: parsed.data.username === '' ? null : parsed.data.username,
        full_name: parsed.data.fullName,
        bio: parsed.data.bio === '' ? null : parsed.data.bio,
      })
      .eq('id', userId);
    setSaving(false);

    if (updateError) {
      // 23505 is PostgreSQL's unique violation, raised when the username is taken.
      setError(
        updateError.code === '23505'
          ? 'That username is already taken. Try another.'
          : updateError.message,
      );
      return;
    }

    setUsername(parsed.data.username);
    setFullName(parsed.data.fullName);
    setBio(parsed.data.bio);
    setSaved(true);
  }

  if (loading) return <p className="auth-loading">Loading your profile...</p>;

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Your profile</h1>
        <form onSubmit={handleSubmit} noValidate>
          <label>
            Username (optional)
            <input
              autoComplete="username"
              placeholder="e.g. sarah_teacher"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label>
            Full name
            <input autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <label>
            Bio (optional)
            <textarea
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {saved && <p className="field-note" role="status">Profile saved.</p>}
          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </form>
        <p className="auth-switch">
          <Link to="/dashboard">Back to dashboard</Link>
        </p>
      </div>
    </main>
  );
}