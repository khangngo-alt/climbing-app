# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Topout is a bouldering log with filmed attempts, captions, music and a gym feed. Vite + React 19 + TypeScript + Tailwind 4, client-only (no server or accounts), intended to be wrapped as an iPhone app with Capacitor.

## Commands

    npm run dev          # Vite dev server, usually http://localhost:5173
    npm run typecheck    # tsc --noEmit (covers src, tests, vite.config.ts)
    npm test             # Node's built-in test runner, no Jest/Vitest
    npm run build        # typecheck, then build to dist/

    # single test, by name pattern
    node --experimental-strip-types --test --test-name-pattern="streak" tests/logic.test.ts

    # end-to-end click-through; needs Google Chrome and `pip install playwright`
    npm run build && python3 scripts/e2e.py
    URL=http://localhost:5173/ python3 scripts/e2e.py   # against a running dev server

There is no linter. The e2e script tests `dist/`, so rebuild first. It is one sequential flow (no way to run a single step), writes screenshots to `dist/screenshots`, and fails on any browser console error or warning.

`npm run ios` (build, `cap sync`, open Xcode) only works after the one-time Capacitor setup in README.md; the Capacitor packages and `ios/` folder are not in the repo.

## Architecture

**State.** All persistent data is one `AppState` (`src/types.ts`), changed only by dispatching an `Action` to the pure `reducer` in `src/lib/logic.ts`. `StoreProvider` (`src/lib/store.tsx`) writes the whole state to localStorage on every change. `parseState` discards saved data whose `version` isn't 1 or that lacks the expected arrays, so changing the state's shape needs a migration there or users lose their log. Problem and attempt actions only affect the active session.

**`logic.ts` must stay pure, with type-only imports.** The tests load it directly in Node with type stripping, so a runtime import of React, browser APIs or an extensionless local module breaks `npm test`. Tests import with explicit `.ts` extensions.

**Video.** State holds only a `VideoRef`: a bundled demo clip or the name of a blob in IndexedDB (`src/lib/videoStore.ts`, with an in-memory fallback). `useVideoSource` resolves a ref to a URL (`undefined` = loading, `null` = gone). Clips are never deleted explicitly: after each state change the store diffs `referencedVideos(state)` and deletes files that dropped out. Any new place in `AppState` that holds a `VideoRef` must be added to `referencedVideos`, or its clip can be deleted while still in use.

**Navigation.** No router. `src/lib/nav.tsx` holds the current tab (feed, climb, me), the page inside the feed (`feedTab`: friends, groups, gyms), the page inside the Me hub (`hubSection`: log, gym, me; components in `src/screens/hub/`) and at most one overlay (record, compose, comments, watch), and `src/App.tsx` maps them to screens. The tab screen stays mounted but invisible beneath an overlay to keep its scroll position. `activeClip` in nav ensures only one clip plays at a time; changing tab or opening an overlay clears it.

**Feed pages.** There is no friends list yet: Friends shows posts from the user's home gym plus their own posts from any gym (filtered in `FeedScreen`). Groups, Gyms, notifications and messages are placeholders.

**Recording flow.** `ClimbScreen` → `RecorderScreen` (countdown, `CameraPanel`, review) → `saveVideo` → `addAttempt` → if sent, optionally `ComposeScreen` with a `Draft` → `addPost`.

**Sample social data.** Gyms and other climbers are hardcoded in `src/data/seed.ts`; seed posts are copied into state at onboarding. The user's own id is the constant `ME`. User-written text that gets posted goes through `isObjectionable` first.

## Conventions

- Reference files in `public/` through `import.meta.env.BASE_URL` (see `src/data/media.ts`). The build uses relative paths (`base: './'`) so it works inside the iPhone app.
- Colors are Tailwind theme tokens defined in `src/index.css` (`bg-card`, `text-muted`, `border-line`).
- The e2e script finds elements by visible text and `aria-label`, so changing UI copy or labels means updating `scripts/e2e.py`.
- Use `useDialog` (`src/components/Dialog.tsx`) for alerts and confirmations.
- The app has never been run on a real iPhone; desktop Chrome passing says nothing about camera, recording or playback there.
