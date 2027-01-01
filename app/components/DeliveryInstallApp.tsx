"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function DeliveryInstallApp() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    // The delivery login route is outside /delivery, so explicitly select its
    // own manifest instead of inheriting the customer app manifest.
    let manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const previousHref = manifest?.getAttribute("href") || null;
    if (!manifest) {
      manifest = document.createElement("link");
      manifest.rel = "manifest";
      document.head.appendChild(manifest);
    }
    manifest.href = "/delivery/manifest.webmanifest";

    const checkInstalled = () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      setInstalled(standalone);
    };
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
      setShowHelp(false);
    };

    checkInstalled();
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      if (manifest) {
        if (previousHref) manifest.href = previousHref;
        else manifest.remove();
      }
    };
  }, []);

  async function install() {
    if (!promptEvent) {
      setShowHelp(true);
      return;
    }
    try {
      await promptEvent.prompt();
      const result = await promptEvent.userChoice;
      if (result.outcome === "accepted") {
        setPromptEvent(null);
        setShowHelp(false);
      }
    } catch {
      setShowHelp(true);
    }
  }

  if (installed) return null;

  return (
    <section className="mt-4 w-full rounded-xl">
      <button type="button" onClick={install} className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-800 px-4 py-3 font-bold text-white shadow-sm">
        <Download size={19} /> Install Apna Dukan Delivery App
      </button>
      {showHelp && (
        <div className="mt-2 rounded-xl border border-green-100 bg-green-50 p-3 text-center text-sm text-green-950">
          <p className="font-semibold">Chrome se Delivery App install karein</p>
          <p className="mt-1 text-left text-xs leading-5">
            Chrome ke upar ⋮ menu kholein → “Install app” chunein. Agar “Install app” na dikhe, “Add to Home screen” chunein. Install ke baad Home Screen par “Apna Delivery” icon se kholein.
          </p>
          <button type="button" onClick={() => setShowHelp(false)} className="mt-2 font-bold text-green-800 underline">Band karein</button>
        </div>
      )}
    </section>
  );
}
