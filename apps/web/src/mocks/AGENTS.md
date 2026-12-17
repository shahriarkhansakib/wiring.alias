# AGENTS.md: apps/web/src/mocks

The demo's fixtures: the only folder with demo data. Only `src/lib/data/` may import it
(`pnpm lint:arch`); files here may import each other and `@alias/contracts`. Read the root
`AGENTS.md` and [`docs/screen-map.md`](../../../../docs/screen-map.md) ("Demo personas and data
story") first.

## What it does

| File | What it holds |
| --- | --- |
| `demo-clock.ts` | `BASE_TIME` (1 Nov 2026, 10:00 Dhaka) and `addMinutes`, which always prints `+06:00`. |
| `personas.ts` | Farzana Akter (client), Tanvir Hasan (operator), Nusrat Jahan (admin), plus hidden client owners Rashed Karim, Tariq Mahmud, Kamrul Islam, Nadia Chowdhury, Samira Rahman, Fahim Ahmed, and Mahmudul Hasan (used by the mocked business fixtures until B2–B5 migrate them). |
| `organisations.ts` | Nine client organisations (Kanchan Bake House, Kanchan Catering, Shapla Weaves, Padma Pottery House, Sreemangal Leaf Co., Karnafuli Leatherworks, Banani Botanicals, Uttara Fitwear, Gazipur Green Nursery; D2); the fake ad account each can connect; `emptyClientFacts`. |
| `kanchan-catering.ts` | Its `whatsapp` conversation, `waiting_for_staff`. No run. |
| `shapla-weaves.ts` | Its finished run 1: `messenger` conversation, brief, plan, creatives, live campaign, metrics, insight, knowledge facts, Meta connected, `shaplaClientFacts`. |
| `padma-pottery.ts` | Client #1 (`website`, `ai_handling`, no run yet, partial `padmaClientFacts`, 1 chat fact). Unassigned. |
| `sreemangal-leaf.ts` | Client #2 (`website`, `waiting_for_staff`, run 1 at `brief`, Brief v1 `staff_review`, `sreemangalClientFacts`, 1 chat fact). Assigned to Tanvir. |
| `karnafuli-leather.ts` | Client #3 (`website`, `staff_handling` held/read by Nusrat, run 1 at `brief`, Brief v1 `changes_requested` + v2 `staff_review`, `karnafuliClientFacts`, 1 chat fact). Assigned to Nusrat. |
| `banani-botanicals.ts` | Client #4 (`instagram`, `ai_handling` read by Nusrat, run 1 at `brief`, Brief v1 `client_review`, `bananiClientFacts`, 1 chat fact). Assigned to Nusrat. |
| `uttara-fitwear.ts` | Client #5 (`instagram`, `waiting_for_staff`, run 1 at `plan`, Brief v1 `approved` + BudgetPlan v1 `staff_review`, `uttaraClientFacts`, 2 facts). Unassigned. |
| `gazipur-nursery.ts` | Client #6 (`whatsapp`, `staff_handling` held/read by Tanvir, run 1 at `creatives`, Brief v1 + BudgetPlan v1 `approved`, CreativeSet v1 `staff_review`, `gazipurClientFacts`, 2 facts). Assigned to Tanvir. |
| `start-state.ts` | `createStartState()`: the `start` checkpoint, assembled from the files above (including seeded `clientFacts` and read records for Nusrat on Karnafuli/Banani and Tanvir on Gazipur). |
| `intake-script.ts` | The AI's four intake questions and quick replies, and its canned replies. |
| `scripted-outputs.ts` | What the "AI" produces in the story: brief v1 and v2, `kanchanBakeHouseFactsAfterIntake`, the plan, four creatives, the results, the insight, the knowledge facts. |
| `story-script.ts` | The ordered story steps with a marker per checkpoint. |

The creative images are SVG illustrations in `apps/web/public/demo/` (Q4): four for Kanchan Bake
House (two 1:1 Feed, two 9:16 Story), two for Shapla Weaves, and four for Gazipur Green Nursery
(two 1:1 Feed, two 9:16 Story).

## How it works

- **`start` plus the story.** `start` is hand-written here. Every other checkpoint is built by
  `src/lib/data/checkpoints.ts`, which replays `storyScript` through the data layer's actions up to
  the checkpoint's marker. To change a checkpoint, change the fixtures or the script, never a
  copy of a later state.
- **Steps never name generated ids.** The replay finds the intake conversation and the story
  organisation's current run itself, so adding a fixture record can't break the script.
- **Times** are `BASE_TIME` plus or minus an offset (`minutesFromBase`, `daysFromBase`). Nothing
  reads the real clock.
- **Ids.** Fixture records use readable ids that name what they are (`org-kanchan-bake-house`,
  `brief-shapla-1-v1`, `message-kanchan-catering-2`). Records the data layer creates get
  `<prefix>-<n>` with a plain number (`brief-2`). The shapes differ, so they can't collide, and
  `nextId` also skips any id that is already taken. Keep fixture ids in the readable shape: never
  write a fixture id like `brief-2`.
- **Fictional only** (D1): invented people and businesses, emails on the reserved `.example`
  domain, fake ad account ids. The SVGs are flat shapes and the product name in each business's
  own colours; nothing may look like a real brand, person or ad.
- The story's numbers (the plan split, the metrics) are the map's exactly; `checkpoints.test.ts`
  checks them, including the derived CTR (2.04%) and CPC (৳7.65).

## Why

Replaying one script keeps every checkpoint consistent with the real actions (Q3), and a fixed
clock and fixed ids make every replay byte-identical, so tests and screenshots are stable.
