# Kami Ber-Halal

A web app for Malaysian F&B businesses with two tools:

- **Cost to go halal** (module A): find the cheapest way to meet JAKIM halal requirements.
- **Is it worth it?** (module B): estimate whether halal certification pays for itself.

Built for the ATOX × TAMAPUSC Malaysia AI Hackathon 2026. All numbers in the code are placeholders and the sample business and staff are fictional.

## Who owns what

| Area | Owner | Files |
| --- | --- | --- |
| Module A: Cost to go halal | teammate | `modules/cost/**`, `app/cost/**` |
| Module B: Is it worth it? | chow | `modules/viability/**`, `app/viability/**` |
| Shared (talk before changing) | both | `lib/**`, `components/**`, `app/profile/**`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css` |

Work in your own folders and you will not get merge conflicts. If you need a new shared field, add it to `lib/types.ts` and tell the other person.

## How the pieces connect

```
Business profile (/profile)  ──►  Module A (/cost/...)  ──►  totalSwitchingCostRM
        │                                                        │
        └──────────────────────►  Module B (/viability/...)  ◄───┘  ROI and payback
```

- `lib/types.ts`: the shared data model (`BusinessProfile`, `CostOptimisationResult`, `ViabilityResult`).
- `lib/store.tsx`: shared state, saved in the browser's localStorage. Use `useStore()` in any client component.
  - `profile`, `saveProfile()`, `loadSample()`
  - `cost`, `saveCost()`: module A writes its result here.
  - `switchingCost()`: module B reads module A's result. Until module A has run, it returns a placeholder (`STUB_COST_RESULT` in `lib/sample-data.ts`).
  - `viability`, `saveViability()`
- `lib/finance.ts`: `rm()` formats ringgit, `roi()` works out payback months and first-year ROI.
- `lib/ai.ts`: `askAI()` is a mock. Swap in a real model there (through a server route, never with a key in client code).
- `components/ModuleShell.tsx`: the step rail and Back/Next buttons used by both modules.
- `components/Todo.tsx`: the yellow "To build" boxes. Delete each one when its part is done.

Each module has the same layout:

```
modules/<name>/
  steps.ts                        step list (slug, title, summary): the routes come from this
  logic.ts                        stubbed functions: replace the bodies, keep the signatures
  components/<Name>Steps.tsx      one React component per step
  components/<Name>StepPage.tsx   wraps the step in ModuleShell
```

To add or rename a step, edit `steps.ts` and add a component with the same slug in `<Name>Steps.tsx`.

## Module B: how the viability estimate works

1. **Business details** (`modules/viability/business.ts`): extra answers (customers a day, bill, margin, pork/alcohol sales, regulars who might leave), a name-based menu screen and "sales at risk".
2. **Certification cost** (`certification.ts`): JAKIM fees (RM 20 + RM 100 for food premises), the switching cost from module A, profit lost while JAKIM processes the application, and monthly costs (Muslim staff on every shift, Halal Supervisor, certified ingredients). Low / likely / high ranges with sources.
3. **Sales uplift** (`uplift.ts`, `data/`): Muslim share of the area from DOSM (all districts, Klang Valley parliamentary seats, matched to Census 2020 religion by state), nearby halal competition (OpenStreetMap snapshot for Bukit Jalil, or the owner's count).
4. **Market survey** (`logic.ts`): says whether a survey is worth paying for, simulates answers (MOCK), and replaces the phase 3 assumptions with measured ones.
5. **Verdict** (`verdict.ts`): stay / pork-free / certified, payback, first-year ROI, break-even points and what swings the answer.

AI: `app/api/ai/route.ts` calls Google Gemini (gemini-3.5-flash, falls back to flash-lite). Set `GEMINI_API_KEY` in `.env.local` (gitignored; never commit it), or paste a key under "AI settings" in the app. With no key, every AI box shows rule-based text marked "Offline rules".

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. On the profile page, click **Load sample business** to fill in demo data.

Other commands: `npm run build` (production build, also type-checks), `npm run lint`.

## Deploy a preview

The easiest option is Vercel: import the GitHub repo at vercel.com/new and accept the defaults. Set `GEMINI_API_KEY` in the Vercel project settings for live AI answers.

## Notes

- This is Next.js 16 (App Router, Turbopack, Cache Components on). `AGENTS.md` is written by Next.js for AI coding tools; leave it in.
- Keep personal data out of the demo: use made-up names for staff.
