import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { preconnect } from "react-dom";
import Analytics from "@/components/analytics/Analytics";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { AuthProvider } from "@/context/AuthContext";
import LayoutWrapper from "@/components/layout/LayoutWrapper";
import WebsiteIntro from "@/components/ui/WebsiteIntro";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Site-wide SEO defaults. Pages set their own title (shown as "Title | Store"), description and canonical.
// NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION adds the Search Console tag only when it is set.
const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} | Nepali & Asian Groceries in Malta`, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_MT", url: "/", title: `${SITE_NAME} | Nepali & Asian Groceries in Malta`, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: `${SITE_NAME} | Nepali & Asian Groceries in Malta`, description: SITE_DESCRIPTION },
  ...(googleVerification && { verification: { google: googleVerification } }),
};

// Open the connections to the image CDN and the API early, before the first image or request needs
// them (Lighthouse: "preconnect to required origins"). The API uses cookies, hence use-credentials.
const apiOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? "").origin;
  } catch {
    return null;
  }
})();

export default function RootLayout({ children }: LayoutProps<"/">) {
  preconnect("https://res.cloudinary.com");
  if (apiOrigin) preconnect(apiOrigin, { crossOrigin: "use-credentials" });
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body>
        <AuthProvider>
          <LayoutWrapper>
            {/* <Navbar /> */}
            {/* <WebsiteIntro/> */}
            {children}
            {/* <Footer /> */}
          </LayoutWrapper>
        </AuthProvider>
        <Analytics />
      </body>
    </html>
  );
}
