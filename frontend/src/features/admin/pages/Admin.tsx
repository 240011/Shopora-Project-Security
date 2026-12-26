import React, { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useGetCurrentUser, useGetAdminSummary, useGetAdminProducts, useGetAdminCategories, useGetAdminOrders, useGetAdminCustomers, useGetAdminReviews, useGetAdminCoupons, useGetSalesReport, useCreateAdminProduct, useUpdateAdminProduct, useDeleteAdminProduct, useCreateAdminCategory, useUpdateAdminCategory, useDeleteAdminCategory, useUpdateOrderStatus, useModerateReview, useCreateAdminCoupon, useUpdateAdminCoupon, useDeleteAdminCoupon } from '@workspace/api-client-react';
import { LayoutDashboard, Box, ShoppingBag, CircleUserRound, ArrowUpRight, Package, Plus, X, Check, Trash2, Search, ChevronDown, ArrowRight, ArrowLeft, Star, BadgeCheck, LockKeyhole, Truck, ShieldCheck } from 'lucide-react';
import { Shell } from '@/features/shared/components/Shell';
import { SectionHead } from '@/features/shared/components/UI';
import { State } from '@/features/shared/components/UI';
import { money } from '@/features/shared/lib/money';
import { date } from '@/features/shared/lib/date';
import { cx } from '@/features/shared/lib/utils';
import { Button } from '@/features/shared/components/UI';
import { Input } from '@/features/shared/components/UI';
import { Notice } from '@/features/shared/components/UI';

const tabs = [
  ['overview', 'Overview'],
  ['products', 'Products'],
  ['categories', 'Categories'],
  ['orders', 'Orders'],
  ['customers', 'Customers'],
  ['reviews', 'Reviews'],
  ['coupons', 'Coupons'],
  ['reports', 'Sales report'],
];

const nextOrderStatuses: Record<string, string[]> = {
  placed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

function AdminSidebar({ user, tab, setTab, setStatus }: any) {
  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar-brand"><span className="brand-mark">s</span><div>Shopora<span>STUDIO</span></div></div>
      <div className="admin-nav-label">Store management</div>
      {tabs.map(([k, l]) => (
        <button key={k} onClick={() => { setTab(k); setStatus(''); }} className={tab === k ? 'selected' : ''}>
          {k === 'overview' ? <LayoutDashboard /> : k === 'products' ? <Box /> : k === 'orders' ? <ShoppingBag /> : k === 'customers' ? <CircleUserRound /> : k === 'reports' ? <ArrowUpRight /> : <Package />}
          {l}
        </button>
      ))}
      <div className="admin-side-bottom"><Link href="/">\u2190 Back to storefront</Link><span>Signed in as {user.name}</span></div>
    </aside>
  );
}

function AdminHeader({ tab, user, message, setMessage }: any) {
  return (
    <React.Fragment>
      <div className="admin-topbar">
        <div><div className="eyebrow">Shopora Studio / {tab}</div><h1 className="display">{tabs.find(x => x[0] === tab)?.[1]}</h1></div>
        <div className="admin-top-actions"><span className="admin-live"><i /> Store data connected</span><span className="avatar-small">{user.name.slice(0,1)}</span></div>
      </div>
      {message && <Notice>{message}</Notice>}
    </React.Fragment>
  );
}

function AdminOverview({ summary, products, money, setTab }: any) {
  return (
    <React.Fragment>
      <div className="admin-stats">
        {summary.isLoading ? <div className="skeleton-wrap"><div className="skeleton" /></div> : summary.isError ? <Notice error>Couldn't load store summary.</Notice> : [
          ['Sales value', money(summary.data?.revenue), 'Order value \u00B7 COD not collected'],
          ['Orders', summary.data?.orders ?? '\u2014', 'All time'],
          ['Customers', summary.data?.customers ?? '\u2014', 'People who shop here'],
          ['Products', summary.data?.products ?? '\u2014', `${summary.data?.lowStock ?? '\u2014'} low in stock`],
        ].map(([l, v, n]) => (
          <div key={String(l)} className="admin-stat"><small>{l}</small><strong>{v}</strong><span>{n}</span></div>
        ))}
      </div>
      <div className="admin-overview-grid">
        <section className="admin-card">
          <div className="admin-card-head"><div><h2>Recent orders</h2><p>The latest from the shop</p></div><Button kind="line" onClick={() => setTab('orders')}>All orders <ArrowRight size={14} /></Button></div>
          <div className="mini-orders">
            {summary.data?.recentOrders?.map((o: any) => (
              <div key={o.id}><span className="order-code">{o.code}</span><span>{o.address?.firstName} {o.address?.lastName}</span><span className={`status status-${o.status}`}>{o.status}</span><b>{money(o.total)}</b></div>
            ))}
          </div>
        </section>
        <section className="admin-card stock-card">
          <div className="admin-card-head"><div><h2>Stock watch</h2><p>Items to keep an eye on</p></div><Box /></div>
          {products.data?.filter((p: any) => p.stock < 8).slice(0, 5).map((p: any) => (
            <div key={p.id} className="stock-row"><img src={p.imageUrl} alt="" /><span>{p.name}<small>{p.brand}</small></span><b className={p.stock < 4 ? 'stock-low' : ''}>{p.stock} left</b></div>
          ))}
          {!products.data?.some((p: any) => p.stock < 8) && <p className="soft-copy">Stock is looking healthy.</p>}
        </section>
      </div>
      <section className="admin-card sales-card">
        <div className="admin-card-head"><div><h2>Monthly order value</h2><p>Order totals are not collected until COD is paid.</p></div></div>
        {summary.data?.monthlySales?.some((m: any) => m.revenue > 0) ? (
            <div className="sales-chart">
              {summary.data.monthlySales.map((m: any) => {
                const maxRev = Math.max(...summary.data.monthlySales.map((x: any) => x.revenue)) || 1;
                const height = m.revenue > 0 ? Math.max(10, (m.revenue / maxRev) * 100) : 0;
                return (
                  <div key={m.month} className="sales-bar" style={{ '--height': `${height}%` } as React.CSSProperties}><span>{m.revenue > 0 ? money(m.revenue) : '\u2014'}</span><b>{m.month}</b></div>
                );
              })}
            </div>
        ) : <p className="soft-copy">No sales data yet.</p>}
      </section>
    </React.Fragment>
  );
}

function AdminProducts({ products, cats, showProductForm, setShowProductForm, editP, setEditP, createProduct, updateProduct, deleteProduct, refresh, setMessage, money }: any) {
  return (
    <section className="admin-card">
      <div className="admin-card-head"><div><h2>Product catalogue</h2><p>Keep every detail of your collection in order.</p></div><Button onClick={() => { setEditP(null); setShowProductForm(!showProductForm); }}><Plus size={15} /> Add a product</Button></div>
      {showProductForm && (
        <form className="admin-form-grid" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const payload: any = { name: String(f.get('name')), brand: String(f.get('brand')), description: String(f.get('description')), price: Number(f.get('price')), compareAtPrice: f.get('compareAtPrice') ? Number(f.get('compareAtPrice')) : null, categoryId: Number(f.get('categoryId')), imageUrl: String(f.get('imageUrl')), images: [], sizes: String(f.get('sizes')).split(',').map(x => x.trim()).filter(Boolean), colors: String(f.get('colors')).split(',').map(x => x.trim()).filter(Boolean), stock: Number(f.get('stock')), featured: f.get('featured') === 'on', active: true }; if (editP) updateProduct.mutate({ id: editP.id, data: payload }, { onSuccess: () => { refresh(); setMessage('Product updated.'); setShowProductForm(false); } }); else createProduct.mutate({ data: payload }, { onSuccess: () => { refresh(); setMessage('Product added to the catalogue.'); setShowProductForm(false); } }); }}>
          <Input name="name" label="Product name" required defaultValue={editP?.name} />
          <Input name="brand" label="Brand" required defaultValue={editP?.brand} />
          <Input name="price" label="Price" type="number" step="0.01" required defaultValue={editP?.price} />
          <Input name="compareAtPrice" label="Compare-at price" type="number" step="0.01" defaultValue={editP?.compareAtPrice || ''} />
          <label className="field">Category<select name="categoryId" required defaultValue={editP?.categoryId || ''}><option value="">Choose category</option>{cats.data?.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <Input name="stock" label="Stock count" type="number" min="0" required defaultValue={editP?.stock || 0} />
          <Input name="imageUrl" label="Main image URL" required defaultValue={editP?.imageUrl || ''} />
          <Input name="sizes" label="Sizes (comma-separated)" placeholder="S, M, L" defaultValue={editP?.sizes?.join(', ') || ''} />
          <Input name="colors" label="Colors (comma-separated)" placeholder="Red, Blue" defaultValue={editP?.colors?.join(', ') || ''} />
          <label className="field"><input type="checkbox" name="featured" defaultChecked={editP?.featured} /> Featured on homepage</label>
          <label className="field"><input type="checkbox" name="active" defaultChecked={editP?.active !== false} /> Active</label>
          <label className="field">
            <span>Description</span>
            <textarea name="description" required defaultValue={editP?.description || ''} rows={4} style={{width: '100%', gridColumn: '1 / -1', padding: '8px', borderRadius: '8px', border: '1px solid var(--border)'}} />
          </label>
          <div className="form-actions"><Button kind="line" type="button" onClick={() => { setShowProductForm(false); setEditP(null); }}>Cancel</Button><Button type="submit" disabled={editP ? updateProduct.isPending : createProduct.isPending}>{editP ? 'Update product' : 'Create product'} <ArrowRight size={15} /></Button></div>
        </form>
      )}
      <div className="admin-table-wrap">
        <table className="admin-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {products.data?.map((p: any) => (
            <tr key={p.id}><td><img src={p.imageUrl} alt="" /><span><b>{p.name}</b><small>{p.brand}</small></span></td><td>{p.categoryName}</td><td>{money(p.price)}</td><td>{p.stock} {p.stock < 8 && <span className="stock-low">Low</span>}</td><td><span className={p.active ? 'status status-delivered' : 'status status-cancelled'}>{p.active ? 'Active' : 'Hidden'}</span></td><td><Button kind="line" size="sm" onClick={() => { setEditP(p); setShowProductForm(true); }}>Edit</Button><Button kind="plain" size="sm" onClick={() => { if (confirm(`Delete ${p.name}?`)) deleteProduct.mutate({ id: p.id }, { onSuccess: refresh }); }}><Trash2 size={14} /></Button></td></tr>
          ))}
        </tbody></table>
      </div>
    </section>
  );
}

function AdminCategories({ cats, createCategory, updateCategory, deleteCategory, refresh, setMessage }: any) {
  return (
    <div className="admin-card">
      <div className="admin-card-head"><div><h2>Categories</h2><p>Organize the storefront's little corners.</p></div></div>
      <form className="category-create" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); createCategory.mutate({ data: { name: String(f.get('name')), imageUrl: String(f.get('imageUrl')), active: true } }, { onSuccess: () => { refresh(); e.currentTarget.reset(); setMessage('Category created.'); } }); }}><Input label="Category name" name="name" required minLength={2} /><Input label="Image URL" name="imageUrl" required /><Button type="submit"><Plus size={15} /> Add category</Button></form>
      <div className="category-admin-list">
        {cats.data?.map((c: any) => (
          <div key={c.id}>
            <img src={c.imageUrl} alt="" />
            <b>{c.name}</b>
            <span>{c.productCount} products</span>
            <span className={`status ${c.active ? 'status-delivered' : 'status-cancelled'}`}>{c.active ? 'Active' : 'Hidden'}</span>
            <Button kind="line" size="sm" onClick={() => { const name = prompt('Category name', c.name); if (name === null || !name.trim()) return; const imageUrl = prompt('Category image URL', c.imageUrl); if (imageUrl === null || !imageUrl.trim()) return; updateCategory.mutate({ id: c.id, data: { name: name.trim(), imageUrl: imageUrl.trim() } }, { onSuccess: refresh }); }}>Edit</Button>
            <Button kind="line" size="sm" onClick={() => updateCategory.mutate({ id: c.id, data: { active: !c.active } }, { onSuccess: refresh })}>{c.active ? 'Hide' : 'Activate'}</Button>
            <Button kind="plain" size="sm" className="danger-action" onClick={() => { if (confirm(`Delete ${c.name}?`)) deleteCategory.mutate({ id: c.id }, { onSuccess: refresh }); }}><Trash2 size={14} /></Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminOrders({ orders, status, setStatus, updateOrder, refresh, date, money }: any) {
  return (
    <section className="admin-card">
      <div className="admin-card-head"><div><h2>Every order</h2><p>Keep good things moving.</p></div><label className="admin-filter">Status <select value={status} onChange={e => setStatus(e.target.value)}><option value="">All</option>{['placed','processing','shipped','delivered','cancelled'].map(s => <option key={s}>{s}</option>)}</select></label></div>
      <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Order</th><th>Placed</th><th>Ship to</th><th>Total</th><th>Status</th><th>Update status</th></tr></thead><tbody>
        {orders.data?.map((o: any) => (<tr key={o.id}><td className="order-code">{o.code}</td><td>{date(o.createdAt)}</td><td>{o.address?.firstName} {o.address?.lastName}</td><td>{money(o.total)}</td><td><span className={`status status-${o.status}`}>{o.status}</span></td><td><select value="" aria-label={`Update ${o.code}`} onChange={e => e.target.value && updateOrder.mutate({ id: o.id, data: { status: e.target.value as any } }, { onSuccess: refresh })}><option value="">Choose...</option>{(nextOrderStatuses[o.status] || []).map(s => <option key={s} value={s}>{s}</option>)}</select></td></tr>))}
      </tbody></table></div>
    </section>
  );
}

function AdminCustomers({ customers, q, setQ, date, money }: any) {
  return (
    <section className="admin-card">
      <div className="admin-card-head"><div><h2>Customers</h2><p>Good relationships make a good shop.</p></div><label className="admin-search"><Search size={16} /><input placeholder="Search customers" value={q} onChange={e => setQ(e.target.value)} /></label></div>
      <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Customer</th><th>Phone</th><th>Orders</th><th>Order value</th><th>Joined</th></tr></thead><tbody>
        {customers.data?.map((c: any) => (<tr key={c.id}><td>{c.name}<small className="table-sub">{c.email}</small></td><td>{c.phone || '\u2014'}</td><td>{c.orderCount}</td><td>{money(c.totalSpent)}</td><td>{date(c.createdAt)}</td></tr>))}
      </tbody></table></div>
      {customers.isLoading && <State loading />}
      {customers.isError && <Notice error>Customers couldn't be loaded.</Notice>}
    </section>
  );
}

function AdminReviews({ reviews, status, setStatus, moderate, refresh, date }: any) {
  return (
    <section className="admin-card">
      <div className="admin-card-head"><div><h2>Review moderation</h2><p>Thoughtful notes from your community.</p></div><label className="admin-filter">Show <select value={status} onChange={e => setStatus(e.target.value)}>{['pending','approved','rejected'].map(s => <option key={s}>{s}</option>)}</select></label></div>
      <div className="moderation-list">
        {reviews.data?.map((r: any) => (
          <article key={r.id}>
            <div className="moderation-head"><b>{r.title}</b><span className="rating">{'*'.repeat(r.rating)}</span><span className={`status status-${r.status}`}>{r.status}</span></div>
            <p>{r.body}</p>
            <small>{r.userName} \u00B7 {date(r.createdAt)} \u00B7 Product #{r.productId}</small>
            <div className="moderation-actions">
              <Button kind="line" onClick={() => moderate.mutate({ id: r.id, data: { status: 'approved' } }, { onSuccess: refresh })}><Check size={14} /> Approve</Button>
              <Button kind="line" onClick={() => moderate.mutate({ id: r.id, data: { status: 'rejected' } }, { onSuccess: refresh })}><X size={14} /> Reject</Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function AdminCoupons({ coupons, createCoupon, updateCoupon, deleteCoupon, refresh, setMessage, money }: any) {
  return (
    <section className="admin-card">
      <div className="admin-card-head"><div><h2>Coupons</h2><p>Special offers for your shoppers.</p></div></div>
      <div className="coupon-admin-list">
        {coupons.data?.map((c: any) => (
          <div key={c.id}>
            <b>{c.code}</b>
            <span>{c.type === 'percent' ? c.value + '%' : money(c.value)} off</span>
            <span>Min: {money(c.minOrder)}</span>
            <span className={c.active ? 'status status-delivered' : 'status status-cancelled'}>{c.active ? 'Active' : 'Inactive'}</span>
            <span>Used: {c.usedCount}{c.usageLimit ? '/' + c.usageLimit : ''}</span>
            <Button kind="line" size="sm" onClick={() => updateCoupon.mutate({ id: c.id, data: { active: !c.active } }, { onSuccess: refresh })}>{c.active ? 'Deactivate' : 'Activate'}</Button>
            <Button kind="plain" size="sm" className="danger-action" onClick={() => { if (confirm(`Delete ${c.code}?`)) deleteCoupon.mutate({ id: c.id }, { onSuccess: refresh }); }}><Trash2 size={14} /></Button>
          </div>
        ))}
      </div>
      <form className="coupon-create" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); createCoupon.mutate({ data: { code: String(f.get('code')).trim().toUpperCase(), type: String(f.get('type')), value: Number(f.get('value')), minOrder: Number(f.get('minOrder') || 0), usageLimit: f.get('usageLimit') ? Number(f.get('usageLimit')) : undefined, expiresAt: f.get('expiresAt') ? new Date(String(f.get('expiresAt'))) : undefined, active: true } }, { onSuccess: () => { refresh(); e.currentTarget.reset(); setMessage('Coupon created.'); } }); }}><label className="field">Code<input name="code" required placeholder="SAVE20" /></label><label className="field">Type<select name="type"><option value="percent">Percent</option><option value="fixed">Fixed amount</option></select></label><label className="field">Value<input name="value" type="number" step="0.01" required /></label><label className="field">Min order<input name="minOrder" type="number" defaultValue="0" /></label><label className="field">Usage limit<input name="usageLimit" type="number" placeholder="Unlimited" /></label><label className="field">Expires<input name="expiresAt" type="date" /></label><Button type="submit"><Plus size={15} /> Create coupon</Button></form>
    </section>
  );
}

function AdminReports({ sales, money }: any) {
  const exportCsv = () => {
    const csv = ['month,order_value_npr,orders', ...(sales.data || []).map((row: any) => `${JSON.stringify(row.month)},${row.revenue},${row.orders}`)].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `shopora-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="admin-card">
      <div className="admin-card-head"><div><h2>Sales report</h2><p>Order value by month. Remember: COD payments are collected on delivery.</p></div><Button onClick={exportCsv}>Export CSV</Button></div>
      <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Month</th><th>Order value</th><th>Orders</th></tr></thead><tbody>{(sales.data || []).map((row: any) => (<tr key={row.month}><td>{row.month}</td><td>{money(row.revenue)}</td><td>{row.orders}</td></tr>))}</tbody></table></div>
    </section>
  );
}

export function Admin() {
  const { data: user, isLoading: userLoading } = useGetCurrentUser();
  const [tab, setTab] = useState('overview');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [message, setMessage] = useState('');
  const [showProductForm, setShowProductForm] = useState(false);
  const [editP, setEditP] = useState<any>(null);

  const summary = useGetAdminSummary({ query: { enabled: user?.role === 'admin', queryKey: ['admin-summary'] } });
  const products = useGetAdminProducts({ query: { enabled: user?.role === 'admin', queryKey: ['admin-products'] } });
  const cats = useGetAdminCategories({ query: { enabled: user?.role === 'admin', queryKey: ['admin-categories'] } });
  const orders = useGetAdminOrders({ status: status || undefined }, { query: { enabled: user?.role === 'admin', queryKey: ['admin-orders', status] } });
  const customers = useGetAdminCustomers({ q: q || undefined }, { query: { enabled: user?.role === 'admin' && tab === 'customers', queryKey: ['admin-customers', q] } });
  const reviews = useGetAdminReviews({ status: (status || undefined) as any }, { query: { enabled: user?.role === 'admin' && tab === 'reviews', queryKey: ['admin-reviews', status] } });
  const coupons = useGetAdminCoupons({ query: { enabled: user?.role === 'admin' && tab === 'coupons', queryKey: ['admin-coupons'] } });
  const sales = useGetSalesReport({ query: { enabled: user?.role === 'admin' && tab === 'reports', queryKey: ['sales-report'] } });

  const createProduct = useCreateAdminProduct();
  const updateProduct = useUpdateAdminProduct();
  const deleteProduct = useDeleteAdminProduct();
  const createCategory = useCreateAdminCategory();
  const updateCategory = useUpdateAdminCategory();
  const deleteCategory = useDeleteAdminCategory();
  const updateOrder = useUpdateOrderStatus();
  const moderate = useModerateReview();
  const createCoupon = useCreateAdminCoupon();
  const updateCoupon = useUpdateAdminCoupon();
  const deleteCoupon = useDeleteAdminCoupon();

  const refresh = () => { };

  if (userLoading) return <Shell><div className="wrap admin-page"><State loading /></div></Shell>;
  if (user?.role !== 'admin') return (
    <Shell>
      <div className="wrap admin-gate">
        <div className="admin-gate-icon"><ShieldCheck /></div>
        <div className="eyebrow">Shopora studio</div>
        <h1 className="display">{user ? 'This space is for the shop team.' : 'A little door for the shop team.'}</h1>
        <p>{user ? 'Your account doesn\'t have access to store management.' : 'Sign in with an administrator account to manage the marketplace.'}</p>
        <Link href="/account/login" className="btn btn-dark">{user ? 'Switch account' : 'Sign in'} <ArrowRight size={15} /></Link>
      </div>
    </Shell>
  );

  return (
    <Shell>
      <div className="admin-layout">
        <AdminSidebar user={user} tab={tab} setTab={setTab} setStatus={setStatus} />
        <main className="admin-content">
          <AdminHeader tab={tab} user={user} message={message} setMessage={setMessage} />
          {tab === 'overview' && <AdminOverview summary={summary} products={products} money={money} setTab={setTab} />}
          {tab === 'products' && <AdminProducts products={products} cats={cats} showProductForm={showProductForm} setShowProductForm={setShowProductForm} editP={editP} setEditP={setEditP} createProduct={createProduct} updateProduct={updateProduct} deleteProduct={deleteProduct} refresh={refresh} setMessage={setMessage} money={money} />}
          {tab === 'categories' && <AdminCategories cats={cats} createCategory={createCategory} updateCategory={updateCategory} deleteCategory={deleteCategory} refresh={refresh} setMessage={setMessage} />}
          {tab === 'orders' && <AdminOrders orders={orders} status={status} setStatus={setStatus} updateOrder={updateOrder} refresh={refresh} date={date} money={money} />}
          {tab === 'customers' && <AdminCustomers customers={customers} q={q} setQ={setQ} date={date} money={money} />}
          {tab === 'reviews' && <AdminReviews reviews={reviews} status={status} setStatus={setStatus} moderate={moderate} refresh={refresh} date={date} />}
          {tab === 'coupons' && <AdminCoupons coupons={coupons} createCoupon={createCoupon} updateCoupon={updateCoupon} deleteCoupon={deleteCoupon} refresh={refresh} setMessage={setMessage} money={money} />}
          {tab === 'reports' && <AdminReports sales={sales} money={money} />}
        </main>
      </div>
    </Shell>
  );
}