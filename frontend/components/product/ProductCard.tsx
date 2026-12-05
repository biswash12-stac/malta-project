import Link from "next/link";
import { PackageSearch, Star } from "lucide-react";

import ProductImage from "@/components/ui/ProductImage";
import { formatPrice } from "@/lib/money";
import type { Product } from "@/types/product";

interface ProductCardProps {
  product: Product;
}

// Product images go through next/image (ProductImage), resized by Cloudinary.
export default function ProductCard({ product }: ProductCardProps) {
  const image = product.images[0]?.url;
  const onOffer = product.offerPrice !== null;

  return (
    <div className="group overflow-hidden rounded-2xl border border-gray-100 bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative m-2 flex h-44 items-center justify-center overflow-hidden rounded-xl bg-[#F3EDE1] md:h-52">
        {onOffer && (
          <span className="absolute left-3 top-3 z-10 rounded-full bg-[#F2A900] px-3 py-1 text-xs font-bold text-[#1F1A14]">
            Offer
          </span>
        )}

        <Link href={`/products/${product.slug}`} className="relative flex h-full w-full items-center justify-center">
          {image ? (
            <ProductImage
              src={image}
              alt={product.nameEn}
              sizes="(min-width: 1024px) 25vw, 50vw"
              className="object-contain p-4 mix-blend-multiply transition-transform duration-500 group-hover:scale-110"
            />
          ) : (
            <PackageSearch size={40} className="text-gray-600" aria-label="No product image available" />
          )}
        </Link>
      </div>

      <div className="space-y-2 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-green-700">{product.category.name}</p>

        <Link href={`/products/${product.slug}`}>
          <div className="space-y-1">
            <h3 className="line-clamp-1 font-semibold text-gray-900 transition-colors hover:text-green-700">
              {product.nameEn}
            </h3>
            <p className="line-clamp-1 text-sm text-gray-600">
              {product.nameNp} · {product.unit}
            </p>
          </div>
        </Link>

        {product.shopRating !== null && (
          <div className="flex items-center gap-1">
            <Star size={14} fill="#F5A623" color="#F5A623" />
            <span className="text-xs font-medium text-gray-700">{product.shopRating}</span>
            <span className="sr-only">shop rating out of 5</span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <span className={`text-lg font-bold ${onOffer ? "text-[#B5462E]" : "text-gray-900"}`}>
            {formatPrice(product.offerPrice ?? product.price)}
          </span>
          {onOffer && <span className="text-sm text-gray-600 line-through">{formatPrice(product.price)}</span>}
        </div>
      </div>
    </div>
  );
}
