import { Link } from 'wouter';
import { useGetStorefrontSummary, useGetCategories } from '@workspace/api-client-react';
import { Sparkles, ArrowRight, ArrowUpRight, ShieldCheck, Truck, BadgeCheck, LockKeyhole } from 'lucide-react';
import { Shell } from '@/features/shared/components/Shell';
import { SectionHead } from '@/features/shared/components/UI';
import { ProductGrid } from '@/features/catalog/components/ProductCard';
import { CategoryTile } from '@/features/catalog/components/CategoryTile';

export function Home() {
  const { data: summary, isLoading, isError, refetch } = useGetStorefrontSummary();
  const categories = useGetCategories();
  const trending = summary?.trending || [];
  const categoryList = Array.isArray(summary?.categories)
    ? summary.categories
    : Array.isArray(categories.data)
      ? categories.data
      : [];

  return (
    <Shell>
      <section className="hero wrap">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={14} /> A marketplace made for discovering</div>
          <h1 className="display">Find the things<br />you <i>didn't know</i><br />you needed.</h1>
          <p>Everyday essentials, little luxuries, and a few lovely surprises. All in one place.</p>
          <div className="hero-actions">
            <Link className="btn btn-dark" href="/shop">Shop the collection <ArrowRight size={16} /></Link>
            <Link href="/shop?sort=newest" className="quiet-link">See what's new <ArrowUpRight size={15} /></Link>
          </div>
          <div className="hero-proof">
            <div className="proof-stamp"><ShieldCheck size={18} /></div>
            <span><b>A good find, thoughtfully chosen.</b><small>Everyday pieces. Clear prices. Careful delivery.</small></span>
          </div>
        </div>
        <div className="hero-art">
          <div className="hero-art-frame">{summary?.trending?.[0]?.imageUrl && <img src={summary.trending[0].imageUrl} alt={summary.trending[0].name} />}</div>
          <div className="art-orbit">GOOD<br />THINGS<br /><span>inside</span></div>
          <div className="art-caption">Curated with a little extra care</div>
        </div>
        <div className="hero-side-note">COLLECT<br />THE<br />ORDINARY</div>
        <div className="hero-index">01 <span>/ 04</span></div>
      </section>
      <section className="wrap category-section">
        <SectionHead
          eyebrow="Browse by mood"
          title="A world of good things"
          note="Little corners of the shop, each with something worth finding."
          action={<Link className="text-link" href="/shop">All categories <ArrowRight size={15} /></Link>}
        />
        {categories.isLoading ? (
          <div className="skeleton-wrap"><div className="skeleton" /></div>
        ) : categories.isError ? (
          <div className="notice notice-error">Categories couldn't load. Refresh the page to try again.</div>
        ) : (
          <div className="category-grid">
            {categoryList.map((c, i) => (
              <CategoryTile key={c.id} category={c} index={i} />
            ))}
          </div>
        )}
      </section>
      <section className="featured-band">
        <div className="wrap">
          <SectionHead
            eyebrow="The ones to know"
            title="Little things, big love"
            note="A considered selection from the Shopora catalogue."
            action={<Link className="text-link" href="/shop?sort=popular">Shop best sellers <ArrowRight size={15} /></Link>}
          />
          <ProductGrid items={trending} loading={isLoading} error={isError} retry={() => refetch()} />
        </div>
      </section>
      <section className="wrap editorial">
        <div className="editorial-image">{summary?.trending?.[0]?.imageUrl && <img src={summary.trending[0].imageUrl} alt={summary.trending[0].name} />}</div>
        <div className="editorial-copy">
          <div className="eyebrow">The Shopora point of view</div>
          <h2 className="display">Useful can be<br /><i>beautiful, too.</i></h2>
          <p>We believe the everyday deserves a little attention. That's why we bring together independent labels, trusted favorites, and well-made objects worth keeping around.</p>
          <Link href="/shop" className="btn btn-line">A better kind of browse <ArrowRight size={16} /></Link>
          <div className="editorial-note">A little thought<br />goes a long way.</div>
        </div>
      </section>
      <section className="wrap newcomer">
        <div>
          <span className="eyebrow">Just in</span>
          <h2 className="display">The newest arrivals.</h2>
          <p>Fresh from the brands we can't stop thinking about.</p>
        </div>
        <Link className="circle-link" href="/shop?sort=newest" aria-label="Shop new arrivals"><ArrowUpRight /></Link>
      </section>
      <div className="trust-strip">
        <div className="wrap trust-inner">
          <span><Truck /> Free delivery over NPR 3,000</span>
          <span><BadgeCheck /> Carefully chosen products</span>
          <span><LockKeyhole /> Your details stay yours</span>
        </div>
      </div>
    </Shell>
  );
}