# HalalPath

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

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. On the profile page, click **Load sample business** to fill in demo data.

Other commands: `npm run build` (production build, also type-checks), `npm run lint`.

## Deploy a preview

The easiest option is Vercel: import the GitHub repo at vercel.com/new and accept the defaults. No environment variables are needed yet.

## Notes

- This is Next.js 16 (App Router, Turbopack, Cache Components on). `AGENTS.md` is written by Next.js for AI coding tools; leave it in.
- Keep personal data out of the demo: use made-up names for staff.
