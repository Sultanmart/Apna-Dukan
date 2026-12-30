"use client";

import { useRouter } from "next/navigation";

export default function BackButton({ fallback = "/", label = "वापस जाएँ", onBack }: { fallback?: string; label?: string; onBack?: () => void }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (onBack) { onBack(); return; }
        if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) router.back();
        else router.push(fallback);
      }}
      className="mb-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-bold text-gray-700 shadow-sm transition hover:border-green-600 hover:text-green-700"
      aria-label={label}
    >
      <span aria-hidden="true" className="text-lg leading-none">←</span>{label}
    </button>
  );
}
