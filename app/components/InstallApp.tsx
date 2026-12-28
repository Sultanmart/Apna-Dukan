"use client";
import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
export default function InstallApp() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const onPrompt = (event: Event) => { event.preventDefault(); setPromptEvent(event as InstallPromptEvent); };
    const onInstalled = () => { setInstalled(true); setPromptEvent(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (window.matchMedia("(display-mode: standalone)").matches) setInstalled(true);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  if (installed) return null;
  return <div className="mx-auto mt-3 max-w-7xl px-3 sm:px-5">
    {promptEvent ? <button onClick={async () => { await promptEvent.prompt(); const result = await promptEvent.userChoice; if (result.outcome === "accepted") setPromptEvent(null); }} className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-800 px-4 py-3 font-bold text-white shadow-sm"><Download size={18}/> Install Apna Dukan App</button> :
    <div className="flex items-center justify-between gap-3 rounded-xl border border-green-100 bg-green-50 p-3 text-sm"><span className="font-medium text-green-950">Apna Dukan ko home screen par install karein</span><button onClick={() => setShowHelp(v => !v)} className="shrink-0 font-bold text-green-800">How to install</button></div>}
    {showHelp && <div className="mt-2 rounded-xl bg-white p-3 text-sm shadow"><button onClick={() => setShowHelp(false)} className="float-right"><X size={16}/></button><b>Android Chrome:</b> Browser ke ⋮ menu par tap karein, phir "Install app" ya "Add to Home screen" chunein. <br/><b>iPhone Safari:</b> Share button → Add to Home Screen.</div>}
  </div>;
}