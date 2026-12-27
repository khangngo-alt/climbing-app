# Topout

A climbing log with video, captions, music and a gym feed. Built with Vite, React, TypeScript and Tailwind.

## Run it on your Mac

Install Node 24 (LTS) from https://nodejs.org, then:

    npm install
    npm run dev          # open the address it prints, usually http://localhost:5173

Without the next step you get the demo: sample climbers, and everything stays in your browser.

## Turn on accounts (Supabase)

1. Put your project's address and public key in `.env.local`:

       VITE_SUPABASE_URL=https://....supabase.co
       VITE_SUPABASE_ANON_KEY=...

   Use the "publishable" or "anon" key, never the "secret" or "service_role" one: this key ends up in the app.
2. In Supabase, open **SQL Editor**, paste all of `supabase/schema.sql` and press Run. It makes the tables, the security rules and the two file buckets. Running it again is safe.
3. **Authentication > URL Configuration**: set the Site URL to where the app runs (`http://localhost:5173` for now). Confirmation emails link there.
4. While testing, you can turn off **Authentication > Sign In / Providers > Email > Confirm email**. Supabase's own mail service only sends a few messages an hour. Before real users, turn it back on and connect a mail sender.

Reports from climbers land in **Table Editor > reports**. A reported message is named by its `message_id`; look it up in the `messages` table.

**After updating the app, run `supabase/schema.sql` again** if it changed. Until then accounts can't load or save.

## Commands

`Ctrl+C` stops it. Other commands: `npm test`, `npm run typecheck`, `npm run build`.

## Put it on your iPhone

Capacitor wraps the web build in a real iPhone app. Run `uname -m` first.

**Apple silicon (`arm64`)**: install Xcode from the Mac App Store (version 27 or newer), open it once, then:

    xcode-select --install     # "already installed" is fine
    npm install @capacitor/core@9 @capacitor/ios@9
    npm install -D @capacitor/cli@9
    npm run build
    npx cap add ios

**Intel (`x86_64`)**: Xcode 27 won't run. Use `@8` instead of `@9` above, with Xcode 26 (needs a recent enough Intel Mac).

Then, both:

    /usr/libexec/PlistBuddy -c "Add :NSCameraUsageDescription string 'Topout uses the camera to film your climbing attempts.'" ios/App/App/Info.plist
    /usr/libexec/PlistBuddy -c "Add :NSMicrophoneUsageDescription string 'Topout records sound with your climbing clips.'" ios/App/App/Info.plist
    /usr/libexec/PlistBuddy -c "Add :NSLocationWhenInUseUsageDescription string 'Topout uses your location once to list climbing gyms near you.'" ios/App/App/Info.plist
    /usr/libexec/PlistBuddy -c "Delete :UISupportedInterfaceOrientations" -c "Add :UISupportedInterfaceOrientations array" -c "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait" ios/App/App/Info.plist
    cp resources/icon.png "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
    npx cap open ios

The orientation line keeps the app upright, since no screen is laid out for a sideways iPhone.

In Xcode:
1. Xcode > Settings > Accounts: add your Apple ID.
2. Click the blue **App** project, then the **App** target > Signing & Capabilities > Team: your "Personal Team".
3. Plug in your iPhone, pick it at the top of the window, press the Run button.
4. If asked, turn on Developer Mode (iPhone Settings > Privacy & Security) and trust your developer profile (Settings > General > VPN & Device Management).

With a free Apple ID the app stops opening after 7 days; press Run again to renew it.

After changing code: `npm run ios`, then press Run.

## Where things live

    src/App.tsx          which screen shows
    src/screens/         one file per screen
    src/components/      buttons, cards, camera, video player
    src/lib/logic.ts     all the rules (stats, streaks, reducer); tested
    src/lib/store.tsx    saving data
    src/lib/account.tsx  signing up, in and out
    src/lib/cloudSync.ts   reading and writing Supabase tables
    src/lib/cloudClips.ts  uploading and opening clips
    supabase/schema.sql  the database and its security rules
    src/lib/videoStore.ts  saving clips
    src/lib/musicService.ts  finding and playing songs
    src/lib/gymService.ts  finding gyms near you
    src/data/            made-up gyms and climbers for the demo, holds, music, rules
    src/index.css        colors

## What isn't done

- **Song licensing: settle this before any public release.** Apple's Search API terms say previews may only promote the song beside a store badge, and may not be synchronized with video. Playing them over climbing clips is for personal testing only. Posts also no longer show the "Listen on Apple Music" link and iTunes credit that those terms ask for beside a preview; only the song picker does. The three built-in loops are original and fine to use.
- Full songs through Apple Music (MusicKit) need a small Swift plugin that isn't written. `src/lib/musicService.ts` lists the methods it needs; it also needs the MusicKit service enabled for the app's ID and `NSAppleMusicUsageDescription` in Info.plist. Until then people pick a part of Apple's 30-second preview, and that part is what plays.
- Nearby gyms come from OpenStreetMap's free public servers, which are shared and sometimes busy. Use a paid or self-hosted map service before real users. Your approximate location (about 1 km) is sent to them when you ask for gyms.
- Trimming hides the rest of a clip but doesn't shrink the file.
- Never run on a real iPhone. Check camera, recording, song sound with the beat icon, location, playback, keyboard and screen-stays-on first.
- No "forgot password" screen. Someone who forgets theirs can't get back in, so add it before real users.
- Reports go to a table, and nobody is told about them. There's no way to moderate from the app.
- For You shows the 50 newest posts, with no loading more.
- Clips are uploaded whole, even when trimmed. Supabase's free plan refuses files over 50 MB; those stay on the device.
- Clips filmed in a session but never posted aren't uploaded, so they stay on that device.
- Gyms are saved by name, so two gyms with the same name count as one.
- No timelapse and no app blocking (the thing that makes Latent useful).
- Data is in browser storage, which iOS can clear when space is low. Move to Capacitor's Preferences and Filesystem plugins before real users.
- `SUPPORT_EMAIL` and `DISCORD_URL` in `src/data/rules.ts` need real values. Until then Send Feedback and Join our Discord say "coming soon".
- Signing out of the demo keeps everything on the phone, with no password. Signing out of an account clears it from the device, except for clips that were never posted.

## From here to the App Store

Do these in order.

1. **Use it at the gym for a week.** Write down every annoyance. This is free and decides the rest.
2. **Fix that list.**
3. **Build the lock-in feature** (timelapse of a whole session). KAYA already has climbing video and a feed, so this is your reason to exist.
4. **Finish the server**: password reset, moderation, a mail sender. Accounts, the shared feed, video storage and in-app account deletion are done. Video storage becomes a real monthly cost as people join.
5. **Ship**: Apple Developer Program ($99/year, adults only), TestFlight with friends at one gym, privacy policy, support email, screenshots, review.

Apple can reject apps that feel like a repackaged website (guideline 4.2), so native touches matter before step 5.

## Claude Code setup (optional)

Claude Code generally needs a paid Claude plan. The project already has:

- `/verify` (`.claude/skills/verify/SKILL.md`): type check, unit tests, build, browser flows and screenshots.
- A hook (`.claude/settings.json`) that type-checks and runs the unit tests whenever Claude finishes. It needs `jq`, which recent versions of macOS include.

Worth adding: the context7 MCP server for current library docs, and a privacy and security reviewer once there is a server.

`scripts/e2e.py` clicks through the whole app. It needs Google Chrome and Playwright; `/verify` sets Playwright up in `.venv`.
