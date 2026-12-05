import { ImageResponse } from "next/og";

import { SITE_NAME } from "@/lib/site";

// The 1200x630 preview shown when the shop is shared on social media and messaging apps.
export const alt = `${SITE_NAME}: Nepali and Asian groceries delivered across Malta`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "80px", background: "linear-gradient(135deg, #f1f8ec 0%, #dcefd2 100%)", color: "#1F1A14" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 96, height: 96, borderRadius: 24, background: "#166534", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 44, height: 40, marginTop: 14, border: "7px solid white", borderRadius: 8, display: "flex" }} />
          </div>
          <div style={{ fontSize: 72, fontWeight: 800, letterSpacing: -2 }}>{SITE_NAME}</div>
        </div>
        <div style={{ marginTop: 40, fontSize: 52, fontWeight: 700, lineHeight: 1.15, maxWidth: 980 }}>Nepali &amp; Asian groceries, delivered across Malta</div>
        <div style={{ marginTop: 28, fontSize: 32, color: "#3f5b48" }}>Spices · Lentils · Snacks · Drinks · Household · Cash on delivery</div>
      </div>
    ),
    size
  );
}
