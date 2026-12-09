import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, ShieldCheck, Sparkles, Truck, Watch } from 'lucide-react';
import { User } from 'firebase/auth';
import { Category, formatCurrency, FREE_SHIPPING_THRESHOLD, Product } from '../types/commerce';
import { HERO_IMAGE_PATH } from '../data/seedCatalog';
import { ProductVisual } from './ProductVisual';
import { signInWithGoogle } from '../lib/firebase';

interface StorefrontViewProps {
  categories: Category[];
  products: Product[];
  loading: boolean;
  user: User | null;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onNavigateTrack: () => void;
  onNavigateAccount: () => void;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  categories,
  products,
  loading,
  user,
  onSelectProduct,
  onQuickAdd,
  onNavigateTrack,
  onNavigateAccount,
}) => {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [addedId, setAddedId] = useState<string | null>(null);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.isActive)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [categories]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (p.status !== 'active') return false;
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [products, selectedCategoryId, searchQuery, sortBy]);

  const handleQuickAdd = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    onQuickAdd(product);
    setAddedId(product.id);
    window.setTimeout(() => {
      setAddedId((prev) => (prev === product.id ? null : prev));
    }, 1200);
  };

  return (
    <div>
      {/* Section 1: Hero Split Showcase */}
      <section className="max-w-[1360px] mx-auto px-5 sm:px-8 pt-8 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch border border-[#E5E2DC] bg-white">
          <div className="lg:col-span-5 p-8 sm:p-12 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <p className="text-xs uppercase tracking-[0.22em] text-[#9A7B4F] font-semibold">
                Fashion · Beauty · Timepieces · Objects
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#141413] leading-[1.08] [text-wrap:balance]">
                Curated Essentials for Elevated Living.
              </h1>
              <p className="text-sm sm:text-base text-[#57534E] leading-relaxed max-w-md">
                COMFORT EMPIRE brings together Italian footwear, sculpted timepieces, silk tailoring, botanical skincare, hair accessories, fine jewelry, and signature fragrances under one roof.
              </p>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#catalog"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#141413] text-white text-sm font-medium hover:bg-[#292524] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Explore Collection</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={onNavigateTrack}
                  className="px-5 py-3 border border-[#D6D3CD] bg-white text-sm font-medium text-[#141413] hover:border-[#141413] transition-colors whitespace-nowrap shrink-0"
                >
                  Track Order
                </button>
              </div>

              <div className="pt-4 border-t border-[#E5E2DC] flex items-center justify-between text-xs text-[#78716C]">
                {user ? (
                  <button
                    type="button"
                    onClick={onNavigateAccount}
                    className="hover:text-[#141413] transition-colors underline underline-offset-4"
                  >
                    Signed in as {user.displayName || user.email} · View My Orders
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="hover:text-[#141413] transition-colors underline underline-offset-4"
                  >
                    Customer Sign In for Express Checkout &amp; Order History
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-[320px] lg:min-h-[500px] bg-[#EBE5DB] overflow-hidden border-t lg:border-t-0 lg:border-l border-[#E5E2DC]">
            <img
              src={HERO_IMAGE_PATH}
              alt="COMFORT EMPIRE curated leather bag, timepiece, perfume flacon, and skincare cream on travertine"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />
            <div className="absolute bottom-5 left-6 right-6 flex items-end justify-between text-white">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-white/80">
                  Signature Edit
                </p>
                <p className="font-display text-lg font-medium">
                  Autumn / Winter Atelier Collection
                </p>
              </div>
              <span className="text-xs font-mono text-white/90 tabular-nums">
                {products.filter((p) => p.status === 'active').length} Pieces
              </span>
            </div>
          </div>
        </div>

        {/* 4-Column Promise Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-x border-b border-[#E5E2DC] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2DC]">
          <div className="p-5 flex items-start gap-3">
            <Sparkles className="w-4 h-4 text-[#9A7B4F] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-[#141413]">Curated Multi-Category</p>
              <p className="text-xs text-[#78716C] mt-0.5">Fashion, horology, skincare &amp; scent</p>
            </div>
          </div>
          <div className="p-5 flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-[#9A7B4F] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-[#141413]">Encrypted Gateways</p>
              <p className="text-xs text-[#78716C] mt-0.5">Card, bank transfer &amp; verified COD</p>
            </div>
          </div>
          <div className="p-5 flex items-start gap-3">
            <Truck className="w-4 h-4 text-[#9A7B4F] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-[#141413]">Live Milestone Tracking</p>
              <p className="text-xs text-[#78716C] mt-0.5">Real-time dispatch updates via code</p>
            </div>
          </div>
          <div className="p-5 flex items-start gap-3">
            <Watch className="w-4 h-4 text-[#9A7B4F] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-[#141413]">Complimentary Shipping</p>
              <p className="text-xs text-[#78716C] mt-0.5">On orders over {formatCurrency(FREE_SHIPPING_THRESHOLD)} worldwide</p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Collection Catalog */}
      <section id="catalog" className="max-w-[1360px] mx-auto px-5 sm:px-8 py-10 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#E5E2DC] pb-6">
          <div className="space-y-1.5">
            <p className="text-xs uppercase tracking-[0.2em] text-[#9A7B4F] font-semibold">
              Marketplace Catalog
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#141413]">
              Shop by Department
            </h2>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products, brands, SKU..."
                className="w-full h-10 pl-9 pr-3 bg-white border border-[#D6D3CD] text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc')}
              className="h-10 px-3 bg-white border border-[#D6D3CD] text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`px-4 py-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              selectedCategoryId === 'all'
                ? 'bg-[#141413] text-white border-[#141413]'
                : 'bg-white text-[#57534E] border-[#E5E2DC] hover:text-[#141413] hover:border-[#141413]'
            }`}
          >
            All Departments
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`px-4 py-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                selectedCategoryId === cat.id
                  ? 'bg-[#141413] text-white border-[#141413]'
                  : 'bg-white text-[#57534E] border-[#E5E2DC] hover:text-[#141413] hover:border-[#141413]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="bg-white border border-[#E5E2DC] animate-pulse">
                <div className="aspect-[4/3] bg-[#F3EFE8]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-28 bg-[#F3EFE8]" />
                  <div className="h-5 w-48 bg-[#EBE5DB]" />
                  <div className="h-4 w-20 bg-[#F3EFE8]" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#E5E2DC] p-12 text-center space-y-3">
            <p className="font-display text-xl text-[#141413]">No matching pieces found</p>
            <p className="text-sm text-[#78716C]">
              Try clearing your search filter or switching to All Departments.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                setSearchQuery('');
              }}
              className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredProducts.map((product) => {
              const outOfStock = product.stock <= 0;
              const isJustAdded = addedId === product.id;
              return (
                <article
                  key={product.id}
                  onClick={() => onSelectProduct(product)}
                  className="group cursor-pointer bg-white border border-[#E5E2DC] flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#C7C2B8]"
                >
                  {/* 4:3 Studio Visual */}
                  <div className="aspect-[4/3] bg-[#F3EFE8] overflow-hidden border-b border-[#E5E2DC]">
                    <ProductVisual
                      imageUrl={product.imageUrl}
                      visualKey={product.visualKey}
                      name={product.name}
                      categoryName={product.categoryName}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>

                  {/* Clean Metadata & Price */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.14em] text-[#78716C]">
                        <span className="truncate">
                          {product.categoryName} · {product.brand}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {outOfStock ? 'Sold Out' : `${product.stock} left`}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[#141413] leading-snug">
                        {product.name}
                      </h3>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F0EDE7]">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[15px] font-semibold text-[#141413] tabular-nums">
                          {formatCurrency(product.price)}
                        </span>
                        {product.compareAtPrice > product.price && (
                          <span className="text-xs text-[#78716C] line-through tabular-nums">
                            {formatCurrency(product.compareAtPrice)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={(e) => handleQuickAdd(e, product)}
                        className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          outOfStock
                            ? 'bg-[#E5E2DC] text-[#78716C] cursor-not-allowed'
                            : isJustAdded
                            ? 'bg-[#16A34A] text-white'
                            : 'bg-[#141413] text-white hover:bg-[#292524]'
                        }`}
                      >
                        {outOfStock ? 'Sold Out' : isJustAdded ? 'Added' : 'Add to Cart'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Brand Philosophy Rest Section */}
      <section className="max-w-[1360px] mx-auto px-5 sm:px-8 py-14">
        <div className="border-t border-b border-[#E5E2DC] py-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-5 space-y-2">
            <p className="text-xs uppercase tracking-[0.2em] text-[#9A7B4F] font-semibold">
              The Comfort Standard
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#141413] [text-wrap:balance]">
              Built to Grow Across Every Lifestyle Category
            </h2>
          </div>
          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm text-[#57534E] leading-relaxed">
            <p>
              Every piece in the COMFORT EMPIRE marketplace is inspected before dispatch—from calibrated quartz movements and 22-momme mulberry silk to dermatologist-tested botanical creams.
            </p>
            <p>
              Whether you are checking out with encrypted card payments, bank transfer, or verified pay-on-delivery, every order receives a live tracking code updated straight from our fulfillment studio.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
