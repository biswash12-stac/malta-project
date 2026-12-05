"use client";

import Image from "next/image";

import { cloudinaryLoader, isProductImageUrl } from "@/lib/cloudinary-image";

// Product and category photos through next/image. It fills its parent, which must be positioned
// (relative) and sized, so the space is reserved and nothing shifts while the image loads.
// Cloudinary product images are resized by Cloudinary's CDN via cloudinaryLoader, using `sizes` to
// pick the width. Any other address (an old browser-stored snapshot, for example) is shown as it is.
// Lazy by default; `eager` only for the one above-the-fold image of a page (the product page's photo).
export default function ProductImage({
  src,
  alt,
  sizes,
  className,
  eager = false,
}: {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  eager?: boolean;
}) {
  const fromCloudinary = isProductImageUrl(src);
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      loader={fromCloudinary ? cloudinaryLoader : undefined}
      unoptimized={!fromCloudinary}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      // A decorative image (alt="", e.g. a category tile whose text already names it) is hidden from screen readers.
      aria-hidden={alt === "" ? true : undefined}
    />
  );
}
