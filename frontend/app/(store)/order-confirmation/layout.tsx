import type { Metadata } from "next";
import type { ReactNode } from "react";

// Tab title for this private page; it is kept out of search results (also disallowed in robots.txt).
export const metadata: Metadata = { title: "Order confirmed", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
