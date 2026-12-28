import { Link, useLocation } from 'wouter';
import { useState } from 'react';
import { useGetCurrentUser, useGetCart, useLogout } from '@workspace/api-client-react';
import { Truck, Menu, CircleUserRound, ShoppingBag, ArrowUpRight, Search, X, BadgeCheck, LockKeyhole } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { cx } from '@/features/shared/lib/utils';

export function Header() {
  const [loc, setLoc] = useLocation();
  const [mobile, setMobile] = useState(false);
  const { data: user } = useGetCurrentUser();
  const { data: cart } = useGetCart({ query: { enabled: !!user, queryKey: ['cart'] } });
  const logout = useLogout();
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries(); setLoc('/'); };

  return (
    <>
      <div className="topline">
        <div className="wrap top-inner">
          <span>
            <Truck size={14} /> Free delivery on orders over NPR 3,000
          </span>
          <span className="top-note">Thoughtful finds, delivered with care</span>
          <Link href="/account" className="top-account">
            Your account <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>
      <header className="header">
        <div className="wrap header-inner">
          <button className="icon-btn mobile-menu" aria-label="Open menu" onClick={() => setMobile(!mobile)}>
            <Menu size={21} />
          </button>
          <Link href="/" className="brand">
            <span className="brand-mark">s</span>
            <span>shopora<span className="brand-dot">.</span></span>
          </Link>
          <nav className={cx('nav', mobile && 'nav-open')}>
            <Link className={loc === '/' ? 'nav-active' : ''} href="/">Home</Link>
            <Link className={loc.startsWith('/shop') ? 'nav-active' : ''} href="/shop">Shop</Link>
            <Link href="/shop?sort=newest">New arrivals</Link>
            <Link href="/account">My orders</Link>
          </nav>
          <div className="header-actions">
            <Link href="/shop" className="icon-btn search-shortcut" aria-label="Search">
              <Search size={20} />
            </Link>
            <Link href="/account" className="icon-btn" aria-label="Account">
              <CircleUserRound size={20} />
            </Link>
            <Link href="/cart" className="cart-link" aria-label="Shopping cart">
              <ShoppingBag size={20} />
              <span>Bag</span>
              <b>{cart?.itemCount ?? 0}</b>
            </Link>
            {user?.role === 'admin' && <Link href="/admin" className="admin-shortcut">Studio</Link>}
            {user && (
              <button className="logout-link" onClick={() => logout.mutate(undefined, { onSuccess: refresh })}>
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>
    </>
  );
}