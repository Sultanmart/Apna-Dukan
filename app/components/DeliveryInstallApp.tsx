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
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const result = await promptEvent.userChoice;
    if (result.outcome === "accepted") setPromptEvent(null);
  }

  if (installed) return null;

  return (
    <section className="mt-4 w-full rounded-xl">
      {promptEvent ? (
        <button onClick={install} className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-800 px-4 py-3 font-bold text-white shadow-sm">
          <Download size={19} /> Install Apna Dukan Delivery App
        </button>
      ) : (
        <div className="rounded-xl border border-green-100 bg-green-50 p-3 text-center text-sm text-green-950">
          <p className="font-semibold">Apna Dukan Delivery ko mobile mein app ki tarah install karein</p>
          <button type="button" onClick={() => setShowHelp(v => !v)} className="mt-2 font-bold text-green-800 underline">
            Install kaise karein?
          </button>
          {showHelp && (
            <p className="mt-2 text-left text-xs leading-5">
              Android Chrome: upar ⋮ menu kholein aur “Install app” ya “Add to Home screen” chunein.
              iPhone Safari: Share button → “Add to Home Screen” chunein.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
