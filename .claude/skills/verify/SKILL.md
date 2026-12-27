---
name: verify
description: Check a Topout change end to end - type check, unit tests, build, every browser flow, and screenshots at every iPhone size. Use after changing anything in src/, before saying a feature is done or committing it.
---

Run from the project root. Steps on the same line below don't depend on each other, so run them at the same time.

1. **Set up once.** The browser scripts need Google Chrome and Playwright:

       [ -x .venv/bin/python ] || { python3 -m venv .venv && .venv/bin/pip install -q playwright; }

2. **Unit tests and build together.** The browser scripts test `dist/`, so the build must finish first.

       npm test & npm run build & wait

3. **Browser flows and screenshots together.** The flows already run in parallel. Any browser console error fails them. The screenshots also fail if a button runs off the side or under the status bar.

       .venv/bin/python scripts/e2e.py & .venv/bin/python scripts/screens.py & wait

   To repeat one flow: `.venv/bin/python scripts/e2e.py music`. To repeat some sizes: `.venv/bin/python scripts/screens.py se max`.

4. **Look at the screenshots.** Read `dist/screenshots/sheet-<size>.png` for `small`, `se`, `iphone` and `max`, and the rest (`mini`, `pro`, `air`, `duo`, `duo-open`) after a layout change. Check for cut-off or wrapped text, overlaps, content under the status bar or the floating tab bar, and anything the change should have altered. If a new screen isn't in them, add it to `scripts/screens.py`.

5. **If saved data changed shape**, load data saved by the previous build in the new one and confirm nothing is lost.

Report what ran and what failed, with the output. Always say that a real iPhone wasn't tested: desktop Chrome says nothing about the camera, sound, keyboard or location there.
