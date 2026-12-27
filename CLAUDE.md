# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Topout is a bouldering log with filmed attempts, captions, music and a gym feed. Vite + React 19 + TypeScript + Tailwind 4, with Supabase for accounts, data and clips, and a demo that needs no account. Intended to be wrapped as an iPhone app with Capacitor.

## Commands

    npm run dev          # Vite dev server, usually http://localhost:5173
    npm run typecheck    # tsc --noEmit (covers src, tests, vite.config.ts)
    npm test             # Node's built-in test runner, no Jest/Vitest
    npm run build        # typecheck, then build to dist/

    # single test, by name pattern
    node --experimental-strip-types --test --test-name-pattern="streak" tests/logic.test.ts

    # end-to-end click-through; needs Google Chrome and Playwright (the verify skill sets up .venv)
    npm run build && .venv/bin/python scripts/e2e.py
    .venv/bin/python scripts/screens.py                 # screenshots at every iPhone size; `screens.py se max` does just those
    URL=http://localhost:5173/ .venv/bin/python scripts/e2e.py   # against a running dev server

There is no linter. `/verify` runs every check, and a Stop hook in `.claude/settings.json` runs the type check and unit tests whenever Claude finishes. The e2e script tests `dist/`, so rebuild first. It runs fourteen independent flows, several at a time (`.venv/bin/python scripts/e2e.py music` runs one): ten in the demo, and `cloud`, `messages`, `account` and `offline` with accounts. It fakes Apple's songs, the gym map and Supabase (`scripts/fake_supabase.py`, which must answer any new kind of request the app makes), writes screenshots to `dist/screenshots`, and fails on any browser console error or warning.

`npm run ios` (build, `cap sync`, open Xcode) only works after the one-time Capacitor setup in README.md; the Capacitor packages and `ios/` folder are not in the repo.

## Architecture

**Two modes.** `useAccount()` (`src/lib/account.tsx`) says who's here: `out` (shows `AuthScreen`), `demo` (sample people, everything on the device), or `in` (real people only). Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` there's only the demo. In components, `useStore().cloud` is null in the demo; use it to pick wording and behavior, and keep both honest. Get other people from `useClimbers`, never from `seed.ts` directly. Each account has its own saved copy and its own `StoreProvider` (keyed by uid).

**Cloud sync.** `dispatch` runs the reducer, then `opsFor(before, after)` in `src/lib/cloudMap.ts` compares the two states and lists the database writes. So new actions need no sync code, but a new *kind* of data needs a place in `opsFor`, `cloudData` and `fetchAccount`. `src/lib/cloudSync.ts` (the only file that touches tables) sends writes in order from a queue in localStorage and applies the server's data only when that queue is empty. Every write must be safe to repeat. In the app you're always `ME`; `cloudMap.ts` is the only place that swaps in the real id, and `friends` for the database's `everyone`. `cloudMap.ts` is pure like `logic.ts`. Saving the profile is the exception: `EditProfileScreen` waits for the answer, because a username can be taken.

**Database.** `supabase/schema.sql` is the whole schema, run by hand in Supabase's SQL Editor; it must stay safe to run again. `create table if not exists` won't add a column to a table that's already there, so add an `alter table ... add column if not exists` as well. Row Level Security is the only protection, since the app's key is public. `tests/schema.test.ts` runs that file in PGlite, tries to read other people's data, and feeds it the app's own writes. `profiles.email` and `phone` are blocked by column grants, so `select('*')` on `profiles` fails; your own come from `my_profile()`. `video_url` holds a storage path in the owner's folder, not a link.

**State.** All persistent data is one `AppState` (`src/types.ts`), changed only by dispatching an `Action` to the pure `reducer` in `src/lib/logic.ts` (moving demo climbs into an account is the one exception). `StoreProvider` (`src/lib/store.tsx`) writes the whole state to localStorage on every change. `parseState` discards saved data whose `version` isn't 1 or that lacks the expected arrays, so changing the state's shape needs handling there or users lose their log. Fields added later are filled in by `upgrade` in the same file. Problem and attempt actions only affect the active session.

**`logic.ts` must stay pure, with type-only imports.** The tests load it directly in Node with type stripping, so a runtime import of React, browser APIs or an extensionless local module breaks `npm test`. Tests import with explicit `.ts` extensions.

**Video.** State holds only a `VideoRef`: a bundled demo clip, a `cloud` file in Supabase Storage, or the name of a blob in IndexedDB (`src/lib/videoStore.ts`, with an in-memory fallback). `useVideoSource` resolves a ref to a URL (`undefined` = loading, `null` = gone). Clips are never deleted explicitly: after each state change the store diffs `referencedVideos(state)` and deletes files that dropped out. Any new place in `AppState` that holds a `VideoRef` must be added to `allVideos` in `logic.ts`, or its clip can be deleted while still in use. With an account, the store uploads clips used by posts and drafts after the post itself is saved, then `clipUploaded` swaps the ref everywhere. Clips that are only in the log are never uploaded.

**Navigation.** No router. `src/lib/nav.tsx` holds the current tab (feed, climb, me), the page inside the feed (`feedTab`: friends, groups, gyms), the page inside the Me hub (`hubSection`: me, log, gym; components in `src/screens/hub/`) and a `stack` of overlays (full screens, or a bottom `sheet`/`group`/`comments`/`sendClimb`, which leaves what's behind it visible), and `src/App.tsx` maps them to screens. The tab screen stays mounted but invisible beneath an overlay to keep its scroll position. Opening most overlays replaces the stack; `opened` in `nav.tsx` lists the few that go on top and come back (messages → chat → climb → comments). Covered overlays stay mounted, hidden and `inert`. `climb` with `single` shows one post by anyone, as opened from a message. `activeClip` in nav ensures only one clip plays at a time; changing tab or opening an overlay clears it.

**Social features.** In the demo, other climbers and public groups are samples in `src/data/seed.ts`, and the feed shows `friendIds` plus the user's own. With an account, the first feed tab is For You: the 50 newest shared posts from everyone. The leaderboard counts shared posts there, because logs are private. The Gyms page shows `gymPosts`: shared climbs filmed at your home gym, or by people whose home gym it is. `gym_feed()` in the schema fetches them, matching gyms by name. Posts loaded only for that page or a message are listed in `notInFeed`, so For You leaves them out. Notifications are a placeholder. Likes are stored as `Post.bumps` (they began as fist bumps). Comment likes exist only in the demo.

**Messages.** One to one: `state.messages`, plus `chats` (read and deleted up to when), `acceptedIds` and `openTo`. A stranger may send one message until the other person adds, accepts or answers them. `can_message()` in the schema enforces that; `mayWrite` in `logic.ts` mirrors it for the UI, so change both. The server sets a message's time, and nobody can edit or delete one (that would get around the limit); deleting a conversation only sets your own `clearedAt`. New messages arrive over realtime through `receiveMessage`, without reloading the account. A sent climb is only an id: whoever can't see the post sees "This climb isn't available". Sending goes through `useSendMessage`.

**Climb details.** `DetailsScreen` serves new climbs, saved drafts (`draftId`) and posted climbs (`postId`, from a post's menu). `editPost` also updates the log entry made with the post (`Post.problemId`), but never replaces attempts added to it since. Changing the gym moves the climb in the log as well (`moveClimb`). Posts shared from a session have no `problemId`, so editing them leaves the log alone. A post with `audience: 'me'` shows only on the user's profile.

**Profile grid.** The Me page is a grid of your posts and drafts (`myClimbs` in `src/lib/grid.ts`, pure and tested), with pinned posts (`Post.pinnedAt`) first. A tile opens `ClimbView`, a scroll-snapping column with one page per climb: the clip in a card that takes the height left over, with the buttons and words below it, never over it. When a swipe settles, `nav.showClimb` makes that page the open climb. Only the open page and its neighbors have content, and the order is fixed on opening, so pinning doesn't move the page. `usePostMenu`, `useDraftActions` and `PostActions` hold what it shares with `PostCard` and `DraftsSheet`.

**Feed posts.** What surrounds a clip (`ClipHeader`, `ClipFooter`, `PostWords` in `PostParts.tsx`) is shared by `PostCard` and `ClimbView`. `PostCard` runs edge to edge: name and song over the top of the clip, `ClimbSummary` (gym, grade, outcome, tries) over the bottom, words below. The player writes the song line itself (`MusicLine`, placed by `musicAt`, usually `songAt`), because only it knows whether the song is playing. Upright clips fill their box, on the climb page too. Sideways ones are shown whole, with `ClipBlur` (a tiny canvas copy of the clip) behind them instead of black bars. Muting a post's music lasts until the app is reopened.

**Tapping a clip.** One tap pauses, a double tap toggles the like. So where a clip can be liked, pausing waits 280 ms for a second tap (`ClipPlayer`'s `double`); resuming and key presses don't wait.

**Deleting and signing out.** `deletePost` moves the user's post to `state.trash`, which `referencedVideos` counts, so its clip survives until `deleteForever` or `emptyOldTrash` (30 days, checked when the app opens). In the demo, `signOut` only sets `signedOut`; nothing is erased, and `WelcomeBack` shows instead of the app. With an account, signing out goes through `useAccount().signOut` and clears that account's copy from the device. The support address and Discord link in `src/data/rules.ts` are unset, so the app says "coming soon".

**Profile.** `photo` is a 256px JPEG data URL in the demo, and a link to the public `avatars` bucket with an account. `upgrade` must keep profile fields it doesn't know about.

**Drafts.** `state.drafts` holds unposted climbs, and `referencedVideos` counts their clips. Posting a draft passes `draftId` to `postClimb`/`addPost`, so the draft goes in the same step the post appears; doing it in two steps could delete the clip.

**Capture flow.** + opens the `capture` overlay: `RecorderScreen` (film or pick a clip, trim) → `DetailsScreen` with a `Draft` → `postClimb`, which adds the post and logs its attempts (running session, else today's latest at that gym, else a new one). The same `RecorderScreen` with a `problemId` records an attempt inside a session (`ClimbScreen`, reached from the camera's Session button) → `addAttempt` → optionally `DetailsScreen` with `logged: true` → `addPost`, so it isn't logged twice. New clips are saved only when posted or logged. Trims are start/end points on `VideoRef`; the file is never cut.

**Music.** `src/lib/musicService.ts` is the only file that knows about Apple. It searches the iTunes API and plays 30-second previews through one shared audio element, or uses a `TopoutMusic` Capacitor plugin if one exists (not written yet; its contract is at the top of the file). Posts store song facts only, never audio. A part picked from the preview (all anyone can do without the plugin) is `previewStartSec`, seconds into the preview, and always plays from the preview. `startTimeSec` is full-song time, which only the plugin can honor; a song with no `previewStartSec` plays its preview from 0:00. Finding a song fills the screen; choosing its part (`SongScrubber`) is a sheet over the page. There, `MusicHandle.move` seeks the playing preview instead of loading it again, `moveEdge` in `logic.ts` keeps the other handle in place, and lengths are whole seconds. `waveform` downloads and decodes the preview to draw it; if that fails, the bars are even and everything still works. `ClipPlayer` owns starting and stopping music alongside its video.

**Song lists.** The picker's Recommended tab is one `lookup` for a fixed list of artist ids; Trending is Apple's top-songs feed plus a `lookup`, because the feed lacks song lengths. Apple limits request rates, so both are fetched once per visit.

**Beat icon.** `musicLevels` reads the shared audio element through Web Audio. Routing an element can't be undone and a suspended context silences it, so it only happens after a tap, once the context is running, and only on the `crossOrigin` element. Songs that can't load that way play on a second, plain element. `moveBars` in `logic.ts` scales each bar to its own recent high and low. `BeatIcon` shows `data-mode="live"`, or `"pulse"` when levels can't be read.

**Gyms.** `src/lib/gymService.ts` is the only file that knows about OpenStreetMap. It sends a position rounded to about 1 km and never stores it. Gym ids are `osm-…` or `typed-…` and live in `state.gyms`, so use `useGymName` to show a name. Picking a gym goes through `GymPicker`, which adds it to the state.

**Feed autoplay.** `useActivePost` sets `activeClip` to the clip most on screen. Clips in the feed start muted; attached music replaces their sound.

**Sample social data.** Demo only: climbers and groups. There are no sample gyms or posts anymore; `withoutSamples.ts` clears old ones out of saved demo data, and the e2e script adds its own (`add_samples`). The user's own id is the constant `ME`. User-written text that gets posted goes through `isObjectionable` first.

## Conventions

- One layout fits every iPhone, from 320 px wide to the unfolded iPhone Duo (626 px): prefer flexible sizes, then a `max-[360px]:` tweak, and never check for a phone model. `scripts/screens.py` lists the sizes, and fails when a button runs off the side or under the status bar. The 390px frame in `PhoneFrame` is only for computers. The iPhone app is portrait only (README's setup).
- Reference files in `public/` through `import.meta.env.BASE_URL` (see `src/data/media.ts`). The build uses relative paths (`base: './'`) so it works inside the iPhone app.
- Colors are Tailwind theme tokens defined in `src/index.css` (`bg-card`, `text-muted`, `border-line`). Flash, Send and Attempt colors come from `src/data/outcomes.ts`.
- Buttons use the `press` utility; full-width rows fade with `active:opacity-70` instead. Grades, counts and stats use `stat`. Both are in `src/index.css`.
- Things still loading show a `Skeleton`, never an empty message. In the e2e script, `server.hold()` and `release()` imitate a slow connection.
- The e2e script finds elements by visible text and `aria-label`, so changing UI copy or labels means updating `scripts/e2e.py`.
- Apple's Search API terms bar syncing song previews with video. This is a prototype-only choice; see README before any release.
- The app's name as a logo is `Logo.tsx`: an SVG with each letter drawn as a climbing hold. Set only its height.
- `font-display` (Instrument Serif, bundled through `@fontsource`) is for grades and the titles of the climb details and climb pages, nothing else.
- Every page's top uses the `pt-safe` utility, and tab pages end with `pb-nav` to clear the floating bar (both in `src/index.css`).
- An iPhone keyboard covers the page without resizing it. `useKeyboardSpace` (in `PhoneFrame`) shrinks the whole app to the space above it; style that state with the `keyboard:` variant. For bottom insets use `var(--safe-bottom)`, not `env(safe-area-inset-bottom)`, so they drop to 0 while typing.
- Use `useDialog` (`src/components/Dialog.tsx`) for alerts and confirmations, and `useMenu` (same file) for a list of actions dropping from a ··· button. In the e2e script, `app.tap` finds menu rows as well as buttons.
- The app has never been run on a real iPhone; desktop Chrome passing says nothing about camera, recording or playback there.
