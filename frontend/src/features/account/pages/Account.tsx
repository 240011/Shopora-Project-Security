import { useState } from 'react';
import { Link } from 'wouter';
import { useGetCurrentUser, useGetOrders, useGetAddresses, useGetWishlist, useUpdateAccount, useChangePassword, useCreateAddress, useDeleteAddress, useRemoveWishlistItem } from '@workspace/api-client-react';
import { ArrowRight, Plus, Trash2, Check, X, LockKeyhole, Truck, BadgeCheck, ChevronDown, CircleUserRound } from 'lucide-react';
import { Shell } from '@/features/shared/components/Shell';
import { SectionHead } from '@/features/shared/components/UI';
import { State } from '@/features/shared/components/UI';
import { OrderCard } from '@/features/account/components/OrderCard';
import { AddressCard } from '@/features/account/components/AddressCard';
import { WishProduct } from '@/features/account/components/WishProduct';
import { Button } from '@/features/shared/components/UI';
import { Input } from '@/features/shared/components/UI';
import { Notice } from '@/features/shared/components/UI';
import { money } from '@/features/shared/lib/money';
import { date } from '@/features/shared/lib/date';
import { cx } from '@/features/shared/lib/utils';

export function Account() {
  const { data: user, isLoading: userLoading } = useGetCurrentUser();
  const { data: orders, isLoading: ordersLoading, isError: orderError, refetch } = useGetOrders({ query: { enabled: !!user, queryKey: ['orders'] } });
  const { data: addresses } = useGetAddresses({ query: { enabled: !!user, queryKey: ['addresses'] } });
  const { data: wishlist } = useGetWishlist({ query: { enabled: !!user, queryKey: ['wishlist'] } });
  const updateAccount = useUpdateAccount();
  const password = useChangePassword();
  const createAddress = useCreateAddress();
  const deleteAddress = useDeleteAddress();
  const removeWish = useRemoveWishlistItem();
  const refresh = () => { };
  const [tab, setTab] = useState('orders');
  const [notice, setNotice] = useState('');
  const [mfaQr, setMfaQr] = useState('');
  const [mfaRecovery, setMfaRecovery] = useState<string[]>([]);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaStatus, setMfaStatus] = useState('');
  const csrfToken = document.cookie.match(/(?:^|; )shopora_csrf=([^;]+)/)?.[1] || '';
  const enableMfa = async () => {
    const res = await fetch('/api/auth/mfa/enable', { method: 'POST', credentials: 'include', headers: { 'x-csrf-token': csrfToken } });
    const data = await res.json();
    if (res.ok) { setMfaQr(data.qrCode); setMfaRecovery(data.recoveryCodes || []); setMfaStatus('Scan the QR code, then enter a code to confirm.'); }
    else setMfaStatus(data.error || 'Failed to start MFA setup.');
  };
  const confirmMfa = async () => {
    const res = await fetch('/api/auth/mfa/confirm-enable', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken }, body: JSON.stringify({ code: mfaCode }) });
    const data = await res.json();
    if (res.ok) { setMfaStatus('MFA enabled.'); setMfaQr(''); setMfaRecovery([]); setMfaCode(''); }
    else setMfaStatus(data.error || 'Invalid code.');
  };

  if (userLoading) return <Shell><div className="wrap account-page"><State loading /></div></Shell>;
  if (!user) return (
    <Shell>
      <section className="wrap account-gate">
        <div className="account-gate-mark"><CircleUserRound /></div>
        <div className="eyebrow">Your Shopora space</div>
        <h1 className="display">Your good things,<br />all in one place.</h1>
        <p>Sign in to see your orders, save favorites, and manage delivery details.</p>
        <div><Link href="/account/login" className="btn btn-dark">Sign in <ArrowRight size={15} /></Link><Link href="/account/register" className="btn btn-line">Create account</Link></div>
      </section>
    </Shell>
  );

  return (
    <Shell>
      <section className="wrap account-page">
        <div className="account-welcome">
          <div>
            <div className="eyebrow">Your Shopora space</div>
            <h1 className="display">Hello, {user.name.split(' ')[0]}.</h1>
            <p>Member since {date(user.createdAt)}</p>
          </div>
          <div className="avatar-circle">{user.name.split(' ').map(x => x[0]).join('').slice(0, 2)}</div>
        </div>
        <div className="account-tabs">
          {[
            ['orders', 'Orders'],
            ['addresses', 'Addresses'],
            ['wishlist', 'Saved things'],
            ['profile', 'Profile']
          ].map(([key, label]) => (
            <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
        {notice && <Notice>{notice}</Notice>}
        {tab === 'orders' && (
          <div className="account-panel">
            <SectionHead title="Your orders" note="Every good thing, from placed to delivered." />
            {ordersLoading ? <State loading /> : orderError ? <State error retry={() => refetch()} /> : !orders?.length ? <State empty="No orders, yet" /> : (
              <div className="orders-list">{orders.map(order => <OrderCard key={order.id} order={order} />)}</div>
            )}
          </div>
        )}
        {tab === 'addresses' && (
          <div className="account-panel">
            <SectionHead title="Delivery addresses" note="Keep your favorite doorstep close." />
            <div className="address-grid">{addresses?.map(a => <AddressCard key={a.id} address={a} onDelete={() => deleteAddress.mutate({ id: a.id }, { onSuccess: refresh })} />)}</div>
            <form className="address-form" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); createAddress.mutate({ data: { label: String(f.get('label')), firstName: String(f.get('firstName')), lastName: String(f.get('lastName')), phone: String(f.get('phone')), line1: String(f.get('line1')), city: String(f.get('city')), region: String(f.get('region')), postalCode: String(f.get('postalCode')), country: String(f.get('country')), isDefault: false } }, { onSuccess: () => { refresh(); setNotice('Your address has been saved.'); e.currentTarget.reset(); } }); }}>
              <h3><Plus size={17} /> Add an address</h3>
              <div className="address-fields">
                <Input name="label" placeholder="Label (Home)" required />
                <Input name="firstName" placeholder="First name" required />
                <Input name="lastName" placeholder="Last name" required />
                <Input name="phone" placeholder="Phone" required />
                <Input name="line1" placeholder="Street address" required />
                <Input name="city" placeholder="City" required />
                <Input name="region" placeholder="State / region" required />
                <Input name="postalCode" placeholder="Postal code" required />
                <Input name="country" placeholder="Country" required defaultValue="Nepal" />
              </div>
              <Button type="submit" disabled={createAddress.isPending}>Save address <ArrowRight size={15} /></Button>
            </form>
          </div>
        )}
        {tab === 'wishlist' && (
          <div className="account-panel">
            <SectionHead title="Saved things" note="For now, for later, for a very good gift." />
            {wishlist?.length ? (
              <div className="product-grid">{wishlist.map(p => <div key={p.id} className="wish-product"><WishProduct p={p} onRemove={() => removeWish.mutate({ productId: p.id }, { onSuccess: refresh })} /></div>)}</div>
            ) : <State empty="Nothing saved just yet" />}
          </div>
        )}
        {tab === 'profile' && (
          <div className="profile-grid">
            <form className="profile-card" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); updateAccount.mutate({ data: { name: String(f.get('name')), phone: String(f.get('phone')) || null } }, { onSuccess: () => { refresh(); setNotice('Your details are up to date.'); } }); }}>
              <h2>Your details</h2>
              <Input label="Name" name="name" defaultValue={user.name} required minLength={2} />
              <Input label="Email address" value={user.email} disabled />
              <Input label="Phone" name="phone" defaultValue={user.phone || ''} />
              <Button type="submit" disabled={updateAccount.isPending}>Save details <Check size={15} /></Button>
            </form>
            <form className="profile-card" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); password.mutate({ data: { currentPassword: String(f.get('currentPassword')), newPassword: String(f.get('newPassword')) } }, { onSuccess: () => { setNotice('Password changed.'); e.currentTarget.reset(); } }); }}>
              <h2>Change password</h2>
              <Input label="Current password" name="currentPassword" type="password" required />
              <Input label="New password" name="newPassword" type="password" required minLength={8} />
              <Button type="submit" disabled={password.isPending}>Update password <LockKeyhole size={15} /></Button>
            </form>
            <div className="profile-card">
              <h2>Multi-factor authentication</h2>
              <p>{mfaStatus || 'Add an extra layer of security to your account.'}</p>
              {!mfaQr && <Button onClick={enableMfa}>Enable MFA</Button>}
              {mfaQr && (
                <div>
                  <img src={mfaQr} alt="MFA QR code" style={{ width: 180, height: 180 }} />
                  <p>Recovery codes: {mfaRecovery.join(', ')}</p>
                  <Input label="Verification code" value={mfaCode} onChange={e => setMfaCode(e.target.value)} />
                  <Button onClick={confirmMfa}>Confirm</Button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </Shell>
  );
}