import { X } from 'lucide-react';
import { ProductCard } from '@/features/catalog/components/ProductCard';
import { Button } from '@/features/shared/components/UI';
import type { Product } from '@workspace/api-client-react';

interface WishProductProps {
  p: Product;
  onRemove: () => void;
}

export function WishProduct({ p, onRemove }: WishProductProps) {
  return (
    <div className="wish-product">
      <ProductCard p={p} />
      <Button kind="plain" size="sm" onClick={onRemove}><X size={15} /> Remove from saved</Button>
    </div>
  );
}