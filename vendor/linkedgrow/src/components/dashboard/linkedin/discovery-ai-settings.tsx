"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Panel, PanelTitle } from "@/components/dashboard/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AGENT_PROVIDERS, LINKEDIN_DISCOVERY_PROVIDERS } from "@shared/ai-models.ts";

const URL = "/api/linkedin/discovery-ai";
const LABELS = { anthropic: "Claude", openai: "OpenAI (ChatGPT)", google: "Gemini" };
type Provider = "default" | keyof typeof LABELS;
type Settings = { provider: Provider; model: string | null; hasKey: boolean };

export function DiscoveryAiSettings() {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [provider, setProvider] = useState<Provider>("default");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(URL, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const settings: Settings = await res.json();
        setSaved(settings);
        setProvider(settings.provider);
        setModel(settings.model ?? "");
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!saved) return null;
  const hasStoredKey = saved.hasKey && provider === saved.provider;
  const changed = provider !== saved.provider || model.trim() !== (saved.model ?? "") || Boolean(apiKey.trim());

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const res = await fetch(URL, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, model, ...(apiKey.trim() ? { apiKey } : {}) }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Could not save the settings.");
      setSaved(result);
      setModel(result.model ?? "");
      setApiKey("");
      setMessage("Saved. The worker will use these settings for LinkedIn discovery.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the settings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <PanelTitle description="Choose which AI prioritizes LinkedIn searches and scores leads. It may process public profile and post excerpts.">
        LinkedIn discovery AI
      </PanelTitle>
      <form onSubmit={save} className="max-w-lg space-y-4">
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Provider</span>
          <select
            className="block w-full rounded-xl border border-border bg-card px-3 py-2"
            value={provider}
            disabled={busy}
            onChange={(event) => {
              const selected = event.target.value as Provider;
              setProvider(selected);
              setModel(selected === saved.provider ? saved.model ?? "" : "");
              setApiKey("");
              setMessage("");
              setError("");
            }}
          >
            <option value="default">Use existing agent AI</option>
            {LINKEDIN_DISCOVERY_PROVIDERS.map((id) => <option key={id} value={id}>{LABELS[id]}</option>)}
          </select>
        </label>
        {provider !== "default" && (
          <>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Provider API key</span>
              <Input type="password" autoComplete="off" value={apiKey} disabled={busy}
                onChange={(event) => setApiKey(event.target.value)}
                required={!hasStoredKey} placeholder={hasStoredKey ? "Key saved. Enter a new key to replace it." : "Enter your provider API key"} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Model ID (optional)</span>
              <Input value={model} maxLength={80} disabled={busy} onChange={(event) => setModel(event.target.value)}
                placeholder={AGENT_PROVIDERS[provider].fast} />
            </label>
          </>
        )}
        <Button type="submit" disabled={busy || !changed}>{busy ? "Saving…" : "Save discovery AI"}</Button>
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
    </Panel>
  );
}
