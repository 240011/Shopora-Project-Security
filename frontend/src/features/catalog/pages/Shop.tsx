import { useState, useMemo } from 'react';
import { Link } from 'wouter';
import { Search, SlidersHorizontal, ChevronDown, ArrowRight, ArrowLeft, X, Truck, BadgeCheck, LockKeyhole } from 'lucide-react';
import { useGetProducts, useGetCategories } from '@workspace/api-client-react';
import { Shell } from '@/features/shared/components/Shell';
import { SectionHead } from '@/features/shared/components/UI';
import { ProductGrid } from '@/features/catalog/components/ProductCard';
import { State } from '@/features/shared/components/UI';
import { money } from '@/features/shared/lib/money';
import { cx } from '@/features/shared/lib/utils';
import { Button } from '@/features/shared/components/UI';
import { Input } from '@/features/shared/components/UI';

export function Shop() {
  const searchParams = new URLSearchParams(window.location.search);
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'featured');
  const [page, setPage] = useState(1);
  const [brand, setBrand] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');

  const apiParams = useMemo(() => ({
    q: q || undefined,
    category: category || undefined,
    brand: brand || undefined,
    minPrice: minPrice ? Number(minPrice) : undefined,
    maxPrice: maxPrice ? Number(maxPrice) : undefined,
    minRating: minRating ? Number(minRating) : undefined,
    sort: sort as any,
    page,
    pageSize: 12,
  }), [q, category, brand, minPrice, maxPrice, minRating, sort, page]);

  const { data, isLoading, isError, refetch } = useGetProducts(apiParams);
  const cats = useGetCategories();

  return (
    <Shell>
      <section className="wrap shop-page">
        <div className="shop-heading">
          <div>
            <div className="eyebrow">The Shopora edit</div>
            <h1 className="display">Shop the good stuff.</h1>
            <p>Take your time. There's plenty worth looking at.</p>
          </div>
          <span className="shop-count">{data?.total ?? '&mdash;'} good finds</span>
        </div>
        <div className="shop-controls">
          <label className="search-box">
            <Search size={18} />
            <input
              value={q}
              onChange={e => { setQ(e.target.value); setPage(1); }}
              placeholder="Try 'weekend bag' or 'ceramics'"
              aria-label="Search products"
              data-testid="input-search-products"
            />
            <kbd>SEARCH</kbd>
          </label>
          <label className="select-wrap">
            <SlidersHorizontal size={16} />
            <select value={category} onChange={e => { setCategory(e.target.value); setPage(1); }} aria-label="Filter category">
              <option value="">Every category</option>
              {(cats.data || []).map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}
            </select>
            <ChevronDown size={15} />
          </label>
          <label className="select-wrap">
            <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort products">
              <option value="featured">Curated for you</option>
              <option value="newest">Just arrived</option>
              <option value="popular">Most loved</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
            <ChevronDown size={15} />
          </label>
          <div className="advanced-filters">
            <Input label="Brand" value={brand} onChange={e => { setBrand(e.target.value); setPage(1); }} placeholder="Any brand" />
            <Input label="Min price · NPR" type="number" min="0" value={minPrice} onChange={e => { setMinPrice(e.target.value); setPage(1); }} />
            <Input label="Max price · NPR" type="number" min="0" value={maxPrice} onChange={e => { setMaxPrice(e.target.value); setPage(1); }} />
            <label className="field">
              <span>Minimum rating</span>
              <select value={minRating} onChange={e => { setMinRating(e.target.value); setPage(1); }}>
                <option value="">Any rating</option>
                <option value="4">4 stars & up</option>
                <option value="3">3 stars & up</option>
                <option value="2">2 stars & up</option>
                <option value="1">1 star & up</option>
              </select>
            </label>
          </div>
        </div>
        <ProductGrid items={data?.items} loading={isLoading} error={isError} retry={() => refetch()} />
        {data && data.pageCount > 1 && (
          <div className="pagination">
            <Button kind="line" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ArrowLeft size={15} /> Previous</Button>
            <span className="page-info">Page {page} of {data.pageCount}</span>
            <Button kind="line" disabled={page >= data.pageCount} onClick={() => setPage(p => p + 1)}>Next <ArrowRight size={15} /></Button>
          </div>
        )}
      </section>
    </Shell>
  );
}