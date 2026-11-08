import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import {
  ALLOWED_TYPES,
  MAX_IMAGES,
  checkImageFile,
  listingImageUrl,
  uploadListingImage,
} from './listingImages';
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

type ListingRow = {
  id: string;
  title: string;
  description: string;
  category_id: number;
  listing_type: 'product' | 'service';
  price_ugx: number | null;
  offers_delivery: boolean;
  district_id: number | null;
  status: string;
  is_owner: boolean;
};

type ImageRow = { id: string; path: string; sort_order: number };

export function EditListingPage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [listing, setListing] = useState<ListingRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Option[]>([]);
  const [districts, setDistricts] = useState<Option[]>([]);
  const [images, setImages] = useState<ImageRow[]>([]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [listingType, setListingType] = useState<'product' | 'service'>('product');
  const [price, setPrice] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [offersDelivery, setOffersDelivery] = useState(false);

  const [saving, setSaving] = useState(false);
  const [busyPictures, setBusyPictures] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pictureError, setPictureError] = useState<string | null>(null);

  const locked = listing?.status === 'hidden' || listing?.status === 'suspended';

  const loadImages = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase.rpc('list_my_listing_images', { p_listing: id });
    setImages((data ?? []) as ImageRow[]);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let active = true;

    (async () => {
      const [sellRes, listRes, catRes, distRes] = await Promise.all([
        supabase.rpc('i_can_sell'),
        supabase.rpc('get_listing', { p_id: id }),
        supabase.from('marketplace_categories').select('id, name').order('sort_order'),
        supabase.from('districts').select('id, name').order('name'),
      ]);
      if (!active) return;

      setAllowed(sellRes.data === true);
      setCategories((catRes.data ?? []) as Option[]);
      setDistricts((distRes.data ?? []) as Option[]);

      const row = ((listRes.data ?? []) as ListingRow[])[0] ?? null;
      if (row && row.is_owner) {
        setListing(row);
        setTitle(row.title);
        setDescription(row.description);
        setCategoryId(String(row.category_id));
        setListingType(row.listing_type);
        setPrice(row.price_ugx === null ? '' : String(row.price_ugx));
        setDistrictId(row.district_id === null ? '' : String(row.district_id));
        setOffersDelivery(row.offers_delivery);
        await loadImages();
      }
      if (active) setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [id, loadImages]);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setNotice(null);

    const parsed = listingSchema.safeParse({ title, description, categoryId, listingType, price });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    setSaving(true);
    const { error: rpcError } = await supabase.rpc('update_listing', {
      p_id: id,
      p_title: parsed.data.title,
      p_description: parsed.data.description,
      p_category_id: Number(parsed.data.categoryId),
      p_listing_type: parsed.data.listingType,
      p_price_ugx: parsed.data.price === '' ? null : Number(parsed.data.price),
      p_district_id: districtId === '' ? null : Number(districtId),
      p_offers_delivery: parsed.data.listingType === 'product' && offersDelivery,
    });
    setSaving(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setNotice('Changes saved.');
  }

  async function handleAddPictures(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!id || !userId || files.length === 0) return;
    setPictureError(null);

    const room = MAX_IMAGES - images.length;
    const failures: string[] = [];
    const toUpload: File[] = [];

    for (const file of files) {
      const problem = checkImageFile(file);
      if (problem) {
        failures.push(problem);
      } else if (toUpload.length >= room) {
        failures.push(`You can have at most ${MAX_IMAGES} pictures.`);
        break;
      } else {
        toUpload.push(file);
      }
    }

    setBusyPictures(true);
    for (const file of toUpload) {
      try {
        await uploadListingImage(userId, id, file);
      } catch (err) {
        failures.push(err instanceof Error ? err.message : 'A picture failed to upload.');
      }
    }
    await loadImages();
    setBusyPictures(false);

    if (failures.length > 0) setPictureError(failures[0]);
  }

  async function handleRemove(imageId: string) {
    setPictureError(null);
    setBusyPictures(true);
    const { data, error: rpcError } = await supabase.rpc('remove_listing_image', {
      p_image: imageId,
    });
    if (rpcError) {
      setBusyPictures(false);
      setPictureError(rpcError.message);
      return;
    }
    if (typeof data === 'string') {
      await supabase.storage.from('listing-images').remove([data]);
    }
    await loadImages();
    setBusyPictures(false);
  }

  async function handleMakeCover(imageId: string) {
    setPictureError(null);
    setBusyPictures(true);
    const { error: rpcError } = await supabase.rpc('set_listing_cover', { p_image: imageId });
    if (rpcError) {
      setBusyPictures(false);
      setPictureError(rpcError.message);
      return;
    }
    await loadImages();
    setBusyPictures(false);
  }

  if (loading) return <p className="auth-loading">Loading...</p>;

  if (!listing) {
    return (
      <main className="auth-page">
        <div className="auth-card market-wide">
          <h1>Listing not found</h1>
          <p className="market-meta">This listing does not exist or is not yours to edit.</p>
          <p className="auth-switch"><Link to="/marketplace/mine">Back to my listings</Link></p>
        </div>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main className="auth-page">
        <div className="auth-card market-wide">
          <h1>Edit listing</h1>
          <p className="market-meta">Your account type cannot edit listings.</p>
          <p className="auth-switch"><Link to="/marketplace">Back to marketplace</Link></p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card market-wide">
        <h1>Edit listing</h1>

        {locked && (
          <p className="auth-error" role="alert">
            An administrator hid this listing, so it cannot be changed.
          </p>
        )}

        <form onSubmit={handleSave} noValidate>
          <label>
            Title
            <input
              maxLength={120}
              value={title}
              disabled={locked}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label>
            Description
            <textarea
              rows={6}
              maxLength={2000}
              value={description}
              disabled={locked}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>

          <label>
            Category
            <select value={categoryId} disabled={locked} onChange={(e) => setCategoryId(e.target.value)}>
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
              disabled={locked}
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
                disabled={locked}
                onChange={(e) => setOffersDelivery(e.target.checked)}
              />
              I deliver this product to buyers
            </label>
          )}

          <label>
            Price in UGX (leave empty to ask for a quote)
            <input
              inputMode="numeric"
              value={price}
              disabled={locked}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>

          <label>
            District (optional)
            <select value={districtId} disabled={locked} onChange={(e) => setDistrictId(e.target.value)}>
              <option value="">Not specified</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>

          {error && <p className="auth-error" role="alert">{error}</p>}
          {notice && <p className="market-meta" role="status">{notice}</p>}

          {!locked && (
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          )}
        </form>

        <h2>Pictures</h2>
        <p className="market-meta">
          {images.length} of {MAX_IMAGES} pictures. The first picture is the cover. Pictures are
          saved as soon as you add, remove or reorder them.
        </p>

        {images.length > 0 && (
          <div className="market-thumbs">
            {images.map((img, index) => (
              <div className="market-thumb" key={img.id}>
                <img src={listingImageUrl(img.path)} alt={`Picture ${index + 1}`} />
                {index === 0 ? (
                  <span className="market-thumb-cover">Cover</span>
                ) : (
                  <button
                    type="button"
                    className="market-secondary"
                    disabled={busyPictures || locked}
                    onClick={() => void handleMakeCover(img.id)}
                  >
                    Make cover
                  </button>
                )}
                <button
                  type="button"
                  className="market-secondary"
                  disabled={busyPictures || locked}
                  onClick={() => void handleRemove(img.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        {!locked && (
          <label>
            Add pictures (JPEG, PNG or WebP)
            <input
              type="file"
              accept={ALLOWED_TYPES.join(',')}
              multiple
              disabled={busyPictures || images.length >= MAX_IMAGES}
              onChange={(e) => void handleAddPictures(e)}
            />
          </label>
        )}

        {busyPictures && <p className="market-meta" role="status">Working on your pictures...</p>}
        {pictureError && <p className="auth-error" role="alert">{pictureError}</p>}

        <p className="auth-switch">
          <Link to="/marketplace/mine">Back to my listings</Link>
        </p>
      </div>
    </main>
  );
}