"use client";

// AI explanation box used on several viability steps, plus the optional key field.

import { useEffect, useState } from "react";
import { askAI, getUserAIKey, setUserAIKey, type AIRequest } from "@/lib/ai";

export function AiKeyField() {
  const [key, setKey] = useState("");
  const [saved, setSaved] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read the stored key once in the browser
  useEffect(() => setKey(getUserAIKey()), []);
  return (
    <details className="ai-key">
      <summary>AI settings {key ? "(your key is set)" : "(uses the server key if there is one)"}</summary>
      <p className="muted small">
        Paste a Google Gemini API key (free from Google AI Studio) to get live answers. If the server already has one, leave this empty. It stays in this browser and is sent only to this
        app&apos;s own server. Without a key, the app uses its built-in rules and says so.
      </p>
      <div className="row">
        <input type="password" autoComplete="off" value={key} onChange={(e) => { setKey(e.target.value); setSaved(false); }} placeholder="Gemini API key" aria-label="Gemini API key" style={{ flex: 1 }} />
        <button className="btn ghost" type="button" onClick={() => { setUserAIKey(key.trim()); setSaved(true); }}>Save key</button>
        {saved && <span className="muted" role="status">Saved.</span>}
      </div>
    </details>
  );
}

export function AiExplain({ label, request, onResult }: { label: string; request: () => AIRequest; onResult?: (data: unknown) => void }) {
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [mock, setMock] = useState(false);
  const [err, setErr] = useState<string | undefined>();
  return (
    <div className="ai out">
      <div className="row" style={{ marginTop: 0 }}>
        <button className="btn" type="button" disabled={busy} onClick={async () => {
          setBusy(true);
          const res = await askAI(request());
          const d = res.data as { summary?: unknown } | undefined;
          setText(typeof d?.summary === "string" ? d.summary : res.text); setMock(res.isMock); setErr(res.error); setBusy(false);
          if (res.data !== undefined) onResult?.(res.data);
        }}>
          {busy ? "Thinking…" : label}
        </button>
        {text && <span className="pill">{mock ? `Offline rules${err && err !== "no-key" ? ` (${err})` : ""}` : "Gemini"}</span>}
      </div>
      {text && <div className="ai-text">{text.split(/\n+/).map((l, i) => <p key={i}>{l.replace(/^[-*]\s*/, "• ")}</p>)}</div>}
    </div>
  );
}
