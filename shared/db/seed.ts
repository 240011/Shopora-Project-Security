import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { categoriesTable, productsTable } from "./src/schema/shopora";

async function seed() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL required");
  }

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  console.log("Seeding database...");

  const categories = [
    { name: "Home & Living", slug: "home-living", imageUrl: "/images/img-001.jpg" },
    { name: "Kitchen & Dining", slug: "kitchen-dining", imageUrl: "/images/img-002.jpg" },
    { name: "Electronics", slug: "electronics", imageUrl: "/images/img-003.jpg" },
    { name: "Beauty & Wellness", slug: "beauty-wellness", imageUrl: "/images/img-004.jpg" },
    { name: "Fashion & Accessories", slug: "fashion-accessories", imageUrl: "/images/img-005.jpg" },
    { name: "Books & Stationery", slug: "books-stationery", imageUrl: "/images/img-006.jpg" },
  ];

  console.log("Inserting categories...");
  const insertedCategories = await db.insert(categoriesTable).values(categories).returning();
  console.log(`Inserted ${insertedCategories.length} categories`);

  const products = [
    { name: "Artisan Ceramic Mug Set", slug: "artisan-ceramic-mug-set", brand: "Clay & Co", description: "Hand-thrown ceramic mugs with a warm matte finish. Set of 4 in earth tones.", price: 42.00, compareAtPrice: 55.00, categoryId: insertedCategories[0].id, imageUrl: "/images/img-007.jpg", images: ["/images/img-007.jpg"], sizes: [], colors: ["Terracotta", "Sage", "Cream", "Charcoal"], stock: 48, featured: true, active: true },
    { name: "Linen Table Runner", slug: "linen-table-runner", brand: "Thread & Weave", description: "100% European flax linen. Stone-washed for instant softness. 14×72 inches.", price: 38.00, compareAtPrice: 48.00, categoryId: insertedCategories[0].id, imageUrl: "/images/img-009.jpg", images: ["/images/img-009.jpg"], sizes: [], colors: ["Natural", "Sage", "Rust"], stock: 32, featured: true, active: true },
    { name: "Pour-Over Coffee Kit", slug: "pour-over-coffee-kit", brand: "Morning Brew", description: "Ceramic dripper, glass carafe, and 100 unbleached filters. For the perfect cup.", price: 65.00, compareAtPrice: 85.00, categoryId: insertedCategories[1].id, imageUrl: "/images/img-011.jpg", images: ["/images/img-011.jpg"], sizes: [], colors: ["White", "Matte Black"], stock: 24, featured: true, active: true },
    { name: "Japanese Chef's Knife", slug: "japanese-chefs-knife", brand: "Sakai Blades", description: "VG10 Damascus steel, 8-inch blade. Octagonal pakkawood handle. Lifetime edge.", price: 185.00, compareAtPrice: 240.00, categoryId: insertedCategories[1].id, imageUrl: "/images/img-013.jpg", images: ["/images/img-013.jpg"], sizes: [], colors: ["Damascus"], stock: 12, featured: true, active: true },
    { name: "Wireless Noise-Canceling Headphones", slug: "wireless-noise-canceling-headphones", brand: "Aura Audio", description: "30-hour battery, adaptive ANC, multipoint Bluetooth. Includes travel case.", price: 299.00, compareAtPrice: 379.00, categoryId: insertedCategories[2].id, imageUrl: "/images/img-015.jpg", images: ["/images/img-015.jpg"], sizes: [], colors: ["Midnight", "Silver", "Sand"], stock: 18, featured: true, active: true },
    { name: "Mechanical Keyboard", slug: "mechanical-keyboard", brand: "Keycraft", description: "Hot-swappable switches, PBT keycaps, gasket mount. 75% layout. RGB backlight.", price: 149.00, compareAtPrice: 189.00, categoryId: insertedCategories[2].id, imageUrl: "/images/img-017.jpg", images: ["/images/img-017.jpg"], sizes: [], colors: ["Obsidian", "Frost", "Rose"], stock: 22, featured: true, active: true },
    { name: "Botanical Face Oil", slug: "botanical-face-oil", brand: "Petal & Root", description: "Cold-pressed rosehip, jojoba, and sea buckthorn. 30ml glass dropper bottle.", price: 48.00, compareAtPrice: 62.00, categoryId: insertedCategories[3].id, imageUrl: "/images/img-019.jpg", images: ["/images/img-019.jpg"], sizes: [], colors: [], stock: 40, featured: true, active: true },
    { name: "Weighted Blanket", slug: "weighted-blanket", brand: "Serenity Sleep", description: "15 lbs, 48×72 inches. Glass bead fill, breathable cotton cover. Machine washable.", price: 129.00, compareAtPrice: 169.00, categoryId: insertedCategories[3].id, imageUrl: "/images/img-021.jpg", images: ["/images/img-021.jpg"], sizes: ["15 lbs", "20 lbs"], colors: ["Oat", "Charcoal", "Blush"], stock: 15, featured: true, active: true },
    { name: "Leather Crossbody Bag", slug: "leather-crossbody-bag", brand: "Hearth & Hide", description: "Full-grain Italian leather. Adjustable strap, magnetic closure. Ages beautifully.", price: 215.00, compareAtPrice: 275.00, categoryId: insertedCategories[4].id, imageUrl: "/images/img-023.jpg", images: ["/images/img-023.jpg"], sizes: [], colors: ["Cognac", "Black", "Olive"], stock: 10, featured: true, active: true },
    { name: "Organic Cotton Scarf", slug: "organic-cotton-scarf", brand: "Loom & Folk", description: "Hand-loomed in Peru. 100% GOTS-certified cotton. 28×78 inches.", price: 54.00, compareAtPrice: 72.00, categoryId: insertedCategories[4].id, imageUrl: "/images/img-025.jpg", images: ["/images/img-025.jpg"], sizes: [], colors: ["Indigo", "Terracotta", "Mustard"], stock: 28, featured: true, active: true },
    { name: "Hardcover Journal", slug: "hardcover-journal", brand: "Script & Grain", description: "192 pages, 120gsm ivory paper. Lay-flat binding. Elastic closure, ribbon marker.", price: 28.00, compareAtPrice: 36.00, categoryId: insertedCategories[5].id, imageUrl: "/images/img-027.jpg", images: ["/images/img-027.jpg"], sizes: [], colors: ["Forest", "Clay", "Navy"], stock: 55, featured: false, active: true },
    { name: "Fountain Pen Set", slug: "fountain-pen-set", brand: "Nib & Quill", description: "Medium nib, converter included. Brass body, matte finish. Gift box.", price: 89.00, compareAtPrice: 115.00, categoryId: insertedCategories[5].id, imageUrl: "/images/img-029.jpg", images: ["/images/img-029.jpg"], sizes: [], colors: ["Bronze", "Graphite"], stock: 18, featured: false, active: true },
  ];

  console.log("Inserting products...");
  await db.insert(productsTable).values(products);
  console.log(`Inserted ${products.length} products`);

  console.log("Seeding complete!");
  await pool.end();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});