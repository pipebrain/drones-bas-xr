# VR (Quest 3)

Everything the headset needs is in this folder. No file of the simulator itself is changed: this layer wraps it from
outside, so the original can be updated, and this can be merged, without conflicts.

- **Build with VR:** `pnpm --dir apps/fly exec vite build --config vite.vr.config.ts`. It is the normal build, started from
  `src/vr/main.ts` in place of `src/main.ts`. The normal build (`vite build`) has no VR in it.
- **Only in a headset's own browser** (`headset.ts`). On a computer the VR build runs the original code.

| File | What |
|---|---|
| `main.ts` | the start: the layer first, then the simulator's own `main.ts` |
| `install.ts` | the few places where the simulator is wrapped, all of them |
| `feature.ts` | the Enter VR button, A/X, B/Y, the report line |
| `xr-session.ts` | the VR session on the renderer; puts everything back when it ends |
| `hands.ts` | hands the flight to the controllers and back |
| `vr-pilot.ts`, `xr-pad.ts`, `xr-view.ts` | the rules: landing, sticks, level horizon |

Some members it uses are private to their classes. They are read as `object['name']`, which the typecheck still
checks: if an update renames one, `pnpm -r typecheck` says where.
