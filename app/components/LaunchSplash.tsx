"use client";

import { useEffect, useRef, useState } from "react";

export default function LaunchSplash() {
  const [visible, setVisible] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const seenKey = "apna-dukan-welcome-shown";
    if (window.sessionStorage.getItem(seenKey) === "1") return;
    window.sessionStorage.setItem(seenKey, "1");
    setVisible(true);
    // Intentionally keep this timeout through React Strict Mode effect replay.
    window.setTimeout(() => setVisible(false), 1900);
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-white px-6 text-center" role="status" aria-label="Welcome to Sultan Kirana Store">
      <div className="flex flex-col items-center">
        <img src="/logo.webp" alt="Apna Dukan" className="h-28 w-28 object-contain sm:h-36 sm:w-36" />
        <p className="mt-4 text-lg font-extrabold tracking-wide text-green-800 sm:text-xl">Welcome to Sultan Kirana Store</p>
        <span className="mt-4 h-1 w-16 overflow-hidden rounded-full bg-green-100"><span className="block h-full w-full origin-left animate-[splash-progress_1.7s_ease-in-out_forwards] rounded-full bg-green-600" /></span>
      </div>
      <style jsx>{`@keyframes splash-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }`}</style>
    </div>
  );
}
