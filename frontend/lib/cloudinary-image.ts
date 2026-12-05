// Resized delivery of product images from Cloudinary, using its documented delivery-URL format
// (https://res.cloudinary.com/<cloud>/image/upload/<transformations>/<version>/<public_id>.<ext>):
// f_auto picks the best format the browser supports, q_auto the quality, c_limit,w_<n> scales the image
// down to at most n pixels wide (never up). Only URLs in exactly the form the backend accepts for a
// product image are changed (backend/API.md → Products → Images); anything else is returned as it is.
// Callers keep the original URL as a fallback if a resized one fails to load.

const PRODUCT_IMAGE_URL =
  /^https:\/\/res\.cloudinary\.com\/([A-Za-z0-9_-]+)\/image\/upload\/((?:v\d+\/)?products\/[A-Za-z0-9_-]{1,240}\.(?:jpe?g|png|webp))$/;

// Widths used across the shop, so Cloudinary and browsers cache a few variants, not one per layout.
export const IMAGE_WIDTHS = [96, 200, 400, 800, 1200] as const;
const MIN_WIDTH = 16;
const MAX_WIDTH = 2000;

export const isProductImageUrl = (url: string) => PRODUCT_IMAGE_URL.test(url);

export const resizedImageUrl = (url: string, width: number): string => {
  const match = PRODUCT_IMAGE_URL.exec(url);
  if (!match || !Number.isFinite(width)) return url;
  const w = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));
  return `https://res.cloudinary.com/${match[1]}/image/upload/f_auto,q_auto,c_limit,w_${w}/${match[2]}`;
};

// srcset for an image shown at `displayWidth` CSS pixels: the 1× and 2× variants from IMAGE_WIDTHS.
export const resizedSrcSet = (url: string, displayWidth: number): string | undefined => {
  if (!isProductImageUrl(url)) return undefined;
  const pick = (target: number) => IMAGE_WIDTHS.find((w) => w >= target) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
  const one = pick(displayWidth);
  const two = pick(displayWidth * 2);
  return one === two ? `${resizedImageUrl(url, one)} ${one}w` : `${resizedImageUrl(url, one)} ${one}w, ${resizedImageUrl(url, two)} ${two}w`;
};

// Loader for next/image: Cloudinary's CDN resizes and picks the format, so images never pass through
// the Next.js server. Other addresses are returned unchanged (render those with `unoptimized`).
export const cloudinaryLoader = ({ src, width }: { src: string; width: number; quality?: number }): string =>
  resizedImageUrl(src, width);
