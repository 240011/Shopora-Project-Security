import { useState } from 'react';
import { Link, useParams, useLocation } from 'wouter';
import { ArrowLeft, Star, Heart, Plus, X, Truck, BadgeCheck, LockKeyhole, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useGetProduct, useGetProductReviews, useGetCurrentUser, useAddCartItem, useAddWishlistItem, useCreateProductReview } from '@workspace/api-client-react';
import { Shell } from '@/features/shared/components/Shell';
import { SectionHead, State } from '@/features/shared/components/UI';
import { money } from '@/features/shared/lib/money';
import { cx } from '@/features/shared/lib/utils';
import { Button } from '@/features/shared/components/UI';
import { Input } from '@/features/shared/components/UI';
import { Notice } from '@/features/shared/components/UI';

export function ProductDetail() {
  const { id: rawId } = useParams();
  const id = Number(rawId);
  const { data: p, isLoading, isError, refetch } = useGetProduct(id);
  const { data: reviews, isLoading: reviewLoading } = useGetProductReviews(id);
  const add = useAddCartItem();
  const wish = useAddWishlistItem();
  const createReview = useCreateProductReview();
  const { data: user } = useGetCurrentUser();
  const [, setLocation] = useLocation();
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [notice, setNotice] = useState('');

  if (isLoading) return <Shell><div className="wrap detail-page"><State loading /></div></Shell>;
  if (isError || !p) return <Shell><div className="wrap detail-page"><State error retry={() => refetch()} /></div></Shell>;

  return (
    <Shell>
      <div className="wrap detail-page">
        <Link href="/shop" className="crumb"><ArrowLeft size={15} /> Back to the shop</Link>
        <div className="detail-layout">
          <div className="detail-photos">
            <div className="detail-main-photo"><img src={p.imageUrl} alt={p.name} /></div>
            {p.images?.filter(url => url !== p.imageUrl).slice(0, 3).map((img, i) => (
              <div className="detail-thumb" key={`${img}-${i}`}><img src={img} alt={`${p.name} view ${i + 2}`} /></div>
            ))}
          </div>
          <div className="detail-info">
            <div className="eyebrow">{p.brand} <span>&middot;</span> {p.categoryName}</div>
            <h1 className="display">{p.name}</h1>
            <div className="detail-rating">
              {p.reviewCount > 0 ? (
                <>
                  <span className="rating"><Star size={15} fill="currentColor" /> {Number(p.rating).toFixed(1)}</span>
                  <a href="#reviews">{p.reviewCount} reviews</a>
                </>
              ) : (
                <>
                  <span className="new-rating">New</span>
                  <a href="#reviews">Be the first to review</a>
                </>
              )}
              <span>&middot;</span>
              <span>{p.stock > 0 ? 'In stock' : 'Sold out'}</span>
            </div>
            <div className="detail-price">{money(p.price)} {p.compareAtPrice && <del>{money(p.compareAtPrice)}</del>}</div>
            <p className="detail-description">{p.description}</p>
            {p.sizes?.length > 0 && (
              <div className="option-block">
                <div className="option-label">Choose size <small>{size || 'Required'}</small></div>
                <div className="option-list">
                  {p.sizes.map(v => <button key={v} className={cx('option-chip', size === v && 'selected')} onClick={() => setSize(v)}>{v}</button>)}
                </div>
              </div>
            )}
            {p.colors?.length > 0 && (
              <div className="option-block">
                <div className="option-label">Color <small>{color || 'Choose one'}</small></div>
                <div className="option-list">
                  {p.colors.map(v => <button key={v} className={cx('option-chip', color === v && 'selected')} onClick={() => setColor(v)}>{v}</button>)}
                </div>
              </div>
            )}
            <div className="detail-buttons">
              <Button
                disabled={p.stock < 1 || add.isPending || (!!p.sizes?.length && !size) || (!!p.colors?.length && !color)}
                onClick={() => {
                  if (!user) { setLocation('/account/login'); return; }
                  add.mutate({ data: { productId: p.id, quantity: 1, size: size || '', color: color || '' } });
                }}
              >
                {p.stock < 1 ? 'Sold out' : add.isPending ? 'Adding...' : 'Add to bag'} <Plus size={15} />
              </Button>
              <button className="wish-btn" aria-label={`Save ${p.name}`} onClick={() => user ? wish.mutate({ productId: p.id }) : setLocation('/account/login')}>
                <Heart size={18} />
              </button>
            </div>
            <div className="detail-meta">
              <span><Truck size={14} /> Free delivery over NPR 3,000</span>
              <span><BadgeCheck size={14} /> Easy returns within 14 days</span>
            </div>
          </div>
        </div>
        <section id="reviews" className="reviews-section">
          <SectionHead title="Reviews" note={reviews?.length ? `${reviews.length} reviews` : 'No reviews yet'} />
          {reviewLoading ? <State loading /> : reviews?.length ? (
            <div className="reviews-list">
              {reviews.map(r => (
                <article key={r.id} className="review-card">
                  <div className="review-head">
                    <b>{r.title}</b>
                    <span className="rating">{'★'.repeat(r.rating)}</span>
                    <small>{r.userName} · {new Date(r.createdAt).toLocaleDateString('en-NP', { month: 'short', day: 'numeric', year: 'numeric' })}</small>
                  </div>
                  <p>{r.body}</p>
                </article>
              ))}
            </div>
          ) : (
            <State empty="No reviews yet. Be the first to share your thoughts!" />
          )}
          {user && (
            <form className="review-form" onSubmit={e => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              createReview.mutate({ id, data: { rating: Number(f.get('rating')), title: String(f.get('title')), body: String(f.get('body')) } }, {
                onSuccess: () => { refetch(); e.currentTarget.reset(); setNotice('Thanks for your review! It will appear once approved.'); },
                onError: () => setNotice("Couldn't submit review. Please try again.")
              });
            }}>
              <h3>Write a review</h3>
              <div className="review-rating">
                <span>Rating</span>
                {[5,4,3,2,1].map(v => <label key={v}><input type="radio" name="rating" value={v} required />{'★'.repeat(v)}</label>)}
              </div>
              <Input name="title" label="Title" required placeholder="What did you think?" />
              <label className="field">
                <span>Your experience</span>
                <textarea name="body" required placeholder="Tell us more..." rows={4} style={{width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid var(--border)'}} />
              </label>
              {notice && <Notice>{notice}</Notice>}
              <Button type="submit" disabled={createReview.isPending}>Submit review <Plus size={15} /></Button>
            </form>
          )}
        </section>
      </div>
    </Shell>
  );
}