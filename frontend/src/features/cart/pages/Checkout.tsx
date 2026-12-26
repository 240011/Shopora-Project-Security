import { useState, FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import { useGetCurrentUser, useGetCart, useGetAddresses, useCheckout, useValidateCoupon } from '@workspace/api-client-react';
import { ArrowLeft, ArrowRight, Truck, BadgeCheck, LockKeyhole, Plus, Check, X, Search, ChevronDown } from 'lucide-react';
import type { AddressInput } from '@workspace/api-client-react';
import { Shell } from '@/features/shared/components/Shell';
import { State } from '@/features/shared/components/UI';
import { money } from '@/features/shared/lib/money';
import { deliveryFee } from '@/features/shared/lib/money';
import { cx } from '@/features/shared/lib/utils';
import { Button } from '@/features/shared/components/UI';
import { Input } from '@/features/shared/components/UI';
import { Notice } from '@/features/shared/components/UI';

export function Checkout() {
  const { data: user, isLoading: userLoading, isError: userError, refetch: refetchUser } = useGetCurrentUser();
  const { data: cart, isLoading: cartLoading } = useGetCart({ query: { enabled: !!user, queryKey: ['cart'] } });
  const { data: addresses } = useGetAddresses({ query: { enabled: !!user, queryKey: ['addresses'] } });
  const check = useCheckout();
  const refresh = () => { };
  const [, setLocation] = useLocation();
  const validateCoupon = useValidateCoupon();
  const [couponCode, setCouponCode] = useState(() => new URLSearchParams(window.location.search).get('coupon') || '');
  const [coupon, setCoupon] = useState<any>(null);
  const [error, setError] = useState('');

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const address: AddressInput = {
      label: String(f.get('label') || 'Delivery'),
      firstName: String(f.get('firstName')),
      lastName: String(f.get('lastName')),
      phone: String(f.get('phone')),
      line1: String(f.get('line1')),
      line2: String(f.get('line2') || '') || null,
      city: String(f.get('city')),
      region: String(f.get('region')),
      postalCode: String(f.get('postalCode')),
      country: String(f.get('country')),
      isDefault: false,
    };
    check.mutate({
      data: { address, couponCode: String(f.get('couponCode') || '') || null, idempotencyKey: (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16); })) }
    }, {
      onSuccess: (order) => { refresh(); setLocation('/account'); },
      onError: () => setError('We couldn\'t place this order. Please check your details and try again.')
    });
  };

  const fee = deliveryFee(cart?.subtotal);
  const discount = coupon?.valid ? coupon.discount : 0;

  if (userLoading) return <Shell><section className="wrap checkout-page"><State loading /></section></Shell>;
  if (userError) return <Shell><section className="wrap checkout-page"><State error retry={() => refetchUser()} /></section></Shell>;
  if (!user) return (
    <Shell>
      <section className="wrap checkout-page auth-gate">
        <div className="eyebrow">One more thing</div>
        <h1 className="display">Sign in to check out.</h1>
        <p>Your delivery details and order history stay with your Shopora account.</p>
        <Link className="btn btn-dark" href="/account/login">Sign in to Shopora <ArrowRight size={16} /></Link>
      </section>
    </Shell>
  );

  return (
    <Shell>
      <section className="wrap checkout-page">
        <Link href="/cart" className="crumb"><ArrowLeft size={15} /> Back to bag</Link>
        <div className="checkout-heading">
          <div>
            <div className="eyebrow">The final few details</div>
            <h1 className="display">Let's get it to you.</h1>
          </div>
          <div className="checkout-step"><span>01</span> Delivery <ArrowRight size={14} /> <span>02</span> Confirmation</div>
        </div>
        {cartLoading ? <State loading /> : !cart?.items?.length ? <State empty="Your bag is empty" /> : (
          <div className="checkout-layout">
            <form className="checkout-form" onSubmit={submit}>
              <div className="form-section-title"><span>01</span><div><h2>Delivery address</h2><p>Where should we send your good things?</p></div></div>
              {addresses?.length ? (
                <label className="saved-address">
                  <input type="checkbox" onChange={e => { if (e.target.checked) { const a = addresses.find(x => x.isDefault) || addresses[0]; if (a) { const form = e.currentTarget.form; if (!form) return; for (const k of ['firstName','lastName','phone','line1','line2','city','region','postalCode','country','label']) { const el = form.elements.namedItem(k) as HTMLInputElement | null; if (el) el.value = (a as any)[k] || ''; } } } }} />
                  Use a saved address
                </label>
              ) : null}
              <div className="field-grid">
                <Input label="First name" name="firstName" required />
                <Input label="Last name" name="lastName" required />
                <Input label="Phone number" name="phone" required type="tel" />
                <Input label="Address label" name="label" placeholder="Home, work..." />
                <Input label="Street address" name="line1" required className="wide" />
                <Input label="Apartment, suite, etc. (optional)" name="line2" className="wide" />
                <Input label="City" name="city" required />
                <Input label="State / region" name="region" required />
                <Input label="Postal code" name="postalCode" required />
                <Input label="Country" name="country" required defaultValue="Nepal" />
              </div>
              <div className="form-section-title payment-title"><span>02</span><div><h2>How you'll pay</h2><p>Simple and secure, right at your door.</p></div></div>
              <div className="cod-notice"><span><Truck size={16} /></span><div><strong>Cash on Delivery</strong><small>Pay when your order arrives. No card details needed.</small></div></div>
              <div className="coupon-box">
                <label htmlFor="couponCode">Have a coupon?</label>
                <div>
                  <input id="couponCode" name="couponCode" value={couponCode} onChange={e => setCouponCode(e.target.value)} placeholder="Enter coupon code" />
                  <Button kind="line" onClick={() => validateCoupon.mutate({ data: { code: couponCode.trim() } }, { onSuccess: (r) => r.valid ? setCoupon(r) : alert(r.message) })}>Apply</Button>
                </div>
                {coupon?.valid && <div className="coupon-applied"><span>{coupon.code} applied</span><span className="discount">- {money(coupon.discount)}</span><button onClick={() => { setCoupon(null); setCouponCode(''); }}>Remove</button></div>}
              </div>
              <div className="checkout-summary">
                <div className="summary-row"><span>Subtotal \u00B7 {cart.itemCount} items</span><b>{money(cart.subtotal)}</b></div>
                <div className="summary-row"><span>Delivery</span><span>{fee ? money(fee) : 'Complimentary'}</span></div>
                <div className="summary-row"><span>Discount</span><span>{discount ? money(discount) : '\u2014'}</span></div>
                <div className="summary-row total"><span>Total</span><b>{money(Math.max(0, cart.subtotal + fee - discount))}</b></div>
              </div>
              {error && <Notice error>{error}</Notice>}
              <Button type="submit" disabled={check.isPending} className="wide">{check.isPending ? 'Placing order...' : 'Place order'} <ArrowRight size={16} /></Button>
            </form>
            <aside className="checkout-sidebar">
              <h3>Your order</h3>
              <div className="checkout-items">
                {cart.items.map(line => (
                  <div key={line.id} className="checkout-item">
                    <img src={line.product.imageUrl} alt={line.product.name} />
                    <div><span>{line.product.name}</span><small>\u00D7 {line.quantity}</small></div>
                    <b>{money(line.lineTotal)}</b>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        )}
      </section>
    </Shell>
  );
}