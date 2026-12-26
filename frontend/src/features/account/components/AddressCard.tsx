import { Trash2 } from 'lucide-react';
import { Button } from '@/features/shared/components/UI';

interface AddressCardProps {
  address: any;
  onDelete: () => void;
}

export function AddressCard({ address, onDelete }: AddressCardProps) {
  return (
    <article className="address-card">
      <div className="address-head">
        <b>{address.label}</b>
        {address.isDefault && <span className="tag-soft">Default</span>}
        <Button kind="plain" size="sm" onClick={onDelete} aria-label="Delete address"><Trash2 size={16} /></Button>
      </div>
      <p>{address.firstName} {address.lastName}<br />{address.line1}{address.line2 && <><br />{address.line2}</>}<br />{address.city}, {address.region} {address.postalCode}<br />{address.country}</p>
      <small>{address.phone}</small>
    </article>
  );
}