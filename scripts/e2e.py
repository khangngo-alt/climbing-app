#!/usr/bin/env python3
"""Clicks through the whole app in a phone-sized browser and fails on any error.

  npm run build
  python3 scripts/e2e.py            # needs: pip install playwright, and Google Chrome
  python3 scripts/e2e.py feed       # just one flow: feed, sessions, capture, music, social, drafts, edit, gyms or settings

The flows don't depend on each other, so by default they run at the same time.
Apple's songs and the gym map are faked, so this works offline and never hits their limits.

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
from urllib.parse import unquote_plus

from playwright.sync_api import expect, sync_playwright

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


CHART = {"feed": {"entry": [
    {"id": {"attributes": {"im:id": "103"}}, "im:name": {"label": "Chart Topper"}, "category": {"attributes": {"term": "Pop"}}},
    {"id": {"attributes": {"im:id": "104"}}, "im:name": {"label": "Jingle Crimps"}, "category": {"attributes": {"term": "Holiday"}}},
]}}


def track(n, title, artist):
    return {**SONGS["results"][0], "wrapperType": "track", "trackId": n, "trackName": title, "artistName": artist}


def lookup(url):
    if "id=103" in url:
        return {"results": [track(103, "Chart Topper", "The Pumped")]}
    artists = [("Odd Beta", 201), ("Night Jugs", 301)]
    return {"results": [r for name, n in artists for r in
                        ({"wrapperType": "artist", "artistName": name}, track(n, f"{name} One", name), track(n + 1, f"{name} Two", name))]}


GYM_MAP = {"elements": [
    {"type": "way", "id": 1, "center": {"lat": 40.75, "lon": -73.95}, "tags": {"name": "Far Crag Gym"}},
    {"type": "node", "id": 2, "lat": 40.713, "lon": -74.0, "tags": {"name": "Corner Boulders"}},
    *({"type": "node", "id": 10 + n, "lat": 40.8 + n / 100, "lon": -74.0, "tags": {"name": f"Gym {n}"}} for n in range(5)),
]}


class App:
    """One browser window plus the shortcuts the flows use."""

    def __init__(self, browser, url, errors, init=None, storage=None, **context):
        self.context = browser.new_context(device_scale_factor=2, storage_state=storage,
                                           **{"viewport": {"width": 390, "height": 844}, "permissions": ["camera", "microphone", "clipboard-read", "clipboard-write"], **context})
        self.searches = []
        self.apple_down = False
        self.gym_requests = []
        self.busy_gym_servers = 0
        self.context.route("https://itunes.apple.com/**", self._search)
        self.context.route("https://preview.test/**", self._media)
        self.context.route("https://overpass*/**", self._gyms)
        page = self.page = self.context.new_page()
        page.set_default_timeout(8000)
        page.on("pageerror", lambda e: errors.append(f"page error: {e}"))
        # name any file that fails to load (browsers ask for favicon.ico on their own)
        page.on("response", lambda r: r.status >= 400 and not r.url.endswith("/favicon.ico") and "overpass" not in r.url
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
        page.add_init_script("navigator.share = undefined")  # its menu is outside the page
        if init:
            page.add_init_script(init)
        page.goto(url)

    def _gyms(self, route):
        self.gym_requests.append(unquote_plus(route.request.post_data))
        if self.busy_gym_servers:
            self.busy_gym_servers -= 1
            return route.fulfill(status=504, headers={"Access-Control-Allow-Origin": "*"})
        route.fulfill(json=GYM_MAP, headers={"Access-Control-Allow-Origin": "*"})

    def _search(self, route):
        url = route.request.url
        if self.apple_down:
            return route.abort()
        if "/search?" not in url:
            return route.fulfill(json=lookup(url) if "/lookup?" in url else CHART, headers={"Access-Control-Allow-Origin": "*"})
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

    def keyboard(self, height):
        """Pretend an iPhone keyboard this tall opened (0 = closed): it covers the page without resizing it."""
        self.page.evaluate(
            """(h) => {
                Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - h });
                visualViewport.dispatchEvent(new Event('resize'));
            }""",
            height,
        )
        self.page.wait_for_timeout(350)

    def drag_sheet(self, by):
        """Drag the open sheet by its top. Down is positive."""
        self.page.wait_for_timeout(300)  # let it finish sliding in
        box = self.page.get_by_role("dialog").get_by_role("heading").first.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        self.page.mouse.move(x, y)
        self.page.mouse.down()
        self.page.mouse.move(x, y + by, steps=6)
        self.page.mouse.up()
        self.page.wait_for_timeout(300)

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
    app.scroll_feed(740)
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
    app.see("Most climbs this week")
    assert app.playing() == [], "switching feed pages must stop sound"
    app.tab("Gyms")
    app.see("Your home gym")
    app.tab("Friends")
    step("sound stops in the background, on other tabs and pages")

    for name, title in (("Notifications", "No new notifications"), ("Messages", "Messages coming soon")):
        app.tap(name)
        app.see(title)
        app.tap("OK")
        expect(page.get_by_role("dialog")).to_have_count(0)
    app.see("Liked by Dev P. and 1 other")
    like = page.get_by_role("button", name="Like", exact=True).first
    like.click()
    expect(like).to_have_attribute("aria-pressed", "true")
    app.see("Liked by Dev P. and 2 others")
    like.click()
    app.see("Liked by Dev P. and 1 other")
    app.button("Share").first.click()
    app.see("Share to iMessage / Instagram — Coming Soon")
    assert app.playing() == BOTH, "the share note must not stop the clip"
    app.shot("feed-toast")
    expect(page.get_by_text("Coming Soon")).to_have_count(0)  # goes away by itself
    for badge in ("Slab", "Crimpy", "V4", "Send"):
        expect(page.locator("[data-clip=seed-1]").get_by_text(badge, exact=True)).to_be_visible()
    expect(page.locator("[data-clip=seed-2]").get_by_text("+1", exact=True)).to_be_visible()  # three styles
    expect(page.get_by_text("Harbor Boulders · Send Train – Topout").first).to_be_attached()
    expect(page.get_by_text("Listen on Apple Music")).to_have_count(0)
    page.get_by_role("button", name=re.compile("^Comments")).first.click()
    app.see("Stealing this beta")
    app.see("Finally stuck the last move")  # a drawer, so the feed stays in view
    app.shot("comments")
    sheet = page.get_by_role("dialog", name="Comments (1)")
    share = lambda: sheet.bounding_box()["height"] / 844
    assert 0.55 <= share() <= 0.6, share()
    app.drag_sheet(-200)
    assert share() > 0.9, "dragging up makes room"
    app.drag_sheet(150)
    assert 0.55 <= share() <= 0.6, "dragging down goes back to half first"
    app.tap("Make bigger", "Make smaller")
    expect(app.button("Like comment by Dev P.")).to_have_text("1")
    app.tap("Like comment by Dev P.")
    expect(app.button("Like comment by Dev P.")).to_have_text("2")
    assert app.playing() == [], "opening comments must stop sound"
    page.get_by_label("Comment", exact=True).fill("shit beta")
    app.tap("Send")
    app.see("Check your wording")
    app.tap("Edit")
    page.get_by_label("Comment", exact=True).fill("Huge send!")
    app.keyboard(336)
    box = page.get_by_label("Comment", exact=True).bounding_box()
    assert box["y"] + box["height"] <= page.evaluate("innerHeight") - 336, "the keyboard must not cover the comment box"
    app.keyboard(0)
    app.tap("Add 🔥", "Send")
    app.see("Huge send!🔥")
    app.tap("Options for comment by Khang", "Delete comment")
    expect(page.get_by_text("Huge send!")).to_have_count(0)
    app.drag_sheet(150)
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.get_by_role("button", name=re.compile("^Comments")).nth(1).click()
    app.see("No comments yet. Be the first.")
    app.shot("comments-empty")
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.get_by_role("button", name=re.compile("^Comments")).first.click()
    page.mouse.click(195, 100)  # the dimmed part
    expect(page.get_by_role("dialog")).to_have_count(0)
    app.scroll_feed(0)
    assert app.playing() == BOTH, "closing comments carries on"
    step("header buttons, like, share, badges, comments, word filter")

    app.tap("Options for Dev P.'s post", "Report post")
    app.see("Post hidden")
    app.tap("OK")
    expect(page.get_by_text("Cave project")).to_have_count(0)
    app.tab("Me tab")
    app.tab("Gym")
    app.see("Khang (you)")
    app.tap("Elm Street Climbing")
    app.see("Jules K.")
    app.tap("Mystic Wall", "Options for Sam T.", "Block Sam T.")
    expect(page.get_by_text("Sam T.")).to_have_count(0)
    app.tab("Feed tab")
    app.see("Finally stuck the last move")  # the feed follows friends, not your gym
    app.tab("Me tab")
    expect(page.get_by_role("tab", name="Gym", exact=True)).to_have_attribute("aria-selected", "true")
    step("report, block, switch gyms, hub remembers its page")

    app.tap("Settings", "Blocked Accounts", "Unblock Sam T.")
    app.see("You haven’t blocked anyone")
    app.tap("Back", "Privacy", "Delete all my data", "Delete everything")
    app.see("Community rules")
    page.reload()
    app.see("Community rules")
    step("unblock, delete all data")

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
    app.tap("Add music")
    page.get_by_role("button", name="Send Train").click()
    app.tap("Play clip")
    assert app.playing() == BOTH
    app.tap("Post Send")
    app.see("Stuck it after three tries")
    app.see(" · 3 tries")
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
    expect(page.get_by_text("pyramid")).to_have_count(0)
    expect(page.get_by_label("Sessions: 1")).to_be_visible()
    expect(page.get_by_label("Highest V-Level: V5")).to_be_visible()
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
    app.see("Save this climb for later?")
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
    page.get_by_role("group", name="Grade").evaluate("el => el.scrollTo({left: 8 * 104, behavior: 'instant'})")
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
    expect(page.get_by_text("Dyno", exact=True).first).to_be_visible()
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
    app.see("just now · 2 tries")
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
        app.tap("Use demo clip", "Next", "Add music")

    app.apple_down = True
    to_song(app)
    app.see("Couldn’t load songs from Apple Music")
    app.see("Topout originals")
    app.apple_down = False
    app.tap("Try again")
    rows = page.get_by_role("tabpanel", name="Recommended").get_by_role("button", name=re.compile("(One|Two)( Odd| Night)"))
    expect(rows).to_have_count(4)
    expect(page.get_by_role("button", name=re.compile("One Night Jugs$"))).to_be_visible()  # artists take turns
    app.shot("song-recommended")
    app.tab("Saved")
    app.see("Tap the heart on a song")
    app.tab("Trending")
    app.see("Chart Topper")
    expect(page.get_by_text("Jingle Crimps")).to_have_count(0)
    app.tap("Save Chart Topper")
    app.tab("Saved")
    expect(app.button("Save Chart Topper")).to_have_attribute("aria-pressed", "true")
    app.shot("song-saved")
    assert app.searches == [], "ready-made lists shouldn't need searches"
    app.tab("Recommended")
    step("recommended, trending and saved songs, retry when offline")

    search = app.page.get_by_label("Search music")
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
    app.button("Summit Song The Crimps").click()
    app.see("30-second preview")
    assert app.playing() == ["AUDIO"], "the preview plays while you choose"
    page.get_by_role("slider", name="Song start").fill("45")
    page.get_by_role("slider", name="Song length").fill("15")
    app.see("0:45 to 1:00")
    app.shot("song-scrubber")
    app.tap("Pause preview")
    assert app.playing() == []
    app.tap("Use this song")
    assert app.playing() == [], "nothing plays until you ask"
    app.tap("Play clip")
    assert app.playing() == BOTH
    app.button("Summit Song The Crimps").click()  # reopens where you left it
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
    app.see("Summit Song – The Crimps")
    # after a tap, the bars follow the real sound rather than pulsing by themselves
    page.wait_for_function("document.querySelector('[data-beat]')?.dataset.mode === 'live'")
    heights = "[...document.querySelectorAll('[data-mode=live] > span')].map(b => b.style.transform).join()"
    seen = {page.evaluate(heights) for _ in range(12) if page.wait_for_timeout(100) is None}
    assert len(seen) > 5, f"the bars should move with the song: {seen}"
    step("search, scrub, attach and play a song, bars follow the sound")

    # A browser that wants a tap before any sound. Chrome counts Playwright looking at the page
    # as a tap, so open a ready-made account and leave it alone until the clip has started.
    strict = launch(["--autoplay-policy=document-user-activation-required"], storage=app.context.storage_state())
    strict.page.wait_for_timeout(1500)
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
        phone.page.get_by_label("Search music").fill("native")
        phone.button("Native Song Phone").click()
        phone.page.get_by_role("slider", name="Song start").fill("60")
        phone.tap("Use this song", "Post Send")
        phone.see("just now · 2 tries")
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


@flow
def social(app, **_):
    page = app.page
    page.get_by_label("Your name").fill("Khang")
    username = page.get_by_label("Username")
    expect(username).to_have_value("khang")  # suggested from the name
    app.tap("I agree to these")
    username.fill("Maya.Climbs")
    app.see("That username is taken.")
    expect(app.button("Start climbing")).to_be_disabled()
    username.fill("khang.n")
    app.tap("Start climbing")
    step("pick a username")

    app.tab("Groups")
    board = page.get_by_role("list")
    expect(board.get_by_role("listitem")).to_have_count(4)
    expect(page.get_by_label("1. Maya R.: 9 climbs")).to_be_visible()
    expect(page.get_by_label("4. You: 0 climbs")).to_be_visible()
    app.see("Maya, Dev and 3 others are on Topout")
    app.shot("groups")
    page.get_by_role("button", name="Maya, Dev").click()
    page.get_by_label("Search climbers").fill("@jules")
    expect(page.get_by_role("dialog").get_by_role("button", name="Add")).to_have_count(1)
    app.tap("Add Jules K.")
    expect(app.button("Remove Jules K.")).to_be_visible()
    app.shot("friends")
    app.tap("Invite someone")
    app.see("Copied")
    assert "@khang.n" in page.evaluate("navigator.clipboard.readText()")
    app.tap("OK", "Close")
    expect(page.get_by_label("1. Jules K.: 11 climbs")).to_be_visible()
    app.tab("Friends")
    app.see("Flashed the new arete set")  # a friend from another gym
    step("leaderboard, find and add a friend, invite")

    app.tab("Groups")
    page.get_by_role("button", name="Meet New People").click()
    app.see("Climbers at Harbor Boulders")
    app.see("Dawn Patrol")
    app.shot("people")
    app.tap("Remove Noor A.", "Close")
    expect(page.get_by_text("Noor A.")).to_have_count(0)
    app.tap("Create a Group")
    page.get_by_label("Group name").fill("Tuesday Crushers")
    app.tap("Maya R.", "Create group")
    app.see("Invite code")
    app.shot("group")
    code = app.saved()["groups"][0]["code"]
    app.tap("Share code")
    app.see("Copied")
    assert code in page.evaluate("navigator.clipboard.readText()")
    app.tap("OK", "Close")
    app.see("Your groups")
    app.tap("Join with a code")
    page.get_by_label("Invite code").fill("zzz-999")
    app.tap("Join group")
    app.see("No group on this phone has that code")
    page.get_by_label("Invite code").fill("crux 42")
    app.shot("join")
    app.tap("Join group")
    page.get_by_role("dialog", name="Crux Crew").wait_for()
    app.tap("Close")
    expect(page.get_by_label("4. Noor A.: 4 climbs")).to_be_visible()  # back on the board as a group member
    page.get_by_role("button", name="Find a Group").click()
    app.tap("Join Cave Dwellers", "Close")
    page.reload()
    app.tab("Groups")
    app.tap("Open Tuesday Crushers", "Leave group")
    page.get_by_role("dialog", name="Leave Tuesday Crushers?").get_by_role("button", name="Leave group").click()
    expect(page.get_by_text("Tuesday Crushers")).to_have_count(0)
    assert [g["id"] for g in app.saved()["groups"]] == ["cave", "crux"]
    step("meet people, create, join, find and leave groups")

    app.tab("Me tab")
    expect(page.get_by_role("heading", name="@khang.n")).to_be_visible()
    expect(page.get_by_label("Friends: 3")).to_be_visible()
    app.tap("Edit Profile")
    page.get_by_label("Username").fill("devonrock")
    app.see("That username is taken.")
    expect(app.button("Save")).to_be_disabled()
    page.get_by_label("Username").fill("khang_sends")
    page.get_by_label("Your name").fill("Khang N")
    page.get_by_label("Bio").fill("shit at slab")
    app.tap("Save")
    app.see("Check your wording")
    app.tap("Edit")
    page.get_by_label("Bio").fill("Slab lover. Projecting V6.")
    app.shot("edit-profile")
    app.tap("Save")
    page.reload()
    app.tab("Me tab")
    expect(page.get_by_role("heading", name="@khang_sends")).to_be_visible()
    app.see("Slab lover. Projecting V6.")
    app.tap("Add Friends")
    page.get_by_role("dialog", name="Friends").wait_for()
    app.tap("Close")
    app.shot("profile")
    step("profile, edit, add friends")


@flow
def drafts(app, **_):
    page = app.page
    app.onboard()
    app.tab("New climb")
    expect(page.get_by_text("Drafts")).to_have_count(0)
    app.upload(str(ROOT / "public" / "demo" / "slab.mp4"))
    app.tap("Next", "V6", "Flash", "Crimpy", "Add music")
    page.get_by_label("Search music").fill("summit")
    app.button("Summit Song The Crimps").click()
    page.get_by_role("slider", name="Song start").fill("50")
    app.tap("Use this song")
    page.get_by_label("Caption").fill("Later")
    app.tap("Save Draft")
    app.see("Draft saved")
    app.tap("OK")
    state = app.saved()
    assert len(state["posts"]) == 4 and state["sessions"] == [] and len(state["drafts"]) == 1
    page.reload()
    app.tab("New climb")
    app.tap("Drafts (1)")
    app.see("V6 · Flash")
    app.shot("drafts")
    app.tap("Resume draft V6")
    expect(app.button("V6")).to_have_attribute("aria-pressed", "true")
    expect(app.button("Crimpy")).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_label("Caption")).to_have_value("Later")
    app.tap("Play clip")
    assert app.playing() == BOTH, "the saved clip and song should come back"
    assert app.videos()[0]["width"] > 0
    app.button("Summit Song The Crimps").click()
    app.see("0:50 to 1:20")
    app.tap("Use this song", "Close")  # nothing changed, so nothing to ask
    expect(page.get_by_role("dialog")).to_have_count(0)
    step("save a draft, reload, resume")

    app.tab("Me tab")
    app.tap("Drafts (1)", "Resume draft V6", "V7", "Close")
    app.see("Save your changes?")
    app.tap("Save draft", "OK", "Drafts (1)", "Resume draft V7", "Post Send")
    app.see("Later")
    state = app.saved()
    assert state["drafts"] == [] and state["posts"][0]["grade"] == 7
    assert state["posts"][0]["music"]["startTimeSec"] == 50
    page.reload()
    app.see("Later")
    app.playing()
    assert app.videos()[0]["width"] > 0, "the clip must outlive its draft"
    app.tab("Me tab")
    expect(page.get_by_label("Flashes: 1")).to_be_visible()
    step("edit and post a draft")

    app.tab("New climb")
    app.tap("Use demo clip", "Next", "Save Draft", "OK")
    app.tap("Drafts (1)", "Delete draft V3", "Delete draft")
    app.see("No drafts")
    assert app.saved()["drafts"] == []
    step("delete a draft")


@flow
def edit(app, **_):
    page = app.page
    app.onboard()
    app.tab("New climb")
    app.tap("Use demo clip", "Next", "Remove clip")
    page.get_by_role("dialog").get_by_role("button", name="Remove clip").click()
    with page.expect_file_chooser() as chooser:
        app.tap("Add a clip")
    chooser.value.set_files(long_clip())
    app.tap("Edit clip")
    expect(page.get_by_role("slider", name="Clip end")).to_have_attribute("aria-valuenow", "30")  # starts within the limit
    page.get_by_role("slider", name="Clip end").press("ArrowLeft")
    app.shot("edit-trim")
    app.tap("Done", "Cover")
    page.get_by_role("slider", name="Cover moment").fill("12")
    app.shot("edit-cover")
    app.tap("Use this cover", "Tag people", "Tag Maya R.", "Tag Dev P.", "Untag Dev P.", "Done")
    app.see("With Maya R.")
    app.tap("More: Hold color", "V6")
    page.get_by_label("Caption").fill("First version")
    app.shot("edit-new")
    app.tap("Friends · 3 people", "Only me", "Post Send")
    app.see("Only you")  # lands on the profile, where private posts show
    video = app.saved()["posts"][0]["video"]
    assert video["coverSec"] == 12 and abs(video["trim"]["endSec"] - 29) < 0.6, video
    app.tab("Feed tab")
    app.see("Finally stuck the last move")
    expect(page.get_by_text("First version")).to_have_count(0)
    step("swap, trim, cover, tag, post privately")

    def reopen():
        app.tab("Me tab")
        app.tab("Me")
        app.tap("Options for Khang's post", "Edit post")
        app.see("Edit climb")

    reopen()
    expect(app.button("Save Draft")).to_have_count(0)
    app.tap("Close")  # nothing changed, so nothing to ask
    reopen()
    app.tap("V8", "Close")
    app.see("Save your changes?")
    app.tap("Discard changes")
    assert app.saved()["posts"][0]["grade"] == 6
    reopen()
    app.tap("V8", "Flash", "Only me", "Friends · 3 people")
    page.get_by_label("Caption").fill("Second version")
    app.shot("edit-post")
    app.tap("Save changes")
    app.see("Second version")
    app.see("With Maya R.")
    expect(page.get_by_label("Highest V-Level: V8")).to_be_visible()  # the log follows
    app.tab("Log")
    expect(page.get_by_label("Flashes: 1")).to_be_visible()
    app.tab("Feed tab")
    app.see("Second version")
    page.reload()
    app.see("Second version")
    app.playing()
    assert app.videos()[0]["width"] > 0, "the clip must survive editing"
    step("edit a post, discard, save, log follows")


@flow
def gyms(app, launch, **_):
    page = app.page
    # Playwright's default is to refuse location
    app.tap("Share Location to Find Nearby Gyms")
    app.see("Location is off for Topout")
    assert app.gym_requests == []
    page.get_by_label("Search gyms").fill("  My  Garage Wall ")
    app.tap("Use “My Garage Wall” as my gym")
    expect(app.button("My Garage Wall")).to_have_attribute("aria-pressed", "true")
    app.shot("gym-typed")
    app.onboard()  # sample friends still fill the feed
    page.reload()
    app.tab("Me tab")
    app.see("My Garage Wall")
    app.tab("Gym")
    app.see("You’re the first one here")
    page.get_by_label("Search gyms").fill("shit gym")
    app.tap("Use “shit gym” as my gym")
    app.see("Check your wording")
    app.tap("Edit")
    step("location refused, gym typed by hand")

    here = launch(["--autoplay-policy=no-user-gesture-required"], geolocation={"latitude": 40.712345, "longitude": -74.006789},
                  permissions=["geolocation", "camera", "microphone"])
    here.onboard()
    here.tab("Gyms")
    here.busy_gym_servers = 2
    here.tap("Share Location to Find Nearby Gyms")
    here.see("isn’t answering right now")
    here.busy_gym_servers = 1
    here.tap("Share Location to Find Nearby Gyms")
    near = here.page.get_by_role("region", name="Nearby gyms").get_by_role("button")
    expect(near).to_have_count(6)  # five, and a button for the rest
    expect(near.first).to_have_text(re.compile(r"Corner Boulders0\.\d (mi|km)"))
    assert len(here.gym_requests) == 4, "the second server is asked when the first is busy"
    assert "40.71,-74.01)" in here.gym_requests[-1] and "40.712" not in here.gym_requests[-1], "only a rounded position is sent"
    here.shot("gyms-nearby")
    here.tap("Show all 7")
    expect(near).to_have_count(7)
    near.first.click()
    expect(here.page.get_by_role("heading", name="Corner Boulders")).to_be_visible()
    saved = json.dumps(here.saved())
    assert here.saved()["profile"]["gymId"] == "osm-node-2" and "40.7" not in saved, "location must never be stored"
    step("busy servers, nearby gyms by distance, only a rounded location sent")

    here.tab("New climb")
    here.tap("Use demo clip", "Next", "Corner Boulders")
    dialog = here.page.get_by_role("dialog", name="Where was this?")
    dialog.get_by_label("Search gyms").fill("far")
    here.shot("gym-sheet")
    dialog.get_by_role("button", name="Far Crag Gym").click()
    here.tap("Post Send")
    here.see("Far Crag Gym")
    here.tab("New climb")
    here.tap("Session")
    here.see("Where are you climbing?")
    expect(here.page.get_by_role("button", name="Corner Boulders")).to_have_attribute("aria-pressed", "true")
    here.tap("Start session")
    here.see("Corner Boulders")
    here.page.reload()
    here.tab("Feed tab")
    here.see("Far Crag Gym")
    here.tab("Groups")
    here.see("Climbers and groups at Corner Boulders")
    here.page.get_by_role("button", name="Meet New People").click()
    here.see("Nobody else here yet")
    step("pick a gym for a climb and a session, names survive a reload")


@flow
def settings(app, **_):
    page = app.page
    app.onboard()
    app.tab("New climb")
    app.upload(str(ROOT / "public" / "demo" / "slab.mp4"))
    app.tap("Next")
    page.get_by_label("Caption").fill("Delete me")
    app.tap("Post Send")
    app.see("Delete me")
    app.tab("Me tab")
    app.tap("Settings")
    app.shot("settings")

    def edit():
        app.tap("Edit profile, Khang, @khang")

    edit()
    app.tap("Close")  # nothing changed
    edit()
    page.get_by_label("Email").fill("nope")
    app.see("doesn’t look like an email")
    expect(app.button("Save")).to_be_disabled()
    page.get_by_label("Email").fill("k@example.com")
    page.get_by_label("Phone Number").fill("12")
    app.see("doesn’t look like a phone number")
    page.get_by_label("Phone Number").fill("+1 (555) 010-0222")
    app.keyboard(336)
    box = page.get_by_label("Phone Number").bounding_box()
    assert box["y"] + box["height"] <= page.evaluate("innerHeight") - 336, "the keyboard must not cover the field"
    app.keyboard(0)
    with page.expect_file_chooser() as chooser:
        app.tap("Change profile picture")
    chooser.value.set_files(str(ROOT / "public" / "demo" / "cave.jpg"))
    app.see("Change picture")
    app.shot("edit-profile-photo")
    app.tap("Close")
    app.see("Discard your changes?")
    app.tap("Keep editing", "Save")
    app.see("Account / Preferences")  # back where it was opened from
    profile = app.saved()["profile"]
    assert profile["email"] == "k@example.com" and profile["phone"] == "+1 (555) 010-0222"
    assert profile["photo"].startswith("data:image/jpeg") and len(profile["photo"]) < 80_000, len(profile["photo"])
    edit()
    app.tap("Change profile picture", "Remove picture", "Close", "Discard changes")
    assert "photo" in app.saved()["profile"]
    step("edit profile from settings: picture, email, phone")

    for name, text in (("Notifications", "doesn’t send notifications yet"), ("Blocked Accounts", "haven’t blocked anyone"),
                       ("Recently Deleted", "stay here for 30 days"), ("Help & Support", "Cheer people on")):
        app.tap(name)
        app.see(text)
        app.tap("Back")
    app.tap("Send Feedback")
    app.see("Feedback is coming soon")
    app.tap("Join our Discord")
    app.see("Our Discord is coming soon")
    app.tap("Back")
    step("settings pages")

    def delete():
        app.tab("Me")
        app.tap("Options for Khang's post", "Delete post")
        app.see("Nothing shared yet")

    delete()
    page.reload()
    app.tab("Me tab")
    app.tap("Settings", "Recently Deleted")
    app.see("30 days left")
    app.shot("deleted")
    app.tap("Restore V3", "Back", "Back")
    app.tab("Feed tab")
    app.see("Delete me")
    app.playing()
    assert app.videos()[0]["width"] > 0, "the clip must come back with its post"
    app.tab("Me tab")
    delete()
    app.tap("Settings", "Recently Deleted", "Delete V3 forever", "Delete forever")
    app.see("stay here for 30 days")
    assert app.saved()["trash"] == [] and len(app.saved()["sessions"]) == 1, "the log keeps the climb"
    app.tap("Back")
    step("delete, restore with its clip, delete for good")

    before = app.saved()
    app.tap("Sign Out")
    app.see("Are you sure you want to sign out?")
    app.tap("Cancel")
    app.tap("Sign Out", "Sign out")
    app.see("Welcome back")
    page.reload()
    app.see("Welcome back")
    app.shot("welcome-back")
    app.tap("Sign back in")
    app.see("Finally stuck the last move")
    assert app.saved() == before, "signing out must not lose anything"
    step("sign out, reload, sign back in")


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=os.environ.get("DIST", str(ROOT / "dist"))))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    # set URL to test a running dev server instead of the built app
    return os.environ.get("URL", f"http://127.0.0.1:{server.server_port}/")


def run(name):
    url = serve()
    errors = []
    with sync_playwright() as p:
        def launch(args, init=None, storage=None, **context):
            browser = p.chromium.launch(channel="chrome", args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", *args])
            return App(browser, url, errors, init, storage, **context)

        app = launch(["--autoplay-policy=no-user-gesture-required"])
        try:
            FLOWS[name](app, launch=launch)
        except Exception:
            app.page.screenshot(path=str(SHOTS / f"failed-{name}.png"))
            print("\n".join(dict.fromkeys(errors)))
            raise
    if errors:
        print("\nBrowser reported problems:")
        for e in dict.fromkeys(errors):
            print("  ", e[:400])
        sys.exit(1)


if __name__ == "__main__":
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
