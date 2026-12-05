"use client";

// Shared app state: the business profile plus each module's result.
// Saved in the browser (localStorage) so the demo survives a refresh. No backend yet.

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { BusinessProfile, CostOptimisationResult, ViabilityResult } from "./types";
import { EMPTY_PROFILE, SAMPLE_PROFILE, STUB_COST_RESULT } from "./sample-data";

interface AppState {
  profile: BusinessProfile;
  cost: CostOptimisationResult | null;
  viability: ViabilityResult | null;
}

interface Store extends AppState {
  ready: boolean;
  saveProfile: (p: BusinessProfile) => void;
  loadSample: () => void;
  saveCost: (c: CostOptimisationResult) => void;
  saveViability: (v: ViabilityResult) => void;
  reset: () => void;
  /** Switching cost for the viability module: the real result if module A has run, else the stub. */
  switchingCost: () => CostOptimisationResult;
}

const KEY = "halal-platform:v1";
const INITIAL: AppState = { profile: EMPTY_PROFILE, cost: null, viability: null };
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(INITIAL);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time load from browser storage
      if (raw) setState({ ...INITIAL, ...JSON.parse(raw) });
    } catch {
      /* storage unavailable: start empty */
    }
    setReady(true);
  }, []);

  const update = useCallback((patch: Partial<AppState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const store: Store = {
    ...state,
    ready,
    saveProfile: (p) => update({ profile: { ...p, updatedAt: new Date().toISOString() } }),
    loadSample: () => update({ profile: { ...SAMPLE_PROFILE, updatedAt: new Date().toISOString() } }),
    saveCost: (c) => update({ cost: c }),
    saveViability: (v) => update({ viability: v }),
    reset: () => update(INITIAL),
    switchingCost: () => state.cost ?? STUB_COST_RESULT,
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside <StoreProvider>");
  return s;
}
