"use client";

// Last-resort error page, used only when the root layout itself fails. It replaces the whole document,
// so it has its own <html> and <body> and plain styles (the app's CSS may not have loaded).
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#FBF7EF", color: "#1F1A14" }}>
        <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, textAlign: "center" }}>
          <div role="alert">
            <h1 style={{ fontSize: 28 }}>Something went wrong</h1>
            <p style={{ color: "#4b5563" }}>The shop couldn&apos;t be loaded. Please try again in a moment.</p>
            <button type="button" onClick={reset} style={{ marginTop: 16, padding: "12px 24px", borderRadius: 12, border: 0, background: "#166534", color: "white", fontWeight: 600, cursor: "pointer" }}>
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
