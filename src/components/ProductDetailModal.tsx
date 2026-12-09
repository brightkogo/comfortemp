import React, { useEffect, useState } from 'react';
import { Minus, Plus, ShieldCheck, Truck, X } from 'lucide-react';
import { formatCurrency, FREE_SHIPPING_THRESHOLD, Product } from '../types/commerce';
import { ProductVisual } from './ProductVisual';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToBag: (product: Product, variant: string, quantity: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAddToBag,
}) => {
  const [selectedVariant, setSelectedVariant] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (product) {
      setSelectedVariant(product.variants[0] || 'Standard');
      setQuantity(1);
    }
  }, [product]);

  if (!product) return null;

  const outOfStock = product.stock <= 0;
  const maxQty = Math.max(1, Math.min(20, product.stock));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="bg-white border border-[#E5E2DC] max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 overflow-hidden relative my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product detail"
          className="absolute top-4 right-4 z-10 w-10 h-10 bg-white/95 border border-[#E5E2DC] flex items-center justify-center text-[#141413] hover:bg-[#FAF9F7] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Sticky / Full-Bleed Visual Left */}
        <div className="aspect-[4/3] md:aspect-auto md:min-h-[460px] bg-[#F3EFE8] border-b md:border-b-0 md:border-r border-[#E5E2DC]">
          <ProductVisual
            imageUrl={product.imageUrl}
            visualKey={product.visualKey}
            name={product.name}
            categoryName={product.categoryName}
          />
        </div>

        {/* Contiguous Purchase Module Right */}
        <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C] uppercase tracking-[0.12em]">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span>{product.brand}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </div>

            <h2
              id="pdp-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-[#141413] leading-tight"
            >
              {product.name}
            </h2>

            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-semibold text-[#141413] tabular-nums">
                {formatCurrency(product.price)}
              </span>
              {product.compareAtPrice > product.price && (
                <span className="text-sm text-[#78716C] line-through tabular-nums">
                  {formatCurrency(product.compareAtPrice)}
                </span>
              )}
              <span className="ml-auto text-xs font-medium text-[#57534E] tabular-nums">
                {outOfStock ? 'Currently Sold Out' : `${product.stock} in stock`}
              </span>
            </div>

            <p className="text-sm text-[#57534E] leading-relaxed border-t border-[#E5E2DC] pt-4">
              {product.description}
            </p>

            {product.variants.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <span className="block text-xs font-medium text-[#141413]">
                  Select Option
                </span>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((variant) => {
                    const active = selectedVariant === variant;
                    return (
                      <button
                        key={variant}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`px-3.5 py-2 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#141413] text-white border-[#141413]'
                            : 'bg-white text-[#141413] border-[#D6D3CD] hover:border-[#141413]'
                        }`}
                      >
                        {variant}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4 pt-4 border-t border-[#E5E2DC]">
            <div className="flex items-center gap-4">
              <div className="flex items-center border border-[#D6D3CD]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                  className="w-10 h-11 flex items-center justify-center text-[#141413] disabled:opacity-40 hover:bg-[#FAF9F7]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-medium tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                  disabled={quantity >= maxQty || outOfStock}
                  aria-label="Increase quantity"
                  className="w-10 h-11 flex items-center justify-center text-[#141413] disabled:opacity-40 hover:bg-[#FAF9F7]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  onAddToBag(product, selectedVariant || 'Standard', quantity);
                  onClose();
                }}
                className="flex-1 h-11 px-6 bg-[#141413] text-white text-sm font-medium hover:bg-[#292524] disabled:bg-[#A8A29E] transition-colors whitespace-nowrap shrink-0"
              >
                {outOfStock
                  ? 'Sold Out'
                  : `Add to Cart — ${formatCurrency(product.price * quantity)}`}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#78716C]">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#9A7B4F]" aria-hidden="true" />
                Complimentary shipping over {formatCurrency(FREE_SHIPPING_THRESHOLD)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#9A7B4F]" aria-hidden="true" />
                Verified authenticity guarantee
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
