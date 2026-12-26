import { useState } from 'react';
import { ChevronDown, Truck, ArrowRight } from 'lucide-react';
import { money } from '@/features/shared/lib/money';
import { date } from '@/features/shared/lib/date';
import { cx } from '@/features/shared/lib/utils';
import { Button } from '@/features/shared/components/UI';

interface OrderCardProps {
  order: any;
}

export function OrderCard({ order }: OrderCardProps) {
  const [open, setOpen] = useState(false);
  return (
    <article className="order-card">
      <div className="order-card-top">
        <div><small>Order placed {date(order.createdAt)}</small><h3>{order.code}</h3></div>
        <span className={`status status-${order.status}`}>{order.status}</span>
        <strong>{money(order.total)}</strong>
        <Button kind="line" onClick={() => setOpen(!open)}>{open ? 'Hide details' : 'Track order'} <ChevronDown size={15} /></Button>
      </div>
      {open && (
        <div className="order-details">
          <div className="tracking-steps">
            {['placed', 'processing', 'shipped', 'delivered'].map((s, i) => (
              <div key={s} className={cx('tracking-step', (['placed', 'processing', 'shipped', 'delivered'].indexOf(order.status) >= i) && order.status !== 'cancelled' && 'done')}>
                <span>{i + 1}</span><small>{s}</small>
              </div>
            ))}
          </div>
          <div className="order-product-lines">
            {order.items?.map((item: any, i: number) => (
              <div key={i}><img src={item.imageUrl} alt="" /><span>{item.productName} &times; {item.quantity}</span><b>{money(item.unitPrice * item.quantity)}</b></div>
            ))}
          </div>
          <p className="order-address"><Truck size={15} /> Delivering to {order.address?.firstName} {order.address?.lastName}, {order.address?.city}</p>
        </div>
      )}
    </article>
  );
}