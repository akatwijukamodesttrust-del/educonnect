import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { supabase } from '../../lib/supabase';
import '../auth/auth.css';
import './marketplace.css';

const MAX_PRICE = 100000000000;

const listingSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Title must be at least 3 characters.')
    .max(120, 'Title must be 120 characters or fewer.'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters.')
    .max(2000, 'Description must be 2000 characters or fewer.'),
  categoryId: z.string().min(1, 'Choose a category.'),
  listingType: z.enum(['product', 'service']),
  price: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || (/^\d{1,12}$/.test(v) && Number(v) <= MAX_PRICE),
      'Enter the price in whole UGX, or leave it empty to ask for a quote.',
    ),
});

type Option = { id: number; name: string };

export function MarketplaceNewPage() {
  const navigate = useNavigate();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [categories, setCategories] = useState<Option[]>([]);
  const [districts, setDistricts] = useState<Option[]>([]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [listingType, setListingType] = useState<'product' | 'service'>('product');
  const [price, setPrice] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [offersDelivery, setOffersDelivery] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    supabase.rpc('i_can_sell').then(({ data }) => {
      if (active) setAllowed(data === true);
    });

    supabase
      .from('marketplace_categories')
      .select('id, name')
      .order('sort_order')
      .then(({ data }) => {
        if (active) setCategories((data ?? []) as Option[]);
      });

    supabase
      .from('districts')
      .select('id, name')
      .order('name')
      .then(({ data }) => {
        if (active) setDistricts((data ?? []) as Option[]);
      });

    return () => {
      active = false;
    };
  }, []);

  async function submit(status: 'active' | 'draft') {
    setError(null);

    const parsed = listingSchema.safeParse({ title, description, categoryId, listingType, price });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    setSaving(true);
    const { data, error: rpcError } = await supabase.rpc('create_listing', {
      p_title: parsed.data.title,
      p_description: parsed.data.description,
      p_category_id: Number(parsed.data.categoryId),
      p_listing_type: parsed.data.listingType,
      p_price_ugx: parsed.data.price === '' ? null : Number(parsed.data.price),
      p_district_id: districtId === '' ? null : Number(districtId),
      p_status: status,
      p_offers_delivery: parsed.data.listingType === 'product' && offersDelivery,
    });
    setSaving(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    navigate(`/marketplace/${data}`);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submit('active');
  }

  if (allowed === null) return <p className="auth-loading">Loading...</p>;

  if (!allowed) {
    return (
      <main className="auth-page">
        <div className="auth-card market-wide">
          <h1>Create a listing</h1>
          <p className="market-meta">
            Your account type cannot create listings. Only approved adult sellers such as
            stationery and laboratory suppliers, uniform suppliers and makers, transport and
            study trip providers, businesses and schools can sell here.
          </p>
          <p className="auth-switch">
            <Link to="/marketplace">Back to marketplace</Link>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card market-wide">
        <h1>Create a listing</h1>

        <form onSubmit={handleSubmit} noValidate>
          <label>
            Title
            <input maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>

          <label>
            Description
            <textarea
              rows={6}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>

          <label>
            Category
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>

          <label>
            Type
            <select
              value={listingType}
              onChange={(e) => {
                const next = e.target.value as 'product' | 'service';
                setListingType(next);
                if (next !== 'product') setOffersDelivery(false);
              }}
            >
              <option value="product">Product</option>
              <option value="service">Service</option>
            </select>
          </label>

          {listingType === 'product' && (
            <label className="market-checkbox">
              <input
                type="checkbox"
                checked={offersDelivery}
                onChange={(e) => setOffersDelivery(e.target.checked)}
              />
              I deliver this product to buyers
            </label>
          )}

          <label>
            Price in UGX (leave empty to ask for a quote)
            <input
              inputMode="numeric"
              placeholder="e.g. 20000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>

          <label>
            District (optional)
            <select value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
              <option value="">Not specified</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Publish listing'}
          </button>
          <button
            type="button"
            className="market-secondary"
            disabled={saving}
            onClick={() => void submit('draft')}
          >
            Save as draft
          </button>
        </form>

        <p className="auth-switch">
          <Link to="/marketplace">Cancel</Link>
        </p>
      </div>
    </main>
  );
}