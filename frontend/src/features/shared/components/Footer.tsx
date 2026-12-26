import { Link } from 'wouter';
import { Truck, BadgeCheck, LockKeyhole } from 'lucide-react';

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-main">
        <div className="footer-brand">
          <Link href="/" className="brand">
            <span className="brand-mark">s</span>
            <span>shopora<span className="brand-dot">.</span></span>
          </Link>
          <p>A little more joy in the everyday.</p>
        </div>
        <div>
          <b>Explore</b>
          <Link href="/shop">All the good things</Link>
          <Link href="/shop?sort=newest">Just landed</Link>
          <Link href="/account">Your orders</Link>
        </div>
        <div>
          <b>Here to help</b>
          <Link href="/account">Your account</Link>
          <Link href="/cart">Your bag</Link>
          <span>Carefully packed, always.</span>
        </div>
        <div className="footer-signoff">
          Find your<br />
          <i>favorite thing.</i>
        </div>
      </div>
      <div className="wrap footer-bottom">
        <span>© Shopora marketplace</span>
        <span>Made for good finds.</span>
      </div>
    </footer>
  );
}