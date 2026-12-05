import type { ReactNode } from "react";

// Shared layout for the policy pages (privacy, terms, returns, image credits).
export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8 sm:py-10 lg:py-12">
      <h1 className="text-3xl font-bold tracking-tight text-[#1F1A14] sm:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-gray-600">Last updated {updated}</p>
      <div className="mt-8 space-y-6 text-[15px] leading-7 text-gray-700 [&_a]:font-medium [&_a]:text-green-800 [&_a]:underline [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-[#1F1A14] [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </main>
  );
}

// The business details as a short block, with "to be added" for anything not filled in yet.
export function BusinessBlock({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-1 rounded-xl border border-gray-200 bg-white p-4 text-sm sm:grid-cols-[auto_1fr]">
      {rows.map((r) => (
        <div key={r.label} className="contents">
          <dt className="font-medium text-[#1F1A14]">{r.label}</dt>
          <dd className={r.value === "to be added" ? "italic text-gray-500" : ""}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
