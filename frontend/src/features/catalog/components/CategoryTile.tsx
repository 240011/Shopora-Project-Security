import { Link } from 'wouter';
import { ArrowUpRight } from 'lucide-react';
import type { Category } from '@workspace/api-client-react';

interface CategoryTileProps {
  category: Category;
  index: number;
}

export function CategoryTile({ category, index }: CategoryTileProps) {
  return (
    <Link className={`category-tile cat-${index % 4}`} href={`/shop?category=${encodeURIComponent(category.slug)}`}>
      <img src={category.imageUrl} alt="" />
      <span className="category-overlay" />
      <span className="category-number">0{index + 1}</span>
      <span className="category-title">{category.name}<small>{category.productCount} pieces</small></span>
      <ArrowUpRight className="category-arrow" size={19} />
    </Link>
  );
}