import { Link, useLocation } from 'wouter';
import { useState } from 'react';
import { useGetCurrentUser, useGetCart, useUpdateCartItem, useRemoveCartItem, useValidateCoupon } from '@workspace/api-client-react';
import { Trash2, ArrowRight, ArrowLeft, Search, X, Plus, Minus, Truck, BadgeCheck, LockKeyhole } from 'lucide-react';
import { Shell } from '@/features/shared/components/Shell';
import { State } from '@/features/shared/components/UI';
import { money } from '@/features/shared/lib/money';
import { deliveryFee } from '@/features/shared/lib/money';
import { cx } from '@/features/shared/lib/utils';
import { Button } from '@/features/shared/components/UI';
import { Input } from '@/features/shared/components/UI';
import { Notice } from '@/features/shared/components/UI';

export function CartPage() {
  const { data: user, isLoading: userLoading, isError: userError, refetch: refetchUser } = useGetCurrentUser();
  const { data: cart, isLoading, isError, refetch } = useGetCart({ query: { enabled: !!user, queryKey: ['cart'] } });
  const update = useUpdateCartItem();
  const remove = useRemoveCartItem();
  const [code, setCode] = useState('');
  const [coupon, setCoupon] = useState<any>(null);
  const validate = useValidateCoupon();
  const [, setLocation] = useLocation();

  const fee = deliveryFee(cart?.subtotal);
  const discount = coupon?.valid ? coupon.discount : 0;

  const handleCoupon = () => {
    validate.mutate({ data: { code: code.trim() } }, {
      onSuccess: (result) => {
        if (result.valid) setCoupon(result);
        else { setCoupon(null); alert(result.message); }
      }
    });
  };

  if (userLoading) return <Shell><section className="wrap cart-page"><State loading /></section></Shell>;
  if (userError) return <Shell><section className="wrap cart-page"><State error retry={() => refetchUser()} /></section></Shell>;
  if (!user) return (
    <Shell>
      <section className="wrap cart-page auth-gate">
        <div className="eyebrow">Your bag is saved to your account</div>
        <h1 className="display">Sign in to see your bag.</h1>
        <p>Your cart and saved items are kept with your Shopora account.</p>
        <Link className="btn btn-dark" href="/account/login">Sign in to Shopora <ArrowRight size={16} /></Link>
      </section>
    </Shell>
  );

  return (
    <Shell>
      <section className="wrap cart-page">
        <div className="eyebrow">Almost yours</div>
        <h1 className="display">Your bag<span className="brand-dot">.</span></h1>
        {isLoading ? <State loading /> : isError ? <State error retry={() => refetch()} /> : !cart?.items?.length ? <State empty="Your bag is taking a little breather" /> : (
          <div className="cart-layout">
            <div className="cart-lines">
              {cart.items.map(line => (
                <article className="cart-line" key={line.id}>
                  <Link href={`/product/${line.product.id}`} className="cart-image"><img src={line.product.imageUrl} alt={line.product.name} /></Link>
                  <div className="cart-item-main">
                    <div className="eyebrow">{line.product.brand}</div>
                    <Link href={`/product/${line.product.id}`} className="cart-item-title">{line.product.name}</Link>
                    <span className="cart-options">{[line.size, line.color].filter(Boolean).join(' / ') || 'Everyday edition'}</span>
                    <div className="qty-control">
                      <button aria-label="Decrease quantity" disabled={line.quantity <= 1} onClick={() => update.mutate({ id: line.id, data: { quantity: line.quantity - 1 } })}>&minus;</button>
                      <span>{line.quantity}</span>
                      <button aria-label="Increase quantity" disabled={line.quantity >= 20} onClick={() => update.mutate({ id: line.id, data: { quantity: line.quantity + 1 } })}>+</button>
                    </div>
                  </div>
                  <div className="cart-line-end">
                    <strong>{money(line.lineTotal)}</strong>
                    <button className="remove-link" onClick={() => remove.mutate({ id: line.id })}><Trash2 size={15} /> Remove</button>
                  </div>
                </article>
              ))}
            </div>
            <aside className="order-summary">
              <h2 className="display">The rundown</h2>
              <div className="summary-row"><span>Subtotal · {cart.itemCount} items</span><b>{money(cart.subtotal)}</b></div>
              <div className="summary-row"><span>Delivery</span><span>{fee ? money(fee) : 'Complimentary'}</span></div>
              {fee > 0 && <small className="shipping-hint">Free delivery on orders over NPR 3,000.</small>}
              <div className="coupon-box">
                <label htmlFor="coupon">Have a little code?</label>
                <div>
                  <input id="coupon" value={code} onChange={e => setCode(e.target.value)} placeholder="Enter coupon code" />
                  <Button kind="line" onClick={handleCoupon} disabled={validate.isPending}>Apply</Button>
                </div>
                {coupon?.valid && <div className="coupon-applied"><span>{coupon.code} applied</span><span className="discount">- {money(coupon.discount)}</span><button onClick={() => { setCoupon(null); setCode(''); }}>Remove</button></div>}
              </div>
              <div className="summary-row total"><span>Total</span><b>{money(Math.max(0, cart.subtotal + fee - discount))}</b></div>
              <Link href="/checkout" className="btn btn-dark wide">Proceed to checkout <ArrowRight size={16} /></Link>
              <Link href="/shop" className="quiet-link"><ArrowLeft size={15} /> Continue shopping</Link>
            </aside>
          </div>
        )}
      </section>
    </Shell>
  );
}