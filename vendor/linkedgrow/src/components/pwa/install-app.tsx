"use client";

import { useEffect, useState } from "react";
import { Check, Download, Loader2 } from "lucide-react";

type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const update = () => setInstalled(standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    const ready = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
      setMessage("");
    };
    const complete = () => {
      setInstalled(true);
      setPrompt(null);
      setHelp(false);
      setMessage("CIT is installed. Open it from your apps.");
    };
    update();
    standalone.addEventListener("change", update);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", complete);
    return () => {
      standalone.removeEventListener("change", update);
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);

  async function install() {
    if (!prompt) {
      setHelp(value => !value);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await prompt.prompt();
      const result = await prompt.userChoice;
      setMessage(result.outcome === "accepted" ? "Installation accepted. Follow your browser to finish." : "Installation cancelled. You can install CIT later.");
    } catch {
      setHelp(true);
      setMessage("Use your browser menu to install CIT.");
    } finally {
      setPrompt(null);
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-700">
      <button type="button" onClick={install} disabled={installed || busy}
        aria-expanded={help} aria-controls="cit-install-help"
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 disabled:cursor-default disabled:opacity-70 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : installed ? <Check className="h-5 w-5" /> : <Download className="h-5 w-5" />}
        {installed ? "CIT is installed" : busy ? "Opening installer…" : "Install CIT"}
      </button>
      <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">Your workspace and LinkedIn tools in one app window.</p>
      {message && <p role="status" className="mt-3 text-sm text-slate-600 dark:text-slate-300">{message}</p>}
      {help && <div id="cit-install-help" className="mt-3 space-y-2 rounded-xl border border-slate-200 p-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
        <p className="font-semibold">Install from your browser</p>
        <p>Chrome or Edge: open the browser menu and look for Install CIT, Install this site as an app, or Apps.</p>
        <p>iPhone or iPad: in Safari, tap Share → Add to Home Screen. On Mac, use Safari’s File → Add to Dock.</p>
        <p>If CIT is already installed, open it from your system’s apps. If your browser has no install option, try Chrome or Edge.</p>
        <p className="text-xs">Keep CIT’s local services running to use the installed app. Installation does not start the server.</p>
      </div>}
    </div>
  );
}
