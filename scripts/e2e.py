#!/usr/bin/env python3
"""Clicks through the whole app in a phone-sized browser and fails on any error.

  npm run build
  python3 scripts/e2e.py            # needs: pip install playwright, and Google Chrome
  python3 scripts/e2e.py feed       # just one flow: feed, sessions, capture or music

The flows don't depend on each other, so by default they run at the same time.
Apple's song search is faked, so this works offline and never hits their limits.

This runs in desktop Chrome. It does NOT test the iPhone; check the camera, sound and
saved clips on a real phone.
"""
import functools
import http.server
import json
import os
import re
import struct
import subprocess
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", ROOT / "dist" / "screenshots"))
FLOWS = {}


def flow(fn):
    FLOWS[fn.__name__] = fn
    return fn


def step(name):
    print("✓", name, flush=True)


def long_clip():
    """The 5-second demo clip slowed to 40 seconds, by editing the clock speed in its header."""
    data = bytearray((ROOT / "public" / "demo" / "cave.mp4").read_bytes())
    for box in (b"mvhd", b"mdhd"):
        at = data.find(box) + 16
        struct.pack_into(">I", data, at, struct.unpack_from(">I", data, at)[0] // 8)
    return {"name": "long.mp4", "mimeType": "video/mp4", "buffer": bytes(data)}


SONGS = {"results": [
    {"trackId": 101, "trackName": "Summit Song", "artistName": "The Crimps", "trackTimeMillis": 200000,
     "previewUrl": "https://preview.test/101.m4a", "artworkUrl100": "https://preview.test/100x100bb.jpg",
     "trackViewUrl": "https://music.apple.com/us/album/summit/1?i=101"},
    {"trackId": 102, "trackName": "No Preview", "artistName": "Nobody", "trackTimeMillis": 1000},
]}


class App:
    """One browser window plus the shortcuts the flows use."""

    def __init__(self, browser, url, errors, init=None):
        self.context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                           permissions=["camera", "microphone"])
        self.searches = []
        self.context.route("https://itunes.apple.com/**", self._search)
        self.context.route("https://preview.test/**", self._media)
        page = self.page = self.context.new_page()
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
        if init:
            page.add_init_script(init)
        page.goto(url)

    def _search(self, route):
        self.searches.append(route.request.url)
        if "offline" in route.request.url:
            return route.abort()
        body = {"results": []} if "zzz" in route.request.url else SONGS
        route.fulfill(json=body, headers={"Access-Control-Allow-Origin": "*"})

    def _media(self, route):
        name = "demo/cave.jpg" if route.request.url.endswith(".jpg") else "music/send-train.mp3"
        route.fulfill(path=str(ROOT / "public" / name), headers={"Access-Control-Allow-Origin": "*"})

    def button(self, name, exact=True):
        return self.page.get_by_role("button", name=name, exact=exact)

    def tap(self, *names):
        for name in names:
            self.button(name).click()

    def tab(self, name):
        self.page.get_by_role("tab", name=name, exact=True).click()

    def see(self, text):
        expect(self.page.get_by_text(text).first).to_be_visible()

    def playing(self):
        self.page.wait_for_timeout(700)
        return sorted(self.page.evaluate("window.__players.filter(m => !m.paused).map(m => m.tagName)"))

    def videos(self):
        return self.page.evaluate("window.__players.filter(m => !m.paused && m.tagName === 'VIDEO')"
                                  ".map(m => ({muted: m.muted, time: m.currentTime, width: m.videoWidth}))")

    def saved(self):
        return json.loads(self.page.evaluate("localStorage.getItem('topout-state-v1')"))

    def scroll_feed(self, top):
        self.page.get_by_role("tabpanel").evaluate("(el, top) => el.scrollTo(0, top)", top)

    def background(self, hidden):
        self.page.evaluate("""hidden => {
          Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => hidden ? 'hidden' : 'visible'});
          document.dispatchEvent(new Event('visibilitychange'));
        }""", hidden)

    def shot(self, name):
        self.page.wait_for_timeout(300)
        self.page.screenshot(path=str(SHOTS / f"{name}.png"))

    def onboard(self, name="Khang"):
        self.page.get_by_label("Your name").fill(name)
        self.tap("I agree to these", "Start climbing")
        self.see("Finally stuck the last move")

    def upload(self, file):
        with self.page.expect_file_chooser() as chooser:
            self.tap("Gallery")
        chooser.value.set_files(file)
        self.see("Trim your clip")


BOTH = ["AUDIO", "VIDEO"]


@flow
def feed(app, **_):
    page = app.page
    app.see("Community rules")
    expect(app.button("Start climbing")).to_be_disabled()
    app.shot("onboarding")
    app.onboard()
    expect(page.get_by_role("tablist", name="Main").get_by_role("tab")).to_have_text(["", "", ""])  # icons only
    expect(page.get_by_role("tab", name="Friends", exact=True)).to_have_attribute("aria-selected", "true")
    step("onboarding")

    assert app.playing() == BOTH, "the top clip should play by itself, with its music"
    assert app.videos()[0]["muted"], "music replaces the clip's own sound"
    app.shot("feed")
    app.scroll_feed(700)
    assert app.playing() == ["VIDEO"], "scrolling away stops the music; the next clip has none"
    assert app.videos()[0]["muted"]
    app.tap("Unmute clip")
    assert not app.videos()[0]["muted"]
    app.scroll_feed(0)
    assert app.playing() == BOTH
    step("clips play as you scroll")

    app.background(True)
    assert app.playing() == [], "nothing may play in the background"
    app.background(False)
    assert app.playing() == BOTH
    app.tap("Pause")
    assert app.playing() == []
    app.background(True)
    app.background(False)
    assert app.playing() == [], "a clip paused by hand stays paused"
    app.tap("Play")
    assert app.playing() == BOTH
    app.tab("Me tab")
    assert app.playing() == [], "changing tabs must stop sound"
    app.tab("Feed tab")
    assert app.playing() == BOTH
    app.tab("Groups")
    app.see("No groups yet")
    assert app.playing() == [], "switching feed pages must stop sound"
    app.tab("Gyms")
    app.see("Local Gym Directory")
    app.tab("Friends")
    step("sound stops in the background, on other tabs and pages")

    for name, title in (("Notifications", "No new notifications"), ("Messages", "Messages coming soon")):
        app.tap(name)
        app.see(title)
        app.tap("OK")
        expect(page.get_by_role("dialog")).to_have_count(0)
    bump = page.get_by_role("button", name=re.compile("^Fist bump")).first
    before = bump.get_attribute("aria-label")
    bump.click()
    assert bump.get_attribute("aria-label") != before
    page.get_by_role("button", name=re.compile("^Comments")).first.click()
    app.see("Stealing this beta")
    assert app.playing() == [], "opening comments must stop sound"
    page.get_by_label("Comment", exact=True).fill("shit beta")
    app.tap("Send")
    app.see("Check your wording")
    app.tap("Edit")
    page.get_by_label("Comment", exact=True).fill("Huge send!")
    app.tap("Send")
    app.see("Huge send!")
    app.tap("Close")
    assert app.playing() == BOTH, "closing comments carries on"
    step("header buttons, fist bump, comment, word filter")

    app.tap("Options for Dev P.'s post", "Report post")
    app.see("Post hidden")
    app.tap("OK")
    expect(page.get_by_text("Cave project")).to_have_count(0)
    app.tab("Me tab")
    app.tab("Gym")
    app.tap("Mystic Wall", "See what this gym is sending")
    app.see("First V2")
    app.tap("Options for Sam T.'s post", "Block Sam T.")
    expect(page.get_by_text("First V2")).to_have_count(0)
    app.see("Nothing here yet")
    app.tab("Me tab")
    app.see("Khang (you)")
    app.tap("Elm Street Climbing")
    app.see("Jules K.")
    app.tap("See what this gym is sending")
    app.see("Flashed the new arete set")
    app.tab("Me tab")
    expect(page.get_by_role("tab", name="Gym", exact=True)).to_have_attribute("aria-selected", "true")
    step("report, block, switch gyms, hub remembers its page")

    app.tab("Me")
    app.see("Blocked climbers")
    app.tap("Unblock Sam T.")
    expect(page.get_by_text("Blocked climbers")).to_have_count(0)
    page.get_by_label("Your name").fill("KN")
    app.tap("Save", "Delete all my data", "Delete everything")
    app.see("Community rules")
    page.reload()
    app.see("Community rules")
    step("unblock, rename, delete all data")

    # a wide desktop window draws the phone frame and still works
    page.set_viewport_size({"width": 1200, "height": 800})
    app.onboard("Desk")
    app.shot("desktop")
    step("desktop layout")


@flow
def sessions(app, **_):
    page = app.page
    app.onboard()
    app.tab("New climb")
    app.tap("Session", "Start session")
    app.see("What are you trying?")
    app.tap("V5", "Green", "Add problem", "Log a fall on V5 Green")
    app.see("1 attempt · 0 sends")
    step("session from the camera screen, log without video")

    app.tap("Record attempt on V5 Green", "No timer")
    expect(app.button("Record")).to_be_enabled()
    app.tap("Record")
    page.wait_for_timeout(1500)
    app.tap("Stop recording", "Discard and retake")
    expect(app.button("Record")).to_be_enabled()  # camera comes back by itself
    app.tap("Record")
    page.wait_for_timeout(1500)
    app.tap("Stop recording", "Fell")
    app.see("2 attempts · 0 sends")
    step("film with the camera, discard, retake, keep")

    app.tap("Record attempt on V5 Green", "3s", "Record")
    app.see("Tap to cancel")
    page.get_by_label("Cancel countdown").click()
    app.tap("Record")
    expect(app.button("Stop recording")).to_be_visible(timeout=6000)
    page.wait_for_timeout(1500)
    app.tap("Stop recording", "Sent it")
    app.see("Nice send!")
    app.tap("Share it")
    expect(app.button("V5")).to_have_attribute("aria-pressed", "true")
    expect(app.button("Green")).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_label("Attempt count")).to_have_text("3")
    page.get_by_label("Caption").fill("Stuck it after three tries")
    app.tap("+ Add Music")
    page.get_by_role("button", name="Send Train").click()
    assert app.playing() == BOTH
    app.tap("Post Send")
    app.see("Stuck it after three tries")
    app.see("Sent in 3 tries")
    step("countdown, send, share with a built-in loop")

    page.reload()
    app.see("3 attempts · 1 send")  # still in the session, and sharing didn't log it twice
    app.tab("Feed tab")
    app.see("Stuck it after three tries")
    assert "VIDEO" in app.playing(), "a saved clip must still play after reload"
    assert app.videos()[0]["width"] > 0, "saved clip has no picture"
    step("data and clips survive a reload")

    app.tab("New climb")
    app.tap("Session", "Record attempt on V5 Green", "Use demo clip", "Fell")
    app.see("4 attempts · 1 send")
    app.tap("Undo")
    app.see("3 attempts · 1 send")
    app.button("End session").first.click()
    app.button("End session").last.click()
    app.see("Session saved")
    app.tap("Nice")
    app.see("Send pyramid")
    expect(page.get_by_label("Sends: 1")).to_be_visible()
    expect(page.get_by_label("Week streak: 1")).to_be_visible()
    app.shot("log")
    app.tap("Watch V5 Green try 3", "Play clip")
    assert app.playing() == ["VIDEO"]
    app.tap("Close")
    assert app.playing() == []
    step("demo clip, undo, end session, stats, history playback")

    app.tab("Me")
    app.tap("Play clip")
    assert "VIDEO" in app.playing()
    app.tab("Log")
    assert app.playing() == [], "switching pages in the hub must stop sound"
    app.tab("New climb")
    app.tap("Session", "Start session", "End session")
    app.button("End session").last.click()
    app.see("Nothing logged")
    app.tap("OK")
    step("an empty session is discarded")


@flow
def capture(app, **_):
    page = app.page
    app.onboard()
    app.tab("New climb")
    assert app.playing() == ["VIDEO"] or app.playing() == [], "the feed's music must stop"
    expect(app.button("Record")).to_be_enabled()
    app.shot("capture")
    app.tap("Flip camera")
    expect(app.button("Record")).to_be_enabled()
    app.tap("3s", "Record")
    app.see("Tap to cancel")
    expect(app.button("Stop recording")).to_be_visible(timeout=6000)
    page.wait_for_timeout(1500)
    app.shot("recording")
    app.tap("Stop recording")
    app.see("so all of it is used")  # a short recording has a known length
    app.tap("Next", "Close")
    app.see("Discard this climb?")
    app.tap("Discard")
    assert app.saved()["sessions"] == []
    step("film with a countdown, short clips stay whole, discard")

    app.tab("New climb")
    app.upload(long_clip())
    start, end = (page.get_by_role("slider", name=n) for n in ("Clip start", "Clip end"))
    expect(end).to_have_attribute("aria-valuenow", "30")
    expect(page.get_by_role("group", name="Trim clip").locator("img")).to_have_count(8)
    bar = page.get_by_role("group", name="Trim clip").bounding_box()
    grip = start.bounding_box()
    page.mouse.move(grip["x"] + grip["width"] / 2, grip["y"] + 20)
    page.mouse.down()
    page.mouse.move(bar["x"] + bar["width"] * 0.25, grip["y"] + 20, steps=5)
    page.mouse.up()
    expect(start).to_have_attribute("aria-valuenow", "10")
    end.press("ArrowLeft")
    expect(end).to_have_attribute("aria-valuenow", "29")
    page.wait_for_timeout(500)
    assert 9.5 < app.videos()[-1]["time"] < 13, "the clip should play from the trimmed start"
    app.shot("trim")
    step("upload from the gallery and trim")

    app.tap("Next")
    page.get_by_role("group", name="Grade").evaluate("el => el.scrollTo({left: 8 * 64, behavior: 'instant'})")
    expect(app.button("V7")).to_have_attribute("aria-pressed", "true")  # swiping picks a grade
    app.tap("VB")
    expect(app.button("VB")).to_have_attribute("aria-pressed", "true")
    app.tap("V4")
    count = page.get_by_label("Attempt count")
    app.tap("Attempt", "More attempts", "More attempts")
    expect(count).to_have_text("4")
    app.tap("Flash")
    expect(count).to_have_text("1")
    expect(app.button("Fewer attempts")).to_be_disabled()
    app.tap("More attempts")
    expect(app.button("Send")).to_have_attribute("aria-pressed", "true")
    app.tap("Flash", "Cave", "Dyno", "Pink")
    app.shot("details")
    page.get_by_label("Caption").fill("shit wall")
    app.tap("Post Send")
    app.see("Check your wording")
    app.tap("Edit")
    page.get_by_label("Caption").fill("One go")
    app.tap("Post Send")
    app.see("One go")
    app.see("Cave · Dyno")
    expect(page.get_by_text("Flash", exact=True).first).to_be_visible()
    state = app.saved()
    trim = state["posts"][0]["video"]["trim"]
    assert abs(trim["startSec"] - 10) < 0.6 and abs(trim["endSec"] - 29) < 0.6, trim
    assert state["posts"][0]["grade"] == 4 and state["posts"][0]["color"] == "Pink"
    assert len(state["sessions"]) == 1 and state["activeSessionId"] is None
    app.playing()
    assert app.videos()[0]["time"] >= 9.5, "the post should play the trimmed part"
    page.reload()
    app.see("One go")
    app.playing()
    assert app.videos()[0]["time"] >= 9.5
    step("grade, outcome, attempts, styles, post")

    app.tab("New climb")
    app.tap("Use demo clip", "Next", "Post Send")
    app.see("Sent in 2 tries")
    app.tab("Me tab")
    expect(page.get_by_label("Sessions: 1")).to_be_visible()  # same day and gym
    expect(page.get_by_label("Sends: 2")).to_be_visible()
    expect(page.get_by_label("Flashes: 1")).to_be_visible()
    step("posted climbs count in the log")


@flow
def music(app, launch, **_):
    page = app.page
    app.onboard()

    def to_song(app):
        app.tab("New climb")
        app.tap("Use demo clip", "Next", "+ Add Music")

    to_song(app)
    search = app.page.get_by_label("Search songs")
    search.fill("zzz")
    app.see("No songs found")
    search.fill("offline")
    app.see("Couldn’t reach Apple Music search")
    search.fill("")
    app.see("Topout originals")
    before = len(app.searches)
    search.press_sequentially("summit", delay=30)
    app.see("The Crimps")
    assert len(app.searches) == before + 1, "typing should send one search, not one per letter"
    expect(page.get_by_text("No Preview")).to_have_count(0)
    app.shot("song-search")
    page.get_by_role("button", name="Summit Song").click()
    app.see("30-second preview")
    assert app.playing() == ["AUDIO"], "the preview plays while you choose"
    page.get_by_role("slider", name="Song start").fill("45")
    page.get_by_role("slider", name="Song length").fill("15")
    app.see("0:45 to 1:00")
    app.shot("song-scrubber")
    app.tap("Pause preview")
    assert app.playing() == []
    app.tap("Use this song")
    assert app.playing() == BOTH
    app.button("Summit Song · The Crimps").click()  # reopens where you left it
    app.see("0:45 to 1:00")
    app.tap("Use this song")
    page.get_by_label("Caption").fill("With a song")
    app.shot("details-song")
    app.tap("Post Send")
    app.see("With a song")
    assert app.playing() == BOTH
    assert app.videos()[0]["muted"]
    app.shot("feed-song")
    saved = app.saved()["posts"][0]["music"]
    assert saved == {
        "kind": "song", "songId": "101", "title": "Summit Song", "artist": "The Crimps",
        "artworkUrl": "https://preview.test/200x200bb.jpg", "previewUrl": "https://preview.test/101.m4a",
        "storeUrl": "https://music.apple.com/us/album/summit/1?i=101", "startTimeSec": 45, "durationSec": 15,
    }, saved
    # near the end of the chosen length, the preview goes back to its start
    page.evaluate("window.__players.find(m => m.tagName === 'AUDIO').currentTime = 14.6")
    page.wait_for_timeout(1200)
    assert page.evaluate("window.__players.find(m => m.tagName === 'AUDIO').currentTime") < 3
    step("search, scrub, attach and play a song")

    # a browser that wants a tap before any sound
    strict = launch(["--autoplay-policy=document-user-activation-required"])
    strict.onboard()
    strict.page.reload()
    strict.see("Tap for sound")
    assert strict.playing() == ["VIDEO"], "without permission the clip still plays, in silence"
    strict.tap("Tap for sound")
    assert strict.playing() == BOTH
    step("asks for a tap when the browser blocks sound")

    # a stand-in for the iPhone plugin that hasn't been written yet
    fake = """
      window.__calls = [];
      const log = (name, result) => async (options) => { window.__calls.push([name, options]); return result; };
      window.Capacitor = { Plugins: { TopoutMusic: {
        search: log('search', { songs: [{ songId: '9', title: 'Native Song', artist: 'Phone', artworkUrl: 'https://preview.test/a.jpg',
          previewUrl: 'https://preview.test/9.m4a', lengthSec: 180 }] }),
        status: log('status', { canPlayCatalogContent: SUBSCRIBED }),
        play: log('play'), pause: log('pause'), resume: log('resume'), stop: log('stop') } } };
    """
    for subscribed in (True, False):
        phone = launch([], fake.replace("SUBSCRIBED", str(subscribed).lower()))
        phone.onboard()
        to_song(phone)
        phone.page.get_by_label("Search songs").fill("native")
        phone.page.get_by_role("button", name="Native Song").click()
        phone.page.get_by_role("slider", name="Song start").fill("60")
        phone.tap("Use this song", "Post Send")
        phone.see("Sent in 2 tries")
        assert phone.playing() == (["VIDEO"] if subscribed else BOTH), "previews are only for non-subscribers"
        plays = [c[1] for c in phone.page.evaluate("window.__calls") if c[0] == "play"]
        if subscribed:
            assert plays[-1] == {"songId": "9", "startTimeSec": 60, "durationSec": 30}, plays
            phone.background(True)
            assert phone.page.evaluate("window.__calls.at(-1)[0]") == "pause"
            phone.background(False)
            phone.tab("Me tab")
            phone.page.wait_for_timeout(200)
            assert phone.page.evaluate("window.__calls.at(-1)[0]") == "stop"
        else:
            assert plays == []
        assert phone.searches == []
    step("uses a full-song plugin when there is one, previews otherwise")


def run(name):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=os.environ.get("DIST", str(ROOT / "dist"))))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    # set URL to test a running dev server instead of the built app
    url = os.environ.get("URL", f"http://127.0.0.1:{server.server_port}/")
    errors = []
    with sync_playwright() as p:
        def launch(args, init=None):
            browser = p.chromium.launch(channel="chrome", args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", *args])
            return App(browser, url, errors, init)

        app = launch(["--autoplay-policy=no-user-gesture-required"])
        try:
            FLOWS[name](app, launch=launch)
        except Exception:
            app.page.screenshot(path=str(SHOTS / f"failed-{name}.png"))
            print("\n".join(dict.fromkeys(errors)))
            raise
    server.shutdown()
    if errors:
        print("\nBrowser reported problems:")
        for e in dict.fromkeys(errors):
            print("  ", e[:400])
        sys.exit(1)


if __name__ == "__main__":
    from playwright.sync_api import expect, sync_playwright

    SHOTS.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 1:
        run(sys.argv[1])
    else:
        jobs = {name: subprocess.Popen([sys.executable, __file__, name], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for name in FLOWS}
        failed = []
        for name, job in jobs.items():
            print(f"\n{name}\n{job.communicate()[0].rstrip()}", flush=True)
            if job.returncode:
                failed.append(name)
        if failed:
            sys.exit(f"\nFailed: {', '.join(failed)}")
        print("\nAll flows passed with no browser errors.")
