#!/usr/bin/env python3
"""Clicks through the whole app in a phone-sized browser and fails on any error.

  npm run build
  python3 scripts/e2e.py            # needs: pip install playwright, and Google Chrome

This runs in desktop Chrome. It does NOT test the iPhone; check the camera and
saved clips on a real phone.
"""
import functools
import http.server
import os
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", ROOT / "dist" / "screenshots"))
SHOTS.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=os.environ.get("DIST", str(ROOT / "dist"))))
threading.Thread(target=server.serve_forever, daemon=True).start()
# set URL to test a running dev server instead of the built app
URL = os.environ.get("URL", f"http://127.0.0.1:{server.server_port}/")

errors = []


def step(name):
    print("✓", name, flush=True)


with sync_playwright() as p:
    browser = p.chromium.launch(
        channel="chrome",
        args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
              "--autoplay-policy=no-user-gesture-required"],
    )
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  permissions=["camera", "microphone"])
    page = context.new_page()
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(f"page error: {e}"))
    # name any file that fails to load (browsers ask for favicon.ico on their own)
    page.on("response", lambda r: r.status >= 400 and not r.url.endswith("/favicon.ico")
            and errors.append(f"{r.status} for {r.url[:200]}"))
    page.on("console", lambda m: m.type in ("error", "warning") and "Failed to load resource" not in m.text
            and errors.append(f"console {m.type}: {m.text}"))
    # remember every media element that was asked to play
    page.add_init_script("""
      window.__players = [];
      const original = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (!window.__players.includes(this)) window.__players.push(this);
        return original.call(this);
      };
    """)

    def button(name, exact=True):
        return page.get_by_role("button", name=name, exact=exact)

    def tab(name):
        page.get_by_role("tab", name=f"{name} tab").click()

    def section(name):
        page.get_by_role("tab", name=name, exact=True).click()

    def see(text_or_regex):
        expect(page.get_by_text(text_or_regex).first).to_be_visible()

    def playing():
        page.wait_for_timeout(700)
        return page.evaluate("window.__players.filter(m => !m.paused).map(m => m.tagName)")

    def shot(name):
        page.wait_for_timeout(250)
        page.screenshot(path=str(SHOTS / f"{name}.png"))

    page.goto(URL)
    see("Community rules")
    expect(button("Start climbing")).to_be_disabled()
    page.get_by_label("Your name").fill("Khang")
    button("I agree to these").click()
    shot("01-onboarding")
    button("Start climbing").click()
    see("Finally stuck the last move")
    shot("02-feed")
    bar = page.get_by_role("tablist", name="Main").get_by_role("tab")
    expect(bar).to_have_text(["", "", ""])  # icons only
    step("onboarding")

    expect(page.get_by_role("tab", name="Friends", exact=True)).to_have_attribute("aria-selected", "true")
    for name, title in (("Notifications", "No new notifications"), ("Messages", "Messages coming soon")):
        button(name).click()
        see(title)
        button("OK").click()
        expect(page.get_by_role("dialog")).to_have_count(0)
    button("Play clip").first.click()
    assert sorted(playing()) == ["AUDIO", "VIDEO"]
    section("Groups")
    see("No groups yet")
    assert playing() == [], "switching feed pages must stop sound"
    section("Gyms")
    see("Local Gym Directory")
    section("Friends")
    see("Finally stuck the last move")
    assert playing() == [], "a stopped clip must not restart by itself"
    step("header buttons, feed pages")

    button("Play clip").first.click()
    assert sorted(playing()) == ["AUDIO", "VIDEO"], f"clip + music should play, got {playing()}"
    button("Pause").click()
    assert playing() == [], f"pause should stop both, got {playing()}"
    button("Play").click()
    assert sorted(playing()) == ["AUDIO", "VIDEO"]
    tab("Me")
    assert playing() == [], "changing tabs must stop sound"
    tab("Feed")
    step("play, pause, music stops when you leave")

    bump = page.get_by_role("button", name=re.compile("^Fist bump")).first
    before = bump.get_attribute("aria-label")
    bump.click()
    assert bump.get_attribute("aria-label") != before
    page.get_by_role("button", name=re.compile("^Comments")).first.click()
    see("Stealing this beta")
    page.get_by_label("Comment", exact=True).fill("shit beta")
    button("Send").click()
    see("Check your wording")
    button("Edit").click()
    page.get_by_label("Comment", exact=True).fill("Huge send!")
    button("Send").click()
    see("Huge send!")
    shot("03-comments")
    button("Close").click()
    step("fist bump, comment, word filter")

    button("Options for Dev P.'s post").click()
    button("Report post").click()
    see("Post hidden")
    button("OK").click()
    expect(page.get_by_text("Cave project")).to_have_count(0)
    tab("Me")
    section("Gym")
    button("Mystic Wall").click()
    button("See what this gym is sending").click()
    see("First V2")
    button("Options for Sam T.'s post").click()
    button("Block Sam T.").click()
    expect(page.get_by_text("First V2")).to_have_count(0)
    see("Nothing here yet")
    tab("Me")
    button("Harbor Boulders").click()
    step("report and block")

    tab("Climb")
    button("Start session").click()
    see("What are you trying?")
    button("V5").click()
    button("Green").click()
    button("Add problem").click()
    button("Log a fall on V5 Green").click()
    see("1 attempt · 0 sends")
    step("start session, add problem, log without video")

    button("Record attempt on V5 Green").click()
    expect(button("Record")).to_be_disabled()  # no camera yet
    button("Off").click()
    button("Turn on camera").click()
    expect(button("Record")).to_be_enabled()
    button("Record").click()
    page.wait_for_timeout(1800)
    shot("04-recording")
    button("Stop recording").click()
    see("Discard and retake")
    button("Discard and retake").click()
    expect(button("Record")).to_be_enabled()  # camera comes back by itself
    button("Record").click()
    page.wait_for_timeout(1500)
    button("Stop recording").click()
    button("Fell").click()
    see("2 attempts · 0 sends")
    step("film with the camera, discard, retake, keep")

    button("Record attempt on V5 Green").click()
    button("5s").click()
    button("Record").click()
    see("Tap to cancel")
    page.get_by_label("Cancel countdown").click()
    expect(button("Record")).to_be_enabled()
    button("Record").click()
    expect(button("Stop recording")).to_be_visible(timeout=9000)
    page.wait_for_timeout(1500)
    button("Stop recording").click()
    button("Sent it").click()
    see("Nice send!")
    button("Share it").click()
    page.get_by_label("Caption").fill("Stuck it after three tries")
    button("Send Train (hype)").click()
    button("Play clip").click()
    assert sorted(playing()) == ["AUDIO", "VIDEO"]
    shot("05-compose")
    button("Post to Harbor Boulders").click()
    see("Stuck it after three tries")
    see("Sent in 3 tries")
    assert playing() == []
    step("countdown, send, caption + music, post")

    page.reload()
    see("3 attempts · 1 send")  # still in the session after a reload
    tab("Feed")
    see("Stuck it after three tries")
    button("Play clip").first.click()
    assert "VIDEO" in playing(), "a saved clip must still play after reload"
    state = page.evaluate("window.__players.filter(m => m.tagName === 'VIDEO').map(m => [m.readyState, m.videoWidth])")
    assert state[-1][1] > 0, f"saved clip has no picture: {state}"
    step("data and clips survive a reload")

    tab("Climb")
    button("Record attempt on V5 Green").click()
    button("Use demo clip").click()
    button("Fell").click()
    button("Record attempt on V5 Green").click()
    with page.expect_file_chooser() as chooser:
        button("Import video").click()
    chooser.value.set_files(str(ROOT / "public" / "demo" / "cave.mp4"))
    see("Discard and retake")
    button("Fell").click()
    see("5 attempts · 1 send")
    button("Undo").click()
    see("4 attempts · 1 send")
    shot("06-session")
    step("demo clip, import video, undo")

    button("End session").first.click()
    button("End session").last.click()
    see("Session saved")
    button("Nice").click()
    see("Send pyramid")
    expect(page.get_by_label("Sends: 1")).to_be_visible()
    expect(page.get_by_label("Week streak: 1")).to_be_visible()
    button("Watch V5 Green try 3").click()
    button("Play clip").click()
    assert playing() == ["VIDEO"]
    button("Close").click()
    assert playing() == []
    shot("07-log")
    section("Me")
    button("Play clip").first.click()
    assert "VIDEO" in playing()
    section("Log")
    assert playing() == [], "switching pages in the hub must stop sound"
    step("end session, stats, history playback")

    tab("Climb")
    button("Start session").click()
    button("End session").click()
    button("End session").last.click()
    see("Nothing logged")
    button("OK").click()
    step("an empty session is discarded")

    tab("Me")
    section("Gym")
    see("Khang (you)")
    shot("08-gym")
    button("Elm Street Climbing").click()
    see("Jules K.")
    button("See what this gym is sending").click()
    see("Flashed the new arete set")
    see("Stuck it after three tries")  # your own posts show whatever your home gym is
    tab("Me")
    expect(page.get_by_role("tab", name="Gym", exact=True)).to_have_attribute("aria-selected", "true")
    step("switch gyms, hub remembers its page")

    section("Me")
    see("Stuck it after three tries")
    see("Blocked climbers")
    button("Unblock Sam T.").click()
    expect(page.get_by_text("Blocked climbers")).to_have_count(0)
    page.get_by_label("Your name").fill("KN")
    button("Save").click()
    shot("09-me")
    button("Delete all my data").click()
    button("Delete everything").click()
    see("Community rules")
    page.reload()
    see("Community rules")
    step("unblock, rename, delete all data")

    # a wide desktop window draws the phone frame and still works
    page.set_viewport_size({"width": 1200, "height": 800})
    page.get_by_label("Your name").fill("Desk")
    button("I agree to these").click()
    button("Start climbing").click()
    see("Finally stuck the last move")
    shot("10-desktop")
    step("desktop layout")

    browser.close()

server.shutdown()
if errors:
    print("\nBrowser reported problems:")
    for e in dict.fromkeys(errors):
        print("  ", e[:400])
    sys.exit(1)
print("\nAll flows passed with no browser errors.")
