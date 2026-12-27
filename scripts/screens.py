#!/usr/bin/env python3
"""Photographs the main screens at every modern iPhone size, for a person (or Claude) to look over.

  npm run build
  python3 scripts/screens.py          # every size
  python3 scripts/screens.py se max   # just these

Writes dist/screenshots/sheet-<size>.png for each size, plus each screen by itself.
Uses the fake songs and gyms from e2e.py. Fails if a page is wider than the phone, or a
button runs off the side or under the status bar. Anything else needs a look.
"""
import base64
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from playwright.sync_api import sync_playwright

import e2e
from fake_supabase import FakeSupabase

# name: width, height, status bar, home indicator
SIZES = {
    "small": (320, 568, 0, 0),  # smaller than any current iPhone; Display Zoom comes close
    "se": (375, 667, 20, 0),
    "mini": (375, 812, 50, 34),
    "iphone": (390, 844, 59, 34),  # 12 to 14 and 16e, with the taller status bar of the 15 and 16
    "pro": (402, 874, 62, 34),  # 16 Pro, 17, 17 Pro
    "air": (420, 912, 68, 34),
    "max": (440, 956, 62, 34),  # Pro Max; the Plus is slightly smaller
    "duo": (466, 678, 62, 34),  # the foldable iPhone Duo, closed; its insets are a guess
    "duo-open": (626, 890, 62, 34),
}
AT_ONCE = max(2, (os.cpu_count() or 4) // 2)  # each size is its own Chrome playing video

# What doesn't fit the phone. Rows that scroll sideways are meant to run off the edge, and
# what has scrolled up under the status bar isn't stuck there.
MISFITS = """(top) => {
  const found = [], wide = document.documentElement.scrollWidth;
  if (wide > innerWidth) found.push(`page is ${wide}px wide`);
  const scrolls = (el, axis) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const style = getComputedStyle(p);
      if (/auto|scroll/.test(axis === 'x' ? style.overflowX : style.overflowY)
          && (axis === 'x' ? p.scrollWidth > p.clientWidth : p.scrollHeight > p.clientHeight)) return true;
    }
    return false;
  };
  for (const el of document.querySelectorAll('button, input, textarea, [role=tab]')) {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || box.bottom <= 0 || box.top >= innerHeight) continue;
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || el.closest('[inert]')) continue;
    if (box.width >= innerWidth && box.height >= innerHeight) continue; // the backdrop behind a sheet
    const name = el.getAttribute('aria-label') || el.textContent.trim() || el.tagName;
    if ((box.left < -1 || box.right > innerWidth + 1) && !scrolls(el, 'x')) found.push(`"${name}" runs off the side`);
    if (box.top < top - 1 && box.height < innerHeight / 2 && !scrolls(el, 'y')) // a clip you tap to pause may fill the screen
      found.push(`"${name}" is under the status bar`);
  }
  return found;
}"""


def shoot(size):
    width, height, top, bottom = SIZES[size]
    names, errors, misfits = [], [], []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", args=[
            "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
        url = e2e.serve()

        def open_app(server=None):
            app = e2e.App(browser, "about:blank", errors, server=server, viewport={"width": width, "height": height},
                          permissions=["camera", "microphone", "geolocation"], geolocation={"latitude": 40.7123, "longitude": -74.0067})
            if top:
                app.context.new_cdp_session(app.page).send("Emulation.setSafeAreaInsetsOverride", {"insets": {"top": top, "bottom": bottom}})
            app.page.goto(url)
            return app

        def shot(name):
            page.wait_for_timeout(600)  # let things finish sliding in
            page.screenshot(path=str(e2e.SHOTS / f"{size}-{name}.png"))
            names.append(name)
            misfits.extend(f"{name}: {problem}" for problem in page.evaluate(MISFITS, top))

        # with an account
        server = FakeSupabase()
        app = open_app(server)
        page = app.page
        shot("login")
        page.get_by_role("tab", name="Sign Up").click()
        shot("signup")
        app.sign_up("ana@example.com", "Ana Lima", "ana.l")
        app.see("Nothing here yet")
        shot("account-empty")
        server.hold()
        page.reload()
        page.locator("[data-skeleton]").first.wait_for()
        shot("loading")
        app.tab("Me tab")
        shot("loading-grid")
        server.release()
        app.tab("Feed tab")
        e2e.post_clip(app, "First real send")
        shot("account-details")
        app.tap("Post Send")
        app.see("First real send")
        shot("account-feed")
        app.tab("Groups")
        shot("account-groups")
        app.tab("Me tab")
        app.tap("Settings", "Privacy")
        shot("account-privacy")
        bo = server.add_user("bo@example.com", "climbing123", "bo_b", "Bo Berg")
        cy = server.add_user("cy@example.com", "climbing123", "cy", "Cy Young-Featherstonehaugh")
        me = server.tables["profiles"][0]["id"]
        climb = server.tables["climbs"][0]["id"]
        for sender, to, text, sent in ((bo, me, "How did you do the start? I keep swinging off.", None), (me, bo, "Left heel first, then the sloper", climb),
                                       (bo, me, "Trying it tonight!", None), (cy, me, "Is that the new set?", None)):
            server._insert("messages", {"sender_id": sender, "recipient_id": to, "text": text, "has_climb": bool(sent), "climb_id": sent}, None, False)
        page.reload()
        app.see("First real send")
        app.tab("Gyms")
        shot("account-gym")
        page.get_by_role("button", name="Messages").click()
        shot("messages")
        page.get_by_role("button", name=e2e.re.compile("^Bo Berg")).click()
        shot("chat")
        app.keyboard(300)
        shot("chat-keyboard")
        app.keyboard(0)
        app.tap("Back", "Requests (1)")
        page.get_by_role("button", name=e2e.re.compile("^Cy")).click()
        shot("chat-request")
        app.context.unroute_all(behavior="ignoreErrors")
        app.context.close()

        # the demo
        app = open_app()
        page = app.page

        shot("onboarding")
        app.onboard()
        shot("feed")
        app.button("Comments, 1").first.click()
        shot("comments")
        page.keyboard.press("Escape")
        app.button("Comments, 0").first.click()
        shot("comments-empty")
        page.keyboard.press("Escape")
        app.tab("Groups")
        shot("groups")
        app.button("Join with a code").evaluate("el => el.scrollIntoView({ block: 'center' })")  # the floating bar covers it on short phones
        shot("groups-cards")
        app.tab("Gyms")
        app.tap("Change home gym", "Find gyms near me")
        app.see("Corner Boulders")
        shot("gyms")
        app.tab("New climb")
        shot("camera")
        app.upload(e2e.long_clip())
        shot("trim")
        app.tap("Next")
        app.button("Edit clip").wait_for()
        shot("details")
        app.tap("Add music")
        app.see("Odd Beta One")
        shot("music")
        page.get_by_role("button", name="Odd Beta One").first.click()
        page.get_by_role("slider", name="Song part").press("PageUp")
        page.locator("[data-wave=real]").wait_for()
        shot("song-part")
        app.tap("Use this song")
        shot("details-with-song")
        page.get_by_role("button", name="Odd Beta One").click()
        page.locator("[data-wave=real]").wait_for()
        page.wait_for_timeout(1200)
        shot("song-edit")
        app.tap("Remove song")
        page.get_by_label("Caption").fill("Pumped but happy")
        app.tap("Post Send")
        app.tab("Me tab")
        app.tap("Edit Profile")
        page.get_by_label("Bio").fill("Slab lover. Projecting V6.")
        shot("edit-profile")
        app.tap("Save")
        # a fuller grid: a flash, a private attempt without a clip, a draft
        app.tab("New climb")
        app.tap("Use demo clip", "Next", "V5", "Flash", "Post Send")
        app.tab("New climb")
        app.tap("Use demo clip", "Next", "Remove clip")
        page.get_by_role("dialog").get_by_role("button", name="Remove clip").click()
        app.tap("V7", "Purple", "Attempt", "Friends · 3 people", "Only me", "Post Send")
        app.tab("New climb")
        app.tap("Use demo clip", "Next", "Overhang", "Save Draft", "OK")
        app.tab("Me tab")
        app.tap("Open V5, Flash", "Options for your post", "Pin to profile", "Close")
        shot("profile")
        app.tab("Log")
        shot("log")
        app.tab("Gym")
        shot("gym")
        app.tap("Change home gym")
        shot("gym-change")
        app.tab("Me")
        app.tap("Open draft V3, Send")
        shot("climb-draft")
        app.tap("Close", "Open V7 Purple, Attempt")
        shot("climb-no-clip")
        app.tap("Close", "Open V3, Send")
        page.wait_for_timeout(500)
        app.button("Pause").dblclick()
        page.wait_for_timeout(250)
        page.screenshot(path=str(e2e.SHOTS / f"{size}-climb.png"))
        names.append("climb")
        app.tap("Options for your post")
        shot("post-menu")
        app.tap("Delete", "Settings")
        shot("settings")
        app.tap("Recently Deleted")
        shot("deleted")
        app.tap("Back", "Privacy")
        shot("privacy")
        app.tap("Back", "Sign Out")
        shot("sign-out")
        app.tap("Sign out")
        shot("welcome-back")

        # all of them side by side
        images = "".join(f'<img src="data:image/png;base64,{base64.b64encode((e2e.SHOTS / f"{size}-{n}.png").read_bytes()).decode()}">' for n in names)
        per_row = 6
        rows = -(-len(names) // per_row)
        sheet = browser.new_page(viewport={"width": per_row * (width + 8), "height": rows * (height + 8)})
        sheet.set_content(f"<style>body{{margin:0;display:flex;flex-wrap:wrap;gap:8px;background:#fff}}img{{width:{width}px;height:{height}px}}</style>{images}")
        sheet.screenshot(path=str(e2e.SHOTS / f"sheet-{size}.png"))
    print("\n".join([f"{size} ok"] if not errors + misfits else [f"{size}: {problem}" for problem in errors + misfits]))
    return not errors + misfits


if __name__ == "__main__":
    e2e.SHOTS.mkdir(parents=True, exist_ok=True)
    sizes = sys.argv[1:] or list(SIZES)
    if len(sizes) == 1:
        sys.exit(0 if shoot(sizes[0]) else 1)
    with ThreadPoolExecutor(AT_ONCE) as pool:
        codes = list(pool.map(lambda size: subprocess.run([sys.executable, __file__, size]).returncode, sizes))
    sys.exit(1 if any(codes) else 0)
