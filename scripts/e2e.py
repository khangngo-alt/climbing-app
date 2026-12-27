#!/usr/bin/env python3
"""Clicks through the whole app in a phone-sized browser and fails on any error.

  npm run build
  python3 scripts/e2e.py            # needs: pip install playwright, and Google Chrome
  python3 scripts/e2e.py feed       # just one flow: feed, sessions, capture, music, social, drafts, edit, profile, gyms,
                                    # settings, cloud, messages, offline or account

The flows don't depend on each other, so by default several run at the same time.
Apple's songs, the gym map and Supabase are faked, so this works offline and never touches real data.
Most flows run in the demo; cloud, messages, offline and account cover the parts with a login.

This runs in desktop Chrome. It does NOT test the iPhone; check the camera, sound and
saved clips on a real phone.
"""
import datetime
import functools
import http.server
import io
import json
import math
import os
import re
import struct
import subprocess
import sys
import threading
import uuid
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import unquote_plus

from playwright.sync_api import expect, sync_playwright

from fake_supabase import FakeSupabase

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


@functools.cache
def preview():
    """30 seconds of sound, like Apple's previews: a beat, twice a second, over a changing note."""
    rate = 8000
    wave_at = lambda t: (1 - t * 2 % 1) * 0.5 * math.sin(2 * math.pi * 90 * t) + 0.3 * math.sin(2 * math.pi * (300 + 200 * int(t * 3 % 5)) * t)
    file = io.BytesIO()
    with wave.open(file, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(b"".join(struct.pack("<h", int(20000 * wave_at(n / rate))) for n in range(30 * rate)))
    return file.getvalue()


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


SAMPLE_POSTS = [
    {"id": "sample-1", "authorId": "maya", "hours": 2, "grade": 4, "color": "Yellow", "attempts": 6, "sent": True, "styles": ["Slab", "Crimpy"],
     "caption": "Finally stuck the last move. Heel hook was the whole secret.", "music": {"kind": "loop", "id": "send-train"},
     "video": {"kind": "demo", "id": "slab"}, "bumps": ["dev", "noor"],
     "comments": [{"id": "c1", "authorId": "dev", "text": "That heel! Stealing this beta.", "at": 0, "likes": ["maya"]}]},
    {"id": "sample-2", "authorId": "dev", "hours": 20, "grade": 6, "color": "Green", "attempts": 14, "sent": False, "styles": ["Cave", "Overhang", "Dyno"],
     "caption": "Cave project, session three. Anyone have beta for the second dyno?", "music": {"kind": "none"},
     "video": {"kind": "demo", "id": "cave"}, "bumps": ["maya"], "comments": []},
    {"id": "sample-3", "authorId": "jules", "hours": 28, "grade": 3, "color": "Pink", "attempts": 1, "sent": True, "styles": ["Slopers"],
     "caption": "Flashed the new arete set.", "music": {"kind": "loop", "id": "slab-flow"},
     "video": {"kind": "demo", "id": "arete"}, "bumps": ["sam", "maya", "noor"], "comments": []},
    {"id": "sample-4", "authorId": "noor", "hours": 50, "grade": 2, "color": "Blue", "attempts": 3, "sent": True, "styles": ["Slab"],
     "caption": "First V2 outside my comfort zone.", "music": {"kind": "loop", "id": "warm-up"},
     "video": {"kind": "demo", "id": "slab"}, "bumps": [], "comments": []},
]


class App:
    """One browser window plus the shortcuts the flows use."""

    def __init__(self, browser, url, errors, init=None, storage=None, server=None, **context):
        """server: a FakeSupabase to log in to. Without one, this opens the demo."""
        self.context = browser.new_context(device_scale_factor=2, storage_state=storage,
                                           **{"viewport": {"width": 390, "height": 844}, "permissions": ["camera", "microphone", "clipboard-read", "clipboard-write"], **context})
        self.searches = []
        self.apple_down = False
        self.unreadable_previews = False
        self.gym_requests = []
        self.busy_gym_servers = 0
        (server or FakeSupabase()).attach(self.context)
        self.context.route("https://itunes.apple.com/**", self._search)
        self.context.route("https://preview.test/**", self._media)
        self.context.route("https://overpass*/**", self._gyms)
        page = self.page = self.context.new_page()
        page.set_default_timeout(8000)
        page.on("pageerror", lambda e: errors.append(f"page error: {e}"))
        # name any file that fails to load (browsers ask for favicon.ico on their own)
        page.on("response", lambda r: r.status >= 400 and not r.url.endswith("/favicon.ico") and "overpass" not in r.url and "/v1/" not in r.url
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
        if not server:
            page.add_init_script("try { localStorage.setItem('topout-demo', '1') } catch {}")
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
        cors = {"Access-Control-Allow-Origin": "*"}
        if route.request.url.endswith(".jpg"):
            return route.fulfill(path=str(ROOT / "public" / "demo/cave.jpg"), headers=cors)
        # like Apple, answer requests for part of the file: without that a browser can't skip ahead in it
        song = preview()
        if "range" not in route.request.headers:  # downloaded whole, to draw its waveform
            return route.fulfill(body=b"not sound" if self.unreadable_previews else song, content_type="audio/wav", headers=cors)
        first, _, last = route.request.headers.get("range", "bytes=0-").removeprefix("bytes=").partition("-")
        first, last = int(first), int(last or len(song) - 1)
        route.fulfill(status=206, body=song[first:last + 1], content_type="audio/wav",
                      headers={**cors, "Accept-Ranges": "bytes", "Content-Range": f"bytes {first}-{last}/{len(song)}"})

    def button(self, name, exact=True):
        # or a row in a ··· menu
        return self.page.get_by_role("button", name=name, exact=exact).or_(self.page.get_by_role("menuitem", name=name, exact=exact))

    def song_part(self, text):
        """The chosen part of the song, such as "0:07 to 0:22"."""
        expect(self.page.get_by_role("slider", name="Song part")).to_have_attribute("aria-valuetext", text)

    def buttons_clear_of_clip(self, button="Like"):
        """On a climb's own page, what's below the clip must not reach over it or off the screen."""
        self.page.wait_for_timeout(300)
        card = self.page.locator("[data-climb]:not([inert]) [data-card]").bounding_box()
        below = self.button(button).last.bounding_box()
        screen = self.page.viewport_size
        assert card["height"] > 150 and card["y"] + card["height"] <= below["y"], (card, below)
        assert below["y"] + below["height"] <= screen["height"], (below, screen)

    def clip_fills_card(self, sideways=False):
        """No black bars on a climb's own page: upright clips fill it, sideways ones have a blur behind them."""
        found = self.page.evaluate("""() => {
          const card = document.querySelector('[data-climb]:not([inert]) [data-card]');
          const video = window.__players.find(m => m.tagName === 'VIDEO' && !m.paused && card.contains(m));
          const blur = video.closest('button').parentElement.querySelector('[data-blur]');
          const [a, b] = [card, video].map(e => e.getBoundingClientRect());
          return { fit: getComputedStyle(video).objectFit, sameSize: Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1,
                   blurred: !!blur && blur.getContext('2d').getImageData(16, 9, 1, 1).data[3] === 255 };
        }""")
        assert found == {"fit": "contain" if sideways else "cover", "sameSize": True, "blurred": sideways}, found

    def drag(self, target, by):
        """Drag something sideways by its middle."""
        box = target.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        self.page.mouse.move(x, y)
        self.page.mouse.down()
        self.page.mouse.move(x + by, y, steps=8)
        self.page.mouse.up()

    def tap(self, *names):
        for name in names:
            self.button(name).click()

    def tab(self, name):
        self.page.get_by_role("tab", name=name, exact=True).click()

    def see(self, text):
        # screens stay in the page, hidden, under what opened from them
        expect(self.page.get_by_text(text).filter(visible=True).first).to_be_visible()

    def playing(self):
        self.page.wait_for_timeout(700)
        return sorted(self.page.evaluate("window.__players.filter(m => !m.paused).map(m => m.tagName)"))

    def videos(self):
        return self.page.evaluate("window.__players.filter(m => !m.paused && m.tagName === 'VIDEO')"
                                  ".map(m => ({muted: m.muted, time: m.currentTime, width: m.videoWidth}))")

    def song_time(self):
        return self.page.evaluate("window.__players.find(m => m.tagName === 'AUDIO').currentTime")

    def saved(self):
        return json.loads(self.page.evaluate("localStorage.getItem('topout-state-v1')"))

    def sign_up(self, email, name, username=None):
        self.page.get_by_role("tab", name="Sign Up").click()
        self.page.get_by_label("Email").fill(email)
        self.page.get_by_label("Password").fill("climbing123")
        self.page.get_by_label("Full name").fill(name)
        if username:
            self.page.get_by_label("Username").fill(username)
        self.tap("I agree to these", "Create account")

    def log_in(self, email, password="climbing123"):
        self.page.get_by_role("tab", name="Log In").click()
        self.page.get_by_label("Email").fill(email)
        self.page.get_by_label("Password").fill(password)
        self.tap("Log in")

    def sign_out(self):
        self.tab("Me tab")
        self.tap("Settings", "Sign Out", "Sign out")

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
        self.add_samples()

    def add_samples(self):
        """The demo starts empty, so give it a gym and posts from other people to test with."""
        self.see("Nothing here yet")
        self.page.evaluate("""posts => {
          const state = JSON.parse(localStorage.getItem('topout-state-v1'));
          state.gyms.push({ id: 'typed-harbor', name: 'Harbor Boulders' });
          state.profile.gymId ||= 'typed-harbor';
          const hour = 3600_000;
          state.posts = posts.map(({ hours, ...p }) => ({ ...p, gymId: 'typed-harbor', createdAt: Date.now() - hours * hour,
            comments: p.comments.map((c) => ({ ...c, at: Date.now() - hour })) }));
          localStorage.setItem('topout-state-v1', JSON.stringify(state));
        }""", SAMPLE_POSTS)
        self.page.reload()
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
    app.scroll_feed(705)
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

    like = app.button("Like").first
    app.button("Pause").dblclick()
    expect(page.locator("[data-burst=like]")).to_be_visible()
    expect(like).to_have_attribute("aria-pressed", "true")
    app.see("Liked by Dev P. and 2 others")
    assert app.playing() == BOTH, "a double tap must not pause"
    expect(page.locator("[data-burst]")).to_have_count(0)
    app.button("Pause").dblclick()
    expect(page.locator("[data-burst=unlike]")).to_be_visible()
    expect(like).to_have_attribute("aria-pressed", "false")
    app.button("Pause").click()
    app.button("Play").dblclick()  # the first tap resumes, the second makes it a like
    expect(like).to_have_attribute("aria-pressed", "true")
    assert app.playing() == BOTH
    app.button("Pause").dblclick()
    expect(like).to_have_attribute("aria-pressed", "false")
    app.tap("Mute music")
    assert app.playing() == ["VIDEO"], "muting stops the song, not the clip"
    app.tap("Pause", "Play")
    assert app.playing() == ["VIDEO"], "still muted after a pause"
    app.tap("Unmute music")
    assert app.playing() == BOTH
    app.button("Pause").focus()
    page.keyboard.press("Enter")
    expect(app.button("Play")).to_be_visible()  # keys pause at once
    page.keyboard.press("Enter")
    step("double-tap likes and unlikes; one tap still pauses; mute the music")

    app.tab("Me tab")
    assert app.playing() == [], "changing tabs must stop sound"
    app.tab("Feed tab")
    assert app.playing() == BOTH
    app.tab("Groups")
    app.see("Most climbs this week")
    assert app.playing() == [], "switching feed pages must stop sound"
    app.tab("Gyms")
    app.see("Your home gym")
    app.see("Finally stuck the last move")
    assert app.playing() == BOTH, "posts from your gym play here too"
    app.tab("Friends")
    step("sound stops in the background, on other tabs and pages")

    for name, title in (("Notifications", "No new notifications"),):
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
    app.see("Send to…")
    page.get_by_label("Add a message").fill("Look at that heel")
    app.tap("Send to Noor A.")
    expect(app.button("Sent to Noor A.")).to_be_disabled()
    app.shot("send-climb")
    app.tap("Close")
    assert app.playing() == BOTH, "closing it carries on with the clip"
    app.tap("Messages")
    app.see("You: Look at that heel")
    app.tap("New message", "Message Dev P.")
    app.see("sample climbers can’t answer")
    page.get_by_label("Message", exact=True).fill("shit")
    app.tap("Send")
    app.see("Check your wording")
    app.tap("Edit")
    page.get_by_label("Message", exact=True).fill("Climb tonight?")
    page.keyboard.press("Enter")
    app.see("Climb tonight?")
    app.tap("Back")
    app.see("You: Climb tonight?")
    page.reload()
    app.tap("Messages")
    app.see("You: Climb tonight?")
    app.tap("Back")
    for badge in ("Slab", "Crimpy", "V4", "Send"):
        expect(page.locator("[data-clip=sample-1]").get_by_text(badge, exact=True)).to_be_visible()
    expect(page.locator("[data-clip=sample-2]").get_by_text("+1", exact=True)).to_be_visible()  # three styles
    expect(page.get_by_text("Topout · Send Train").first).to_be_attached()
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

    app.tap("Options for Dev P.'s post", "Report")
    app.see("Post hidden")
    app.tap("OK")
    expect(page.get_by_text("Cave project")).to_have_count(0)
    app.tab("Me tab")
    app.tab("Gym")
    app.see("Khang (you)")
    app.tap("Change home gym")
    page.get_by_label("Search gyms").fill("Elm Street")
    app.tap("Use “Elm Street” as my gym")
    expect(page.get_by_role("heading", name="Elm Street")).to_be_visible()
    expect(page.get_by_label("Search gyms")).to_have_count(0)  # folds away once you've picked
    app.shot("gym-tab")
    app.tab("Feed tab")
    app.tap("Options for Noor A.'s post", "Block Noor A.")
    expect(page.get_by_text("Noor A.")).to_have_count(0)
    app.see("Finally stuck the last move")  # the feed follows friends, not your gym
    app.tab("Me tab")
    expect(page.get_by_role("tab", name="Gym", exact=True)).to_have_attribute("aria-selected", "true")
    step("report, block, switch gyms, hub remembers its page")

    app.tap("Settings", "Blocked Accounts", "Unblock Noor A.")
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
    app.see(" – 3 tries")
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
    expect(page.get_by_text("streak")).to_have_count(0)
    app.shot("log")
    app.tap("Watch V5 Green try 3", "Play clip")
    assert app.playing() == ["VIDEO"]
    app.tap("Close")
    assert app.playing() == []
    step("demo clip, undo, end session, stats, history playback")

    app.tab("Me")
    app.tap("Open V5 Green, Send")
    assert app.playing() == BOTH, "a climb opened from the grid plays with its music"
    app.shot("climb-view")
    app.clip_fills_card(sideways=True)
    app.buttons_clear_of_clip()
    app.button("Pause").dblclick()
    app.see("Liked by you")
    app.tap("Comments, 0")
    app.see("No comments yet")
    assert app.playing() == [], "comments stop the clip"
    page.keyboard.press("Escape")
    assert app.playing() == BOTH, "closing comments goes back to the climb"
    app.tap("Close")
    assert app.playing() == []
    expect(app.button("Open V5 Green, Send")).to_be_visible()
    app.tab("Log")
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
    app.see(" – 2 tries")
    app.tab("Me tab")
    app.tab("Log")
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
    app.see("Tap the bookmark on a song")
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
    app.song_part("0:00 to 0:15")
    app.see("The Crimps")
    page.locator("[data-wave=real]").wait_for()
    part, start, end = (page.get_by_role("slider", name=f"Song {name}") for name in ("part", "start", "end"))
    page.wait_for_timeout(300)  # let the sheet finish sliding in
    second = part.bounding_box()["width"] / 15
    app.drag(part, 7 * second)
    app.song_part("0:07 to 0:22")
    part.press("ArrowRight")
    app.song_part("0:08 to 0:23")
    page.wait_for_timeout(500)
    assert 8 <= app.song_time() < 10, f"dragging moves what you hear: {app.song_time()}"
    app.shot("song-scrubber")
    app.drag(start, 4 * second)
    app.song_part("0:12 to 0:23")
    app.drag(end, -20 * second)
    app.song_part("0:12 to 0:17")  # no shorter than 5 seconds
    app.drag(end, 20 * second)
    app.song_part("0:12 to 0:30")
    end.press("ArrowLeft")
    app.song_part("0:12 to 0:29")
    app.tap("Length: 17 seconds")
    app.song_part("0:00 to 0:30")
    app.tap("Length: 30 seconds", "Length: 10 seconds")
    app.song_part("0:00 to 0:15")
    page.wait_for_timeout(400)  # the music moves to the new part
    line = page.get_by_role("slider", name="Playback position")
    line.fill("9")
    assert 9 <= app.song_time() < 11, f"the line jumps within the part: {app.song_time()}"
    page.wait_for_timeout(500)
    assert float(line.input_value()) > 9, "and follows the music"
    app.tap("Save Summit Song")
    expect(app.button("Save Summit Song")).to_have_attribute("aria-pressed", "true")
    assert [x["songId"] for x in app.saved()["savedSongs"]] == ["103", "101"] or [x["songId"] for x in app.saved()["savedSongs"]] == ["101", "103"]
    expect(app.button("Remove song")).to_have_count(0)  # there's none on the climb yet
    part.press("PageUp")
    part.press("ArrowLeft")
    part.press("ArrowLeft")
    app.song_part("0:08 to 0:23")
    app.tap("Pause preview")
    assert app.playing() == []
    app.tap("Use this song")
    assert app.playing() == [], "nothing plays until you ask"
    app.tap("Play clip")
    assert app.playing() == BOTH
    song_row = app.button("Summit Song The Crimps")
    song_row.click()  # reopens where you left it
    app.song_part("0:08 to 0:23")
    part.press("PageDown")
    page.mouse.click(195, 30)  # above the sheet: nothing changes
    expect(part).to_have_count(0)
    song_row.click()
    app.song_part("0:08 to 0:23")
    app.tap("Remove song")
    expect(song_row).to_have_count(0)
    app.tap("Add music")
    search.fill("summit")
    song_row.click()
    part.press("PageUp")
    part.press("ArrowLeft")
    part.press("ArrowLeft")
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
        "storeUrl": "https://music.apple.com/us/album/summit/1?i=101", "startTimeSec": 0, "previewStartSec": 8, "durationSec": 15,
    }, saved
    assert 8 <= app.song_time() < 15, f"the post plays the chosen part: {app.song_time()}"
    # at the end of the chosen part, the song goes back to its start
    page.evaluate("window.__players.find(m => m.tagName === 'AUDIO').currentTime = 22.6")
    page.wait_for_timeout(1200)
    assert 8 <= app.song_time() < 11, app.song_time()
    app.see("The Crimps · Summit Song")
    # after a tap, the bars follow the real sound rather than pulsing by themselves
    page.wait_for_function("document.querySelector('[data-beat]')?.dataset.mode === 'live'")
    heights = "[...document.querySelectorAll('[data-mode=live] > span')].map(b => b.style.transform).join()"
    seen = {page.evaluate(heights) for _ in range(12) if page.wait_for_timeout(100) is None}
    assert len(seen) > 5, f"the bars should move with the song: {seen}"
    step("search, scrub, attach and play a song, bars follow the sound")

    # a post from before parts of the preview could be chosen
    page.evaluate("""() => {
      const state = JSON.parse(localStorage.getItem('topout-state-v1'));
      const { previewStartSec, ...old } = state.posts[0].music;
      state.posts[0].music = { ...old, startTimeSec: 45, durationSec: 30 };
      localStorage.setItem('topout-state-v1', JSON.stringify(state));
    }""")
    app.unreadable_previews = True
    page.reload()
    app.see("With a song")
    app.playing()
    assert app.song_time() < 5, "it keeps playing from the beginning"
    app.tab("Me tab")
    app.button(re.compile("^Open V")).first.click()
    app.tap("Options for your post", "Edit")
    app.button("Summit Song The Crimps").click()
    app.song_part("0:00 to 0:30")
    page.wait_for_timeout(300)
    expect(page.locator("[data-wave=even]")).to_be_visible()  # the sound couldn't be read, but choosing still works
    app.tap("Length: 30 seconds")
    page.get_by_role("slider", name="Song part").press("PageUp")
    app.song_part("0:10 to 0:20")
    app.tap("Use this song", "Save changes")
    app.see("Your climb")
    assert app.playing() == BOTH and 10 <= app.song_time() < 14, app.song_time()
    app.tap("Close")
    app.tab("Feed tab")
    app.playing()
    step("choose a new part for a song that's already posted")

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
        for _ in range(6 if subscribed else 1):
            phone.page.get_by_role("slider", name="Song part").press("PageUp")
        phone.song_part("1:00 to 1:15" if subscribed else "0:10 to 0:25")
        phone.tap("Use this song", "Post Send")
        phone.see(" – 2 tries")
        assert phone.playing() == (["VIDEO"] if subscribed else BOTH), "previews are only for non-subscribers"
        plays = [c[1] for c in phone.page.evaluate("window.__calls") if c[0] == "play"]
        if subscribed:
            assert plays[-1] == {"songId": "9", "startTimeSec": 60, "durationSec": 15}, plays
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
    app.see("Tap + to film your first climb")
    assert app.saved()["posts"] == [] and app.saved()["gyms"] == [], "no made-up posts or gyms"
    app.add_samples()
    step("pick a username, start with an empty feed")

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
    app.see("Nobody else here yet")
    app.shot("people")
    app.tap("Close")
    page.get_by_role("button", name="Maya, Dev").click()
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
    page.get_by_role("slider", name="Song part").press("PageUp")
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
    app.song_part("0:10 to 0:25")
    app.tap("Use this song", "Close")  # nothing changed, so nothing to ask
    expect(page.get_by_role("dialog")).to_have_count(0)
    step("save a draft, reload, resume")

    app.tab("Me tab")
    draft = page.get_by_role("button", name=re.compile("^Open draft V6"))
    expect(draft).to_contain_text("Draft")
    app.shot("grid-draft")
    draft.click()
    app.buttons_clear_of_clip("Finish and post")
    app.tap("Finish and post", "Close")  # nothing changed, so back to the draft
    app.tap("Delete draft")
    app.tap("Cancel", "Close")
    app.tab("Log")
    app.tap("Drafts (1)", "Resume draft V6", "V7", "Close")
    app.see("Save your changes?")
    app.tap("Save draft", "OK")
    app.tab("Me")
    page.get_by_role("button", name=re.compile("^Open draft V7")).click()
    app.tap("Finish and post", "Post Send")
    app.see("Later")
    state = app.saved()
    assert state["drafts"] == [] and state["posts"][0]["grade"] == 7
    assert state["posts"][0]["music"]["previewStartSec"] == 10
    page.reload()
    app.see("Later")
    app.playing()
    assert app.videos()[0]["width"] > 0, "the clip must outlive its draft"
    app.tab("Me tab")
    expect(page.get_by_role("button", name=re.compile("^Open draft"))).to_have_count(0)
    app.tab("Log")
    expect(page.get_by_label("Flashes: 1")).to_be_visible()
    step("edit and post a draft, from the grid and from the log")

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
    app.button("Open V6, Send").wait_for()  # lands on the profile, where private posts show
    video = app.saved()["posts"][0]["video"]
    assert video["coverSec"] == 12 and abs(video["trim"]["endSec"] - 29) < 0.6, video
    app.tab("Feed tab")
    app.see("Finally stuck the last move")
    expect(page.get_by_text("First version")).to_have_count(0)
    step("swap, trim, cover, tag, post privately")

    def reopen():
        app.tab("Me tab")
        app.tab("Me")
        app.button(re.compile("^Open V6")).click()
        app.see("Only you")
        app.tap("Options for your post", "Edit")
        app.see("Edit climb")

    reopen()
    expect(app.button("Save Draft")).to_have_count(0)
    app.tap("Close")  # nothing changed, so nothing to ask
    app.see("Only you")  # back on the climb it was opened from
    app.tap("Close")
    reopen()
    app.tap("V8", "Close")
    app.see("Save your changes?")
    app.tap("Discard changes", "Close")
    assert app.saved()["posts"][0]["grade"] == 6
    reopen()
    app.tap("V8", "Flash", "Only me", "Friends · 3 people")
    page.get_by_label("Caption").fill("Second version")
    app.tap("Harbor Boulders")
    sheet = page.get_by_role("dialog", name="Where was this?")
    sheet.get_by_label("Search gyms").fill("Granite Hall")
    sheet.get_by_role("button", name="Use “Granite Hall” as my gym").click()
    app.shot("edit-post")
    app.tap("Save changes")
    app.see("Second version")
    app.see("With Maya R.")
    app.tap("Close")
    app.button("Open V8, Flash").wait_for()
    expect(page.get_by_label("Highest V-Level: V8")).to_be_visible()  # the log follows
    app.tab("Log")
    app.see("Granite Hall")
    expect(page.get_by_role("tabpanel").get_by_text("Harbor Boulders")).to_have_count(0)
    expect(page.get_by_label("Flashes: 1")).to_be_visible()
    app.tab("Feed tab")
    app.see("Second version")
    page.reload()
    app.see("Second version")
    app.playing()
    assert app.videos()[0]["width"] > 0, "the clip must survive editing"
    step("edit a post, discard, save, log follows")


@flow
def profile(app, **_):
    page = app.page
    app.onboard()
    for grade in ("V4", "V5", "V6"):
        app.tab("New climb")
        app.tap("Use demo clip", "Next", grade, "Flash", "Post Send")
        app.see("Finally stuck the last move")
    app.tab("Me tab")

    def grid():
        return [b.get_attribute("aria-label") for b in page.get_by_role("list", name="Your climbs").get_by_role("button").all()]

    def swipe(by):
        page.mouse.move(195, 400)
        page.mouse.wheel(0, by)

    def showing(name):
        page.get_by_role("dialog", name=name).wait_for()
        assert app.playing() == ["VIDEO"], "only the clip on screen plays"

    assert grid() == ["Open V6, Flash", "Open V5, Flash", "Open V4, Flash"]
    app.tap("Open V6, Flash")
    showing("V6, Flash")
    swipe(500)
    showing("V5, Flash")
    app.shot("climb-swiped")
    app.clip_fills_card()
    app.buttons_clear_of_clip()
    page.set_viewport_size({"width": 320, "height": 568})
    app.buttons_clear_of_clip()
    app.shot("climb-small")
    page.set_viewport_size({"width": 390, "height": 844})
    showing("V5, Flash")
    app.tap("Comments, 0")
    app.see("No comments yet")
    page.get_by_label("Comment", exact=True).fill("Which one?")
    app.keyboard(300)
    app.tap("Send")
    app.keyboard(0)
    page.keyboard.press("Escape")
    showing("V5, Flash")
    app.button("Comments, 1").wait_for()
    swipe(500)
    showing("V4, Flash")
    swipe(500)
    showing("V4, Flash")  # the last one
    swipe(-500)
    showing("V5, Flash")
    app.tap("Close")
    assert app.playing() == []
    step("swipe between climbs, comments come back to the right one")

    app.tap("Open V4, Flash")  # opens on the one you tapped, not the first
    showing("V4, Flash")
    more = app.button("Options for your post")
    more.click()
    expect(page.get_by_role("menuitem")).to_have_text(["Edit", "Pin to profile", "Delete"])
    app.shot("post-menu")
    page.keyboard.press("Escape")
    expect(page.get_by_role("menu")).to_have_count(0)
    expect(more).to_be_focused()
    showing("V4, Flash")  # only the menu closed
    more.click()
    page.mouse.click(60, 500)
    expect(page.get_by_role("menu")).to_have_count(0)
    app.tap("Options for your post", "Pin to profile")
    app.see("Pinned to the top of your profile")
    showing("V4, Flash")  # stays put
    app.tap("Close")
    assert grid() == ["Open V4, Flash, pinned", "Open V6, Flash", "Open V5, Flash"], grid()
    app.shot("grid-pinned")
    app.tap("Open V5, Flash", "Options for your post", "Pin to profile", "Close")
    page.reload()
    app.tab("Me tab")
    app.button("Open V5, Flash, pinned").wait_for()
    assert grid() == ["Open V5, Flash, pinned", "Open V4, Flash, pinned", "Open V6, Flash"], grid()
    app.tap("Open V5, Flash, pinned", "Options for your post", "Unpin from profile", "Close")
    assert grid() == ["Open V4, Flash, pinned", "Open V6, Flash", "Open V5, Flash"], grid()
    step("pin, reload, unpin")


@flow
def gyms(app, launch, **_):
    page = app.page
    # Playwright's default is to refuse location
    app.tap("Find gyms near me")
    app.see("Location is off for Topout")
    assert app.gym_requests == []
    page.get_by_label("Search gyms").fill("  My  Garage Wall ")
    app.tap("Use “My Garage Wall” as my gym")
    expect(app.button("My Garage Wall")).to_have_attribute("aria-pressed", "true")
    app.shot("gym-typed")
    app.onboard()
    page.reload()
    app.tab("Me tab")
    app.see("My Garage Wall")
    app.tab("Gym")
    app.see("Just you for now")
    app.tap("Change home gym")
    page.get_by_label("Search gyms").fill("shit gym")
    app.tap("Use “shit gym” as my gym")
    app.see("Check your wording")
    app.tap("Edit")
    step("location refused, gym typed by hand")

    here = launch(["--autoplay-policy=no-user-gesture-required"], geolocation={"latitude": 40.712345, "longitude": -74.006789},
                  permissions=["geolocation", "camera", "microphone"])
    here.onboard()
    here.tab("Gyms")
    here.tap("Change home gym")
    here.busy_gym_servers = 2
    here.tap("Find gyms near me")
    here.see("isn’t answering right now")
    here.busy_gym_servers = 1
    here.tap("Find gyms near me")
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
        app.tap("Open V3, Send", "Options for your post", "Delete")
        app.see("No climbs yet")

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


def until(app, check, what):
    """Wait for the fake server to have something."""
    for _ in range(60):
        if check():
            return
        app.page.wait_for_timeout(100)
    raise AssertionError(f"never happened: {what}")


def post_clip(app, caption):
    app.tab("New climb")
    app.upload(str(ROOT / "public" / "demo" / "slab.mp4"))
    app.tap("Next")
    app.page.get_by_label("Caption").fill(caption)


@flow
def cloud(launch, server, **_):
    """Two climbers with accounts, sharing with each other."""
    play = ["--autoplay-policy=no-user-gesture-required"]
    db = server.tables
    server.set_up = False
    ana = launch(play, server=server)
    page = ana.page
    expect(ana.button("Log in")).to_be_disabled()
    ana.shot("auth-login")
    page.get_by_role("tab", name="Sign Up").click()
    ana.shot("auth-signup")
    ana.sign_up("ana@example.com", "Ana Lima")
    ana.see("The server isn’t ready yet")
    assert server.users == {}, "no account without a profile"
    page.get_by_role("dialog").get_by_role("button", name="Try the demo").click()
    ana.tap("Use an account instead")
    server.set_up = True
    step("says when the database isn't set up, demo and back")

    server.add_user("maya@example.com", "climbing123", "maya", "Maya Real")
    ana.sign_up("ana@example.com", "Ana Lima", "maya")
    ana.see("That username is taken")
    ana.tap("OK")
    page.get_by_label("Username").fill("ana.l")
    page.get_by_label("Search gyms").fill("Granite Hall")
    ana.tap("Use “Granite Hall” as my gym", "Create account")
    ana.see("Nothing here yet")
    expect(page.get_by_text("Finally stuck the last move")).to_have_count(0)  # no sample people
    server.hold()
    page.reload()
    page.locator("[data-skeleton]").first.wait_for()
    expect(page.get_by_text("Nothing here yet")).to_have_count(0)
    ana.shot("skeleton-feed")
    ana.tab("Me tab")
    page.locator("[data-skeleton]").first.wait_for()
    expect(page.get_by_text("No climbs yet")).to_have_count(0)
    ana.shot("skeleton-grid")
    server.release()
    ana.see("No climbs yet")
    expect(page.locator("[data-skeleton]")).to_have_count(0)
    ana.tab("Feed tab")
    ana.see("Nothing here yet")
    me = next(p for p in db["profiles"] if p["username"] == "ana.l")
    assert me["full_name"] == "Ana Lima" and me["home_gym"] == "Granite Hall", me
    step("sign up, taken username, home gym, shimmers while loading")

    post_clip(ana, "First real send")
    ana.see("Everyone")
    ana.tap("Add music")
    page.get_by_label("Search music").fill("summit")
    ana.tap("Save Summit Song")
    ana.button("Summit Song The Crimps").click()
    page.get_by_role("slider", name="Song part").press("PageUp")
    ana.tap("Use this song", "Post Send")
    ana.see("First real send")
    until(ana, lambda: db["climbs"] and db["climbs"][0]["video_url"], "clip uploaded")
    row = db["climbs"][0]
    assert row["video_url"].startswith(me["id"] + "/") and row["thumbnail_url"].endswith(".jpg"), row
    assert row["song_title"] == "Summit Song" and row["song_duration_sec"] == 15 and row["song_preview_start_sec"] == 10 and row["gym_name"] == "Granite Hall", row
    assert row["outcome"] == "send" and row["audience"] == "everyone" and not row["is_draft"], row
    assert [s["song_id"] for s in db["saved_songs"]] == ["101"] and len(db["sessions"]) == 1
    assert ana.playing() == BOTH and ana.videos()[0]["width"] > 0
    page.reload()
    ana.see("First real send")
    ana.playing()
    assert ana.videos()[0]["width"] > 0, "after a reload the clip comes from the server"
    ana.shot("cloud-feed")
    assert 10 <= ana.song_time() < 25, "so does the part of the song"
    ana.tab("Me tab")
    ana.tap("Open V3, Send", "Options for your post", "Pin to profile", "Close")
    until(ana, lambda: db["climbs"][0]["pinned_at"], "pin saved")
    second = launch(play, server=server)
    second.log_in("ana@example.com")
    second.see("First real send")
    second.tab("Me tab")
    second.button("Open V3, Send, pinned").wait_for()
    second.context.close()
    ana.tab("Feed tab")
    ana.see("First real send")
    step("post a clip with a song: file, row, log, saved song and pin all reach the server")

    bo = launch(play, server=server)
    bo.log_in("bo@example.com")
    bo.see("That didn’t match")
    bo.tap("OK")
    bo.sign_up("bo@example.com", "Bo Berg", "bo_b")
    bo.see("First real send")
    bo.see("@ana.l")
    bo.playing()
    assert bo.videos()[0]["width"] > 0, "someone else can watch it"
    bo.button("Pause").first.dblclick()
    bo.see("Liked by you")
    until(bo, lambda: len(db["likes"]) == 1, "double-tap like saved")
    bo.page.get_by_role("button", name=re.compile("^Comments")).first.click()
    bo.page.get_by_label("Comment", exact=True).fill("Strong!")
    bo.tap("Send")
    bo.see("Strong!")
    expect(bo.button("Like comment by Bo Berg")).to_have_count(0)
    bo.page.keyboard.press("Escape")
    until(bo, lambda: db["likes"] and db["comments"], "like and comment saved")
    server.announce("likes")
    ana.see("Liked by Bo Berg")
    expect(ana.button("Comments, 1")).to_be_visible()
    step("another climber sees, likes and comments; it shows up live")

    bo.tab("Groups")
    bo.page.get_by_role("button", name="Ana is on Topout").click()
    bo.page.get_by_label("Search climbers").fill("maya")
    bo.tap("Add Maya Real")
    bo.page.get_by_label("Search climbers").fill("nobody here")
    bo.see("No climbers match")
    bo.tap("Close")
    until(bo, lambda: len(db["follows"]) == 1, "follow saved")
    bo.tap("Create a Group")
    bo.page.get_by_label("Group name").fill("Night Shift")
    bo.shot("cloud-create-group")
    bo.tap("Maya Real", "Create group")
    bo.see("Invite code")
    until(bo, lambda: len(db["group_members"]) == 2, "group saved")
    ana.tab("Groups")
    ana.tap("Join with a code")
    ana.page.get_by_label("Invite code").fill("ZZZZZ9")
    ana.tap("Join group")
    ana.see("No group has that code")
    ana.page.get_by_label("Invite code").fill(db["groups"][0]["invite_code"])
    ana.tap("Join group")
    ana.page.get_by_role("dialog", name="Night Shift").wait_for()
    ana.see("@bo_b")
    ana.tap("Close")
    ana.shot("cloud-groups")
    step("find people, follow, make a group, join it with its code")

    bo.tap("Close")
    bo.tab("For You")
    bo.tap("Options for Ana Lima's post", "Block Ana Lima")
    bo.see("Nothing here yet")
    until(bo, lambda: len(db["blocks"]) == 1, "block saved")
    bo.tab("Me tab")
    bo.tap("Settings", "Blocked Accounts", "Unblock Ana Lima", "Back", "Back")
    until(bo, lambda: db["blocks"] == [], "unblock saved")
    bo.page.reload()
    bo.tap("Options for Ana Lima's post", "Report", "OK")
    until(bo, lambda: len(db["reports"]) == 1, "report saved")
    bo.page.reload()
    bo.see("Nothing here yet")
    step("block, unblock, report")


@flow
def account(launch, server, **_):
    """Profile, deleted posts, drafts, signing out, and the climbs from before you had an account."""
    app = launch([], server=server)
    page = app.page
    db = server.tables
    server.add_user("maya@example.com", "climbing123", "maya", "Maya Real")
    app.tap("Try the demo")
    app.onboard("Khang")
    app.tab("New climb")
    app.tap("Use demo clip", "Next")
    page.get_by_label("Caption").fill("From the demo")
    app.tap("Post Send")
    app.see("From the demo")
    app.tab("Me tab")
    app.tap("Settings", "Sign Out", "Sign out", "Use an account")
    server.confirm_email = True
    app.sign_up("k@example.com", "Khang N", "khang")
    app.see("Check your email")
    app.shot("auth-check-email")
    app.tap("Go to Log In")
    app.log_in("k@example.com")
    app.see("Confirm your email first")
    app.tap("OK")
    server.users["k@example.com"]["confirmed"] = True
    server.hold()
    app.log_in("k@example.com")
    page.locator("[data-skeleton]").first.wait_for()
    app.shot("skeleton-opening")
    server.release()
    app.see("Bring your climbs with you?")
    app.shot("cloud-bring-over")
    app.tap("Move them")
    app.tab("Me tab")
    app.tab("Log")
    expect(page.get_by_label("Sends: 1")).to_be_visible()
    app.tab("Me")
    app.tap("Open V3, Send")
    app.see("From the demo")
    app.see("Only you")
    app.tap("Close")
    until(app, lambda: len(db["climbs"]) == 1 and len(db["sessions"]) == 1, "climbs moved")
    assert db["climbs"][0]["audience"] == "me" and db["climbs"][0]["gym_name"] == "Harbor Boulders"
    left = app.saved()
    assert left["sessions"] == [] and all(p["authorId"] != "me" for p in left["posts"])
    page.reload()
    app.see("Nothing here yet")
    expect(page.get_by_role("dialog")).to_have_count(0)  # asked once
    step("confirm email, log in, move climbs from the demo")

    app.tab("Me tab")
    app.tap("Edit Profile")
    page.get_by_label("Username").fill("maya")
    app.tap("Save")
    app.see("That username is taken")
    app.tap("OK")
    page.get_by_label("Username").fill("khang.sends")
    page.get_by_label("Bio").fill("Slab lover")
    page.get_by_label("Phone Number").fill("+1 555 010 0222")
    with page.expect_file_chooser() as chooser:
        app.tap("Change profile picture")
    chooser.value.set_files(str(ROOT / "public" / "demo" / "cave.jpg"))
    app.see("Change picture")
    app.tap("Save")
    expect(page.get_by_role("heading", name="@khang.sends")).to_be_visible()
    row = next(p for p in db["profiles"] if p["username"] == "khang.sends")
    assert row["bio"] == "Slab lover" and row["phone"] == "+1 555 010 0222" and row["avatar_url"] in server.avatars, row
    page.reload()
    app.tab("Me tab")
    app.see("Slab lover")
    app.shot("cloud-profile")
    step("edit profile on the server, taken username, picture")

    app.tab("Me")
    app.tap("Open V3, Send", "Options for your post", "Delete")
    until(app, lambda: db["climbs"][0]["deleted_at"], "post in the trash")
    page.reload()
    app.tab("Me tab")
    app.tap("Settings", "Recently Deleted", "Restore V3")
    until(app, lambda: db["climbs"][0]["deleted_at"] is None, "post restored")
    app.tap("Back", "Back")
    app.tab("Me")
    app.tap("Open V3, Send", "Options for your post", "Delete", "Settings", "Recently Deleted", "Delete V3 forever", "Delete forever")
    until(app, lambda: db["climbs"] == [], "post gone for good")
    app.tap("Back", "Back")
    step("delete, restore and delete for good on the server")

    post_clip(app, "For later")
    app.tap("Save Draft", "OK")
    until(app, lambda: db["climbs"] and db["climbs"][0]["is_draft"] and db["climbs"][0]["video_url"], "draft and clip saved")
    clip = db["climbs"][0]["video_url"]
    app.sign_out()
    app.see("Try the demo")
    left = page.evaluate("Object.keys(localStorage).filter(k => k.includes(':') && !k.startsWith('topout-asked'))")
    assert left == [], f"signing out clears the account from this device: {left}"
    page.reload()
    app.log_in("k@example.com")
    app.tab("Me tab")
    app.tap("Open draft V3, Send", "Finish and post", "Play clip")
    app.playing()
    assert app.videos()[0]["width"] > 0
    app.tap("Post Send")
    app.see("For later")
    until(app, lambda: len(db["climbs"]) == 1 and not db["climbs"][0]["is_draft"], "draft posted")
    assert db["climbs"][0]["video_url"] == clip and clip in server.files, "the post keeps the draft's file"
    step("a draft follows you through signing out and in")

    app.tab("Me tab")
    app.tap("Settings", "Privacy")
    app.shot("cloud-privacy")
    app.tap("Delete my account and data", "Delete everything")
    app.see("Your account is deleted")
    assert "k@example.com" not in server.users and server.files == set() and db["climbs"] == db["sessions"] == []
    app.tap("OK")
    server.add_user("bare@example.com", "climbing123")  # as if made in the dashboard
    server.users["bare@example.com"]["confirmed"] = True
    app.log_in("bare@example.com")
    app.see("Finish your profile")
    page.get_by_label("Full name").fill("Bare")
    app.tap("I agree to these", "Start climbing")
    app.see("Nothing here yet")
    step("delete the account and its files; finish an account without a profile")


@flow
def offline(launch, server, **_):
    """The bucket is missing, the connection drops, the server says no."""
    app = launch([], server=server)
    page = app.page
    db = server.tables
    server.bucket_ready = False
    app.sign_up("ana@example.com", "Ana Lima", "ana")
    post_clip(app, "Local clip")
    app.tap("Post Send")
    app.see("Clip storage isn’t ready")
    app.see("Local clip")
    until(app, lambda: db["climbs"], "post saved without its clip")
    assert db["climbs"][0]["video_url"] is None
    page.reload()
    app.see("Local clip")
    app.playing()
    assert app.videos()[0]["width"] > 0, "the clip still plays from this device"
    app.sign_out()
    app.see("Some things haven’t been saved yet")
    app.tap("Stay signed in")
    server.bucket_ready = True
    page.reload()
    until(app, lambda: db["climbs"][0]["video_url"], "clip uploaded once the bucket exists")
    step("no bucket: the post goes up, the clip waits on this device")

    app.see("Local clip")
    page.wait_for_timeout(1500)
    server.down = True
    app.button("Like").first.click()
    app.see("Liked by you")
    page.reload()
    app.see("Liked by you")  # still there from this device's copy
    assert db["likes"] == []
    server.down = False
    page.evaluate("window.dispatchEvent(new Event('online'))")
    until(app, lambda: len(db["likes"]) == 1, "like sent once back online")
    app.see("Liked by you")
    step("changes made offline are kept and sent later")

    server.refuse_table = "comments"
    page.get_by_role("button", name=re.compile("^Comments")).first.click()
    page.get_by_label("Comment", exact=True).fill("Not allowed")
    app.tap("Send")
    app.see("Something couldn’t be saved, so it was put back")
    expect(page.get_by_text("Not allowed")).to_have_count(0)
    step("a change the server refuses is taken back, and says so")


@flow
def messages(launch, server, **_):
    """The gym's posts, and two climbers writing to each other."""
    play = ["--autoplay-policy=no-user-gesture-required"]
    db = server.tables
    people = {name: server.add_user(f"{name}@example.com", "climbing123", name, f"{name.title()} Test", gym)
              for name, gym in (("ana", "Granite Hall"), ("bo", "Far Crag"), ("cy", "granite hall"), ("dee", "Far Crag"))}
    ana = launch(play, server=server)
    ana.log_in("ana@example.com")
    ana.see("Nothing here yet")
    post_clip(ana, "Ana on the slab")
    ana.tap("Post Send")
    ana.see("Ana on the slab")
    until(ana, lambda: db["climbs"] and db["climbs"][0]["video_url"], "clip uploaded")

    def add_climb(who, gym, caption, days=1, **more):
        at = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=days)).isoformat()
        db["climbs"].append({**db["climbs"][0], "id": str(uuid.uuid4()), "user_id": people[who], "gym_name": gym, "caption": caption, "created_at": at, **more})

    add_climb("bo", "Granite Hall", "Bo visiting")
    add_climb("cy", "Somewhere Else", "Cy on a trip")
    add_climb("dee", "Far Crag", "Dee far away")
    add_climb("cy", "Granite Hall", "Cy keeps this", audience="me")
    for n in range(50):
        add_climb("dee", "Far Crag", f"Filler {n}", days=0.5)
    ana.page.reload()
    ana.see("Ana on the slab")
    ana.tab("Gyms")
    ana.see("Bo visiting")  # too old for the 50 newest, so it was fetched for this page
    ana.see("Cy on a trip")
    assert ana.page.get_by_role("article").count() == 3, "nothing private or from elsewhere"
    ana.shot("gym-posts")
    ana.tab("For You")
    expect(ana.page.get_by_text("Bo visiting")).to_have_count(0)
    ana.tab("Gyms")
    ana.tap("Change home gym")
    ana.page.get_by_label("Search gyms").fill("Far Crag")
    ana.page.get_by_role("button", name=re.compile("^Far Crag")).click()  # known already
    ana.see("Filler 0")
    expect(ana.page.get_by_text("Cy on a trip")).to_have_count(0)
    ana.tap("Change home gym")
    ana.page.get_by_label("Search gyms").fill("Empty Barn")
    ana.tap("Use “Empty Barn” as my gym")
    ana.see("Ana on the slab")  # yours count as well
    until(ana, lambda: next(p for p in db["profiles"] if p["username"] == "ana")["home_gym"] == "Empty Barn", "gym saved")
    db["climbs"][:] = [c for c in db["climbs"] if not c["caption"].startswith("Filler")]
    step("gym page: visitors and locals, nothing private, follows a change of gym")

    bo = launch(play, server=server)
    bo.log_in("bo@example.com")
    bo.see("Ana on the slab")
    bo.tap("Options for Ana Test's post", "Message Ana Test")
    bo.see("this arrives as a request")
    bo.page.get_by_label("Message", exact=True).fill("How did you do the start?")
    bo.shot("chat-first")
    bo.tap("Send")
    bo.see("You can send more once Ana accepts")
    expect(bo.page.get_by_label("Message", exact=True)).to_have_count(0)
    until(bo, lambda: len(db["messages"]) == 1, "message saved")
    ana.tab("For You")
    ana.button("Messages, 1 unread").click()  # arrived by itself
    ana.shot("messages-request")
    ana.tap("Requests (1)")
    ana.page.get_by_role("button", name=re.compile("^Bo Test")).click()
    ana.see("Bo wants to write to you")
    ana.shot("chat-request")
    ana.tap("Accept")
    until(ana, lambda: len(db["chat_accepts"]) == 1, "accepted")
    bo.page.get_by_label("Message", exact=True).fill("Left foot high?")  # opens up by itself
    bo.tap("Send")
    ana.see("Left foot high?")
    step("a stranger's message waits as a request; accepting opens the conversation, live")

    ana.tap("Send a climb")
    ana.page.get_by_role("button", name=re.compile("^Send V3")).click()
    ana.see("Climb: V3")
    ana.page.get_by_label("Message", exact=True).fill("Yes, watch this")
    ana.shot("chat-attach")
    ana.tap("Send")
    bo.see("Yes, watch this")
    bo.shot("chat")
    bo.page.get_by_role("button", name=re.compile("^Open V3")).click()
    bo.page.get_by_role("dialog", name=re.compile("^V3")).wait_for()
    assert bo.playing() == ["VIDEO"]
    bo.shot("chat-climb")
    bo.tap("Comments, 0")
    bo.see("No comments yet")
    bo.page.keyboard.press("Escape")
    bo.tap("Close")
    bo.see("Yes, watch this")
    assert bo.playing() == [], "back in the conversation, the clip stops"
    bo.tap("Back")
    assert bo.playing() == ["VIDEO"], "and back on the feed it carries on"
    expect(bo.button("Messages")).to_be_visible()  # nothing unread
    bo.button("Share").first.click()
    bo.page.get_by_label("Add a message").fill("Seen this?")
    bo.tap("Send to Ana Test", "Close")
    ana.see("Seen this?")
    expect(ana.page.get_by_role("button", name=re.compile("^Open V3"))).to_have_count(2)
    climb = db["climbs"][0]
    climb["audience"] = "me"  # Ana makes it private, on another device
    bo.page.reload()
    bo.tap("Messages")
    bo.page.get_by_role("button", name=re.compile("^Ana Test")).click()
    bo.see("This climb isn’t available")
    climb["audience"] = "everyone"
    step("send a climb from a conversation and from a post, open it, come back; private ones close")

    ana.keyboard(300)
    ana.shot("chat-keyboard")
    ana.keyboard(0)
    ana.page.wait_for_timeout(1500)
    server.down = True
    ana.page.get_by_label("Message", exact=True).fill("Sent from the cave")
    ana.tap("Send")
    ana.see("Sent from the cave")
    count = len(db["messages"])
    ana.page.wait_for_timeout(500)
    assert len(db["messages"]) == count
    server.down = False
    ana.page.evaluate("window.dispatchEvent(new Event('online'))")
    until(ana, lambda: len(db["messages"]) == count + 1, "message sent once back online")
    bo.see("Sent from the cave")
    step("messages written offline go out later")

    ana.tap("Options for Bo Test", "Delete conversation")
    ana.see("Swap beta with other climbers")
    until(ana, lambda: any(c["cleared_at"] for c in db["chat_reads"]), "deleted for Ana")
    ana.page.reload()
    ana.tap("Messages")
    ana.see("Swap beta with other climbers")
    bo.page.get_by_label("Message", exact=True).fill("Still there?")
    bo.tap("Send")
    ana.page.get_by_role("button", name=re.compile("^Bo Test")).click()
    ana.see("Still there?")
    expect(ana.page.get_by_text("Left foot high?")).to_have_count(0)
    ana.tap("Options for Bo Test", "Report and block")
    ana.see("Reported and blocked")
    ana.tap("OK")
    ana.see("Swap beta with other climbers")
    until(ana, lambda: db["reports"] and db["blocks"], "report and block saved")
    assert db["reports"][0]["message_id"] == db["messages"][0]["id"], db["reports"]
    bo.page.reload()
    bo.tap("Messages")
    bo.see("Swap beta with other climbers")
    ana.tap("Back")
    ana.tab("Me tab")
    ana.tap("Settings", "Blocked Accounts", "Unblock Bo Test", "Back", "Back")
    ana.tab("Feed tab")
    ana.tap("Messages")
    ana.page.get_by_role("button", name=re.compile("^Bo Test")).wait_for()
    step("delete for one side, report, block, unblock")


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
    opened = []
    with sync_playwright() as p:
        def launch(args, init=None, storage=None, server=None, **context):
            browser = p.chromium.launch(channel="chrome", args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", *args])
            opened.append(browser)
            return App(browser, url, errors, init, storage, server, **context)

        # flows with accounts open their own windows
        app = None if name in ("cloud", "account", "offline", "messages") else launch(["--autoplay-policy=no-user-gesture-required"])
        try:
            FLOWS[name](app=app, launch=launch, server=FakeSupabase())
        except Exception:
            for n, context in enumerate(c for b in opened for c in b.contexts):
                context.pages[0].screenshot(path=str(SHOTS / f"failed-{name}-{n}.png"))
            print("\n".join(dict.fromkeys(errors)))
            raise
        for context in (c for b in opened for c in b.contexts):
            context.unroute_all(behavior="ignoreErrors")  # requests still under way don't matter anymore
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
        # a few at a time: with all of them at once, pages load too slowly and flows time out
        pool = ThreadPoolExecutor(max(2, (os.cpu_count() or 4) // 2))
        start = lambda name: subprocess.run([sys.executable, __file__, name], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        jobs = {name: pool.submit(start, name) for name in FLOWS}
        failed = []
        for name, job in jobs.items():
            done = job.result()
            print(f"\n{name}\n{done.stdout.rstrip()}", flush=True)
            if done.returncode:
                failed.append(name)
        if failed:
            sys.exit(f"\nFailed: {', '.join(failed)}")
        print("\nAll flows passed with no browser errors.")
