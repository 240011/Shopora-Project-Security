import { Link, useLocation } from 'wouter';
import { useState } from 'react';
import { useGetCurrentUser, useAddCartItem, useAddWishlistItem } from '@workspace/api-client-react';
import { Heart, Plus, Star, Truck, BadgeCheck, LockKeyhole, ArrowRight, ArrowUpRight, Sparkles, ShoppingBag, X, Search, Menu, CircleUserRound, ChevronDown, ChevronLeft, ChevronRight, Box, Check, CircleUserRound as CircleUser, LayoutDashboard, Package, SlidersHorizontal, Star as StarIcon, Trash2, ShieldCheck, ShoppingCart, Trash2 as Trash, X as XIcon } from 'lucide-react';
import type { Product } from '@workspace/api-client-react';
import { money } from '@/features/shared/lib/money';
import { cx } from '@/features/shared/lib/utils';
import { Button, State } from '@/features/shared/components/UI';

export function ProductCard({ p }: { p: Product }) {
  const add = useAddCartItem();
  const wish = useAddWishlistItem();
  const [busy, setBusy] = useState(false);
  const { data: user } = useGetCurrentUser();
  const [, setLocation] = useLocation();

  return (
    <article className="product-card rise" data-testid={`card-product-${p.id}`}>
      <Link href={`/product/${p.id}`} className="product-photo">
        <img src={p.imageUrl} alt={p.name} loading="lazy" />
        {p.featured && <span className="product-tag">Staff pick</span>}
      </Link>
      <button className="wish-btn" aria-label={`Save ${p.name}`} onClick={() => user ? wish.mutate({ productId: p.id }) : setLocation('/account/login')}>
        <Heart size={17} />
      </button>
      <div className="product-meta">
        <span>{p.brand}</span>
        {p.reviewCount > 0 ? (
          <span className="rating">
            <Star size={13} fill="currentColor" /> {Number(p.rating).toFixed(1)} <small>({p.reviewCount})</small>
          </span>
        ) : (
          <span className="new-rating">New</span>
        )}
      </div>
      <Link href={`/product/${p.id}`} className="product-name">{p.name}</Link>
      <div className="product-price">
        <strong>{money(p.price)}</strong>
        {p.compareAtPrice && <del>{money(p.compareAtPrice)}</del>}
      </div>
      <button
        className="add-quick"
        disabled={busy || p.stock < 1}
        onClick={() => {
          if (!user) { setLocation('/account/login'); return; }
          setBusy(true);
          add.mutate({ data: { productId: p.id, quantity: 1 } }, { onSettled: () => setBusy(false) });
        }}
      >
        {p.stock < 1 ? 'Sold out' : busy ? 'Adding...' : 'Add to bag'} <Plus size={15} />
      </button>
    </article>
  );
}

export function ProductGrid({ items, loading, error, retry }: { items?: Product[]; loading?: boolean; error?: boolean; retry?: () => void }) {
  if (loading || error || !items?.length) return (
    <State loading={loading} error={error} retry={retry} empty={!loading && !error ? 'No finds in this collection yet' : undefined} />
  );
  return (
    <div className="product-grid">{items.map(p => <ProductCard key={p.id} p={p} />)}</div>
  );
}