#!/usr/bin/env python3
"""
Sand Swarm Arena — Broadcast Game Show Video Renderer
Renders a JSON episode script into a 1280x720 30fps H.264 (yuv420p) + AAC MP4
with procedural synth soundtrack, espeak-ng host narration, burned-in chyron
subtitles, real gameplay video/screenshot playback, and animated scoreboards.
"""

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile
import textwrap

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio_synth import mix_episode_audio, synthesize_tts

W, H = 1280, 720
FPS = 30

# Font discovery with clean fallbacks
def _find_font(candidates):
    for p in candidates:
        if os.path.exists(p):
            return p
    return None

FONT_BLACK_PATH = _find_font([
    "/usr/share/fonts/noto/NotoSans-Black.ttf",
    "/usr/share/fonts/TTF/OpenSans-ExtraBold.ttf",
    "/usr/share/fonts/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
])
FONT_BOLD_PATH = _find_font([
    "/usr/share/fonts/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/TTF/OpenSans-SemiBold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
])
FONT_REG_PATH = _find_font([
    "/usr/share/fonts/TTF/OpenSans-SemiBold.ttf",
    "/usr/share/fonts/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/TTF/DejaVuSans.ttf",
])
FONT_MONO_PATH = _find_font([
    "/usr/share/fonts/noto/NotoSansMono-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSansMono-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSansMono.ttf",
])

_FONT_CACHE = {}

def get_font(kind, size):
    key = (kind, size)
    if key in _FONT_CACHE:
        return _FONT_CACHE[key]
    path = {
        "black": FONT_BLACK_PATH,
        "bold": FONT_BOLD_PATH,
        "reg": FONT_REG_PATH,
        "mono": FONT_MONO_PATH,
    }.get(kind, FONT_BOLD_PATH)
    font = ImageFont.truetype(path, size) if path else ImageFont.load_default()
    _FONT_CACHE[key] = font
    return font


# Contestant palette
ENTRY_COLORS = {
    "v1": (245, 176, 42),   # Solar Gold
    "v2": (76, 185, 255),   # Electric Cyan
    "v3": (244, 96, 130),   # Neon Coral
    "v4": (196, 86, 255),   # Blood Violet Wildcard
}

BG_DARK = (11, 15, 24)
PANEL_DARK = (20, 27, 40)
PANEL_BORDER = (52, 66, 92)
TEXT_WHITE = (238, 244, 252)
TEXT_MUTED = (146, 162, 188)
ACCENT_GOLD = (246, 184, 46)
ACCENT_CYAN = (84, 188, 255)
ACCENT_GREEN = (68, 206, 114)
ACCENT_RED = (248, 92, 92)


def ease_out_cubic(x):
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3


def ease_in_out(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3.0 - 2.0 * x)


def _make_base_gradient():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cx, cy = W * 0.5, H * 0.18
    dist = np.sqrt(((xx - cx) / (W * 0.72)) ** 2 + ((yy - cy) / (H * 0.85)) ** 2)
    glow = np.clip(1.0 - dist, 0.0, 1.0) ** 1.8
    r = np.clip(10 + glow * 26, 0, 255)
    g = np.clip(14 + glow * 34, 0, 255)
    b = np.clip(23 + glow * 54, 0, 255)
    # Subtle vignette
    vdist = np.sqrt(((xx - W * 0.5) / (W * 0.6)) ** 2 + ((yy - H * 0.5) / (H * 0.6)) ** 2)
    vig = np.clip(1.0 - 0.32 * (vdist ** 2), 0.55, 1.0)
    arr = np.stack([r * vig, g * vig, b * vig], axis=2).astype(np.uint8)
    return arr

BASE_BG = _make_base_gradient()

# Pre-seeded drifting sand motes
_RNG = np.random.default_rng(2026)
_PARTICLES = [
    (
        float(_RNG.uniform(0, W)),
        float(_RNG.uniform(0, H)),
        float(_RNG.uniform(12.0, 48.0)),
        float(_RNG.uniform(-12.0, 12.0)),
        float(_RNG.uniform(1.5, 4.0)),
        tuple(int(c) for c in (ACCENT_GOLD if i % 3 != 0 else ACCENT_CYAN)),
    )
    for i in range(42)
]


def draw_studio_bg(t_global):
    arr = BASE_BG.copy()
    img = Image.fromarray(arr, mode="RGB")
    draw = ImageDraw.Draw(img, "RGBA")
    # Subtle studio grid lines
    for gx in range(0, W, 80):
        draw.line([(gx, 0), (gx, H)], fill=(255, 255, 255, 7), width=1)
    for gy in range(0, H, 80):
        draw.line([(0, gy), (W, gy)], fill=(255, 255, 255, 7), width=1)
    # Drifting sand particles
    for x0, y0, vx, vy, rad, col in _PARTICLES:
        x = (x0 + vx * t_global) % W
        y = (y0 + vy * t_global + math.sin(t_global * 1.4 + x0 * 0.01) * 14.0) % H
        draw.ellipse([x - rad, y - rad, x + rad, y + rad], fill=(*col, 75))
    return img


class MediaSource:
    """Loads either a real gameplay video clip (.mp4/.webm) or an image (.png/.jpg) with Ken-Burns zoom."""

    def __init__(self, path):
        self.path = path
        self.is_video = False
        self.frames = []
        self.image = None
        if not path or not os.path.exists(path):
            return
        ext = os.path.splitext(path)[1].lower()
        if ext in (".mp4", ".webm", ".mkv", ".mov", ".avi"):
            cap = cv2.VideoCapture(path)
            if cap.isOpened():
                self.is_video = True
                # Cache up to 240 frames scaled down to max 800px wide for fast playback
                while len(self.frames) < 240:
                    ok, frame = cap.read()
                    if not ok:
                        break
                    frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                    fh, fw = frame.shape[:2]
                    if fw > 820:
                        scale = 820.0 / fw
                        frame = cv2.resize(frame, (int(fw * scale), int(fh * scale)), interpolation=cv2.INTER_AREA)
                    self.frames.append(Image.fromarray(frame))
                cap.release()
        else:
            try:
                self.image = Image.open(path).convert("RGB")
            except Exception:
                self.image = None

    def get_frame(self, local_t, target_w, target_h):
        if self.is_video and self.frames:
            idx = int(local_t * 24) % len(self.frames)
            src = self.frames[idx]
            return _fit_cover(src, target_w, target_h, zoom=1.0)
        if self.image is not None:
            # Gentle Ken-Burns zoom from 1.0 to 1.08
            zoom = 1.0 + 0.08 * min(1.0, local_t / 8.0)
            pan_x = math.sin(local_t * 0.45) * 0.02
            return _fit_cover(self.image, target_w, target_h, zoom=zoom, pan_x=pan_x)
        # Fallback placeholder card
        ph = Image.new("RGB", (target_w, target_h), (24, 32, 48))
        d = ImageDraw.Draw(ph)
        d.text((target_w // 2, target_h // 2), "LIVE CAPTURE FEED", fill=TEXT_MUTED, font=get_font("bold", 24), anchor="mm")
        return ph


def _fit_cover(img, tw, th, zoom=1.0, pan_x=0.0):
    sw, sh = img.size
    scale = max(tw / sw, th / sh) * zoom
    nw, nh = max(tw, int(sw * scale)), max(th, int(sh * scale))
    resized = img.resize((nw, nh), Image.Resampling.BILINEAR)
    cx = int((nw - tw) * (0.5 + pan_x))
    cx = max(0, min(nw - tw, cx))
    cy = max(0, (nh - th) // 2)
    return resized.crop((cx, cy, cx + tw, cy + th))


def draw_rounded_box(draw, box, radius=14, fill=(20, 27, 40, 225), outline=(60, 76, 104, 255), width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def draw_broadcast_chrome(img, episode_badge, round_badge, speaker_text=None, speaker_label="HOST"):
    draw = ImageDraw.Draw(img, "RGBA")

    # Top-left LIVE / Episode bug (auto-sized width)
    ep_tw = int(draw.textlength(episode_badge.upper(), font=get_font("black", 18))) + 58
    draw_rounded_box(draw, [28, 22, 28 + ep_tw, 62], radius=10, fill=(14, 20, 32, 220), outline=(*ACCENT_GOLD, 210), width=2)
    draw.ellipse([42, 35, 56, 49], fill=(244, 68, 68, 255))
    draw.text((66, 42), episode_badge.upper(), fill=TEXT_WHITE, font=get_font("black", 18), anchor="lm")

    # Top-right round badge
    if round_badge:
        tw = int(draw.textlength(round_badge.upper(), font=get_font("bold", 16))) + 34
        draw_rounded_box(draw, [W - 28 - tw, 22, W - 28, 62], radius=10, fill=(14, 20, 32, 220), outline=(*ACCENT_CYAN, 180), width=2)
        draw.text((W - 28 - tw // 2, 42), round_badge.upper(), fill=ACCENT_CYAN, font=get_font("bold", 16), anchor="mm")

    # Bottom Chyron / Stylized Subtitle Bar
    if speaker_text:
        bar_top = H - 102
        draw_rounded_box(draw, [28, bar_top, W - 28, H - 20], radius=12, fill=(10, 14, 22, 235), outline=(*ACCENT_GOLD, 180), width=2)
        # Gold left accent bar
        draw.rounded_rectangle([28, bar_top, 40, H - 20], radius=4, fill=(*ACCENT_GOLD, 255))
        # Speaker tag pill
        draw.rounded_rectangle([54, bar_top + 12, 134, bar_top + 38], radius=6, fill=(*ACCENT_GOLD, 255))
        draw.text((94, bar_top + 25), speaker_label, fill=(12, 16, 24, 255), font=get_font("black", 14), anchor="mm")

        # Wrap subtitle text cleanly up to 2 lines
        lines = textwrap.wrap(speaker_text.strip(), width=76)[:2]
        y_text = bar_top + 24 if len(lines) == 1 else bar_top + 14
        for i, line in enumerate(lines):
            draw.text((152, y_text + i * 28), line, fill=TEXT_WHITE, font=get_font("bold", 21))


def get_active_caption(narration, local_t, speech_start, speech_dur):
    if not narration:
        return None
    # Split narration into short punchy caption chunks proportional to character length
    raw_sentences = []
    for part in narration.replace("!", "!|").replace("?", "?|").replace(".", ".|").split("|"):
        p = part.strip()
        if p:
            raw_sentences.append(p)
    if not raw_sentences:
        return narration
    if speech_dur <= 0.1:
        return raw_sentences[0]
    elapsed = max(0.0, local_t - speech_start)
    frac = min(0.999, elapsed / max(0.2, speech_dur))
    total_chars = sum(len(s) for s in raw_sentences)
    target = frac * total_chars
    acc = 0
    for s in raw_sentences:
        acc += len(s)
        if acc >= target:
            return s
    return raw_sentences[-1]


# ---------------- SCENE RENDERERS ----------------

def render_title_card(scene, local_t, dur, t_global, media_cache):
    img = draw_studio_bg(t_global)
    draw = ImageDraw.Draw(img, "RGBA")
    p = ease_out_cubic(min(1.0, local_t / 0.7))

    # Central glowing studio badge
    cy = int(285 + (1.0 - p) * 35)
    kicker = scene.get("kicker", "SAND SWARM WASM GAME SHOW")
    draw.rounded_rectangle([W // 2 - 230, cy - 115, W // 2 + 230, cy - 75], radius=20, fill=(*ACCENT_GOLD, 35), outline=(*ACCENT_GOLD, 220), width=2)
    draw.text((W // 2, cy - 95), kicker.upper(), fill=ACCENT_GOLD, font=get_font("black", 18), anchor="mm")

    title = scene.get("title", "EPISODE 01")
    draw.text((W // 2 + 3, cy + 3), title, fill=(0, 0, 0, 180), font=get_font("black", 68), anchor="mm")
    draw.text((W // 2, cy), title, fill=TEXT_WHITE, font=get_font("black", 68), anchor="mm")

    subtitle = scene.get("subtitle", "")
    if subtitle:
        draw.text((W // 2, cy + 72), subtitle, fill=ACCENT_CYAN, font=get_font("bold", 28), anchor="mm")

    # Contestant pills row (supports 3 or 4 contenders cleanly)
    pills = scene.get("contestants", [])
    if pills:
        n = len(pills)
        pw = 278 if n >= 4 else 300
        gap = 18 if n >= 4 else 28
        start_x = (W - (n * pw + (n - 1) * gap)) // 2
        py = 445
        for i, item in enumerate(pills):
            cid = item.get("id", f"v{i+1}")
            col = ENTRY_COLORS.get(cid, ACCENT_GOLD)
            x0 = start_x + i * (pw + gap)
            draw_rounded_box(draw, [x0, py, x0 + pw, py + 96], radius=14, fill=(18, 25, 38, 230), outline=(*col, 220), width=2)
            draw.rounded_rectangle([x0 + 12, py + 14, x0 + 60, py + 44], radius=8, fill=(*col, 255))
            draw.text((x0 + 36, py + 29), cid.upper(), fill=(12, 16, 24, 255), font=get_font("black", 16), anchor="mm")
            draw.text((x0 + 72, py + 29), item.get("name", cid)[:16], fill=TEXT_WHITE, font=get_font("black", 19 if n >= 4 else 20), anchor="lm")
            draw.text((x0 + 14, py + 68), item.get("stack", "WASM")[:28 if n >= 4 else 32], fill=TEXT_MUTED, font=get_font("reg", 15 if n >= 4 else 16), anchor="lm")

    return img


def render_contestant_spotlight(scene, local_t, dur, t_global, media_cache):
    img = draw_studio_bg(t_global)
    draw = ImageDraw.Draw(img, "RGBA")

    cid = scene.get("entry_id", "v1")
    col = ENTRY_COLORS.get(cid, ACCENT_GOLD)
    name = scene.get("name", cid.upper())
    stack = scene.get("stack", "WASM")
    rank_label = scene.get("badge", "")

    # Left media viewport (16:10 gameplay frame)
    vx0, vy0, vw, vh = 38, 86, 720, 495
    media_path = scene.get("media")
    ms = media_cache.get(media_path)
    if ms:
        clip_img = ms.get_frame(local_t, vw, vh)
        img.paste(clip_img, (vx0, vy0))
    draw = ImageDraw.Draw(img, "RGBA")
    draw.rounded_rectangle([vx0 - 2, vy0 - 2, vx0 + vw + 2, vy0 + vh + 2], radius=12, outline=(*col, 240), width=4)

    # Media caption pill in top-left of viewport
    cap_label = scene.get("media_label", "LIVE GAMEPLAY CAPTURE")
    tw = int(draw.textlength(cap_label, font=get_font("bold", 14))) + 24
    draw.rounded_rectangle([vx0 + 14, vy0 + 14, vx0 + 14 + tw, vy0 + 42], radius=7, fill=(10, 14, 22, 215), outline=(*col, 200), width=1)
    draw.text((vx0 + 26, vy0 + 28), cap_label, fill=TEXT_WHITE, font=get_font("bold", 14), anchor="lm")

    # Right info panel
    px0, py0, px1, py1 = 782, 86, W - 36, 581
    draw_rounded_box(draw, [px0, py0, px1, py1], radius=16, fill=(17, 23, 35, 235), outline=(*col, 200), width=2)

    # Contestant header
    draw.rounded_rectangle([px0 + 20, py0 + 20, px0 + 84, py0 + 56], radius=8, fill=(*col, 255))
    draw.text((px0 + 52, py0 + 38), cid.upper(), fill=(10, 14, 22, 255), font=get_font("black", 20), anchor="mm")
    if rank_label:
        draw.text((px1 - 20, py0 + 38), rank_label, fill=col, font=get_font("black", 20), anchor="rm")

    draw.text((px0 + 20, py0 + 74), name[:22], fill=TEXT_WHITE, font=get_font("black", 30))
    draw.text((px0 + 20, py0 + 114), stack[:36], fill=ACCENT_CYAN, font=get_font("bold", 16))
    draw.line([(px0 + 20, py0 + 146), (px1 - 20, py0 + 146)], fill=(60, 74, 98, 220), width=2)

    # Highlights bullets
    y = py0 + 164
    for idx, bullet in enumerate(scene.get("highlights", [])[:4]):
        appear = ease_out_cubic(min(1.0, max(0.0, (local_t - idx * 0.35) / 0.45)))
        if appear <= 0.02:
            continue
        alpha = int(255 * appear)
        draw.ellipse([px0 + 22, y + 7, px0 + 32, y + 17], fill=(*col, alpha))
        wrapped = textwrap.wrap(bullet, width=34)[:2]
        for wl in wrapped:
            draw.text((px0 + 44, y), wl, fill=(*TEXT_WHITE, alpha), font=get_font("bold", 18))
            y += 25
        y += 12

    # Score pill at bottom of right panel if present
    score_val = scene.get("score")
    if score_val is not None:
        draw_rounded_box(draw, [px0 + 20, py1 - 84, px1 - 20, py1 - 18], radius=12, fill=(12, 16, 26, 240), outline=(*col, 210), width=2)
        draw.text((px0 + 38, py1 - 51), "ROUND SCORE", fill=TEXT_MUTED, font=get_font("bold", 15), anchor="lm")
        delta = scene.get("delta")
        score_str = f"{score_val}/70"
        if delta:
            score_str += f"  ({delta})"
        draw.text((px1 - 36, py1 - 51), score_str, fill=col, font=get_font("mono", 26), anchor="rm")

    return img


def render_gallery_montage(scene, local_t, dur, t_global, media_cache):
    img = draw_studio_bg(t_global)
    draw = ImageDraw.Draw(img, "RGBA")

    title = scene.get("title", "HEAD-TO-HEAD ARENA SHOWCASE")
    draw.text((W // 2, 96), title.upper(), fill=TEXT_WHITE, font=get_font("black", 32), anchor="mm")

    items = scene.get("items", [])[:4]
    n = max(1, len(items))

    if n == 4:
        # 2x2 Quad Split-Screen Showcase!
        gap_x, gap_y = 20, 14
        margin_x = 38
        card_w = (W - margin_x * 2 - gap_x) // 2
        card_h = 224
        start_y = 126
        for i, item in enumerate(items):
            r, c = divmod(i, 2)
            x0 = margin_x + c * (card_w + gap_x)
            y0 = start_y + r * (card_h + gap_y)
            cid = item.get("entry_id", f"v{i+1}")
            col = ENTRY_COLORS.get(cid, ACCENT_GOLD)
            draw_rounded_box(draw, [x0, y0, x0 + card_w, y0 + card_h], radius=12, fill=(16, 22, 34, 235), outline=(*col, 225), width=3)
            ms = media_cache.get(item.get("media"))
            mw, mh = card_w - 14, 166
            if ms:
                frame = ms.get_frame(local_t, mw, mh)
                img.paste(frame, (x0 + 7, y0 + 7))
            draw = ImageDraw.Draw(img, "RGBA")
            draw.rounded_rectangle([x0 + 12, y0 + 182, x0 + 62, y0 + 210], radius=6, fill=(*col, 255))
            draw.text((x0 + 37, y0 + 196), cid.upper(), fill=(10, 14, 22, 255), font=get_font("black", 15), anchor="mm")
            draw.text((x0 + 74, y0 + 196), f"{item.get('name', cid)[:16]} — {item.get('note', '')[:34]}", fill=TEXT_WHITE, font=get_font("bold", 16), anchor="lm")
        return img

    gap = 22
    margin = 36
    card_w = (W - margin * 2 - gap * (n - 1)) // n
    card_h = 440
    y0 = 142

    for i, item in enumerate(items):
        x0 = margin + i * (card_w + gap)
        cid = item.get("entry_id", f"v{i+1}")
        col = ENTRY_COLORS.get(cid, ACCENT_GOLD)
        draw_rounded_box(draw, [x0, y0, x0 + card_w, y0 + card_h], radius=14, fill=(16, 22, 34, 235), outline=(*col, 225), width=3)

        # Media inside card
        ms = media_cache.get(item.get("media"))
        mw, mh = card_w - 16, 300
        if ms:
            frame = ms.get_frame(local_t, mw, mh)
            img.paste(frame, (x0 + 8, y0 + 8))
        draw = ImageDraw.Draw(img, "RGBA")

        # Label area
        draw.rounded_rectangle([x0 + 14, y0 + 320, x0 + 68, y0 + 350], radius=7, fill=(*col, 255))
        draw.text((x0 + 41, y0 + 335), cid.upper(), fill=(10, 14, 22, 255), font=get_font("black", 16), anchor="mm")
        draw.text((x0 + 80, y0 + 335), item.get("name", cid)[:18], fill=TEXT_WHITE, font=get_font("black", 20), anchor="lm")
        note = item.get("note", "")
        for li, line in enumerate(textwrap.wrap(note, width=32)[:2]):
            draw.text((x0 + 16, y0 + 366 + li * 24), line, fill=TEXT_MUTED, font=get_font("bold", 16))

    return img


def render_evolution_montage(scene, local_t, dur, t_global, media_cache):
    img = draw_studio_bg(t_global)
    draw = ImageDraw.Draw(img, "RGBA")

    title = scene.get("title", "SEASON EVOLUTION: ROUND 1 TO ROUND 3")
    draw.text((W // 2, 100), title.upper(), fill=ACCENT_GOLD, font=get_font("black", 32), anchor="mm")

    stages = scene.get("stages", [])[:3]
    n = max(1, len(stages))
    gap = 46
    margin = 44
    card_w = (W - margin * 2 - gap * (n - 1)) // n
    y0 = 148
    card_h = 420

    for i, st in enumerate(stages):
        appear = ease_out_cubic(min(1.0, max(0.0, (local_t - i * 0.65) / 0.5)))
        x0 = margin + i * (card_w + gap)
        if appear <= 0.02:
            continue
        col = [ACCENT_CYAN, ACCENT_GOLD, ACCENT_GREEN][i % 3]
        draw_rounded_box(draw, [x0, y0, x0 + card_w, y0 + card_h], radius=14, fill=(16, 22, 34, 235), outline=(*col, 220), width=3)

        ms = media_cache.get(st.get("media"))
        if ms:
            frame = ms.get_frame(local_t, card_w - 16, 250)
            img.paste(frame, (x0 + 8, y0 + 8))
        draw = ImageDraw.Draw(img, "RGBA")

        draw.text((x0 + 16, y0 + 272), st.get("label", f"ROUND {i+1}"), fill=col, font=get_font("black", 22))
        if st.get("score"):
            draw.text((x0 + card_w - 16, y0 + 272), str(st["score"]), fill=TEXT_WHITE, font=get_font("mono", 22), anchor="ra")
        for li, line in enumerate(textwrap.wrap(st.get("summary", ""), width=30)[:3]):
            draw.text((x0 + 16, y0 + 310 + li * 25), line, fill=TEXT_WHITE, font=get_font("bold", 16))

        # Connector arrow to next stage
        if i < n - 1:
            ax = x0 + card_w + 10
            ay = y0 + card_h // 2
            draw.polygon([(ax, ay - 14), (ax + 24, ay), (ax, ay + 14)], fill=(*ACCENT_GOLD, 230))

    return img


def render_scoreboard_reveal(scene, local_t, dur, t_global, media_cache):
    img = draw_studio_bg(t_global)
    draw = ImageDraw.Draw(img, "RGBA")

    title = scene.get("title", "OFFICIAL ROUND STANDINGS")
    subtitle = scene.get("subtitle", "7 CATEGORIES • 70 POINTS POSSIBLE")
    draw.text((W // 2, 96), title.upper(), fill=TEXT_WHITE, font=get_font("black", 38), anchor="mm")
    draw.text((W // 2, 134), subtitle.upper(), fill=ACCENT_GOLD, font=get_font("bold", 17), anchor="mm")

    rows = scene.get("rows", [])[:4]
    is_four = len(rows) >= 4
    start_y = 152 if is_four else 172
    row_h = 104 if is_four else 132
    gap = 10 if is_four else 16
    bar_x0 = 408
    bar_max_w = 588

    for idx, row in enumerate(rows):
        # Staggered reveal from last up to #1 for dramatic game-show energy!
        reveal_order = max(0, len(rows) - 1 - idx)
        step_delay = 0.55 if is_four else 0.75
        t_rel = max(0.0, local_t - (0.30 + reveal_order * step_delay))
        prog = ease_out_cubic(min(1.0, t_rel / 0.95))

        y0 = start_y + idx * (row_h + gap)
        cid = row.get("entry_id", f"v{idx+1}")
        col = ENTRY_COLORS.get(cid, ACCENT_GOLD)
        is_first = (row.get("rank") == 1)

        border_col = ACCENT_GOLD if is_first else col
        fill_col = (26, 33, 48, 242) if is_first else (17, 23, 35, 230)
        draw_rounded_box(draw, [42, y0, W - 42, y0 + row_h], radius=14, fill=fill_col, outline=(*border_col, 235 if is_first else 160), width=3 if is_first else 2)

        # Rank medallion
        rx, ry = 94, y0 + row_h // 2
        rad = 26 if is_four else 30
        med_col = ACCENT_GOLD if is_first else (140, 156, 180)
        draw.ellipse([rx - rad, ry - rad, rx + rad, ry + rad], fill=(*med_col, 255))
        draw.text((rx, ry), f"#{row.get('rank', idx + 1)}", fill=(12, 16, 24, 255), font=get_font("black", 22 if is_four else 26), anchor="mm")

        # Entry name
        draw.text((140, y0 + (18 if is_four else 28)), f"{cid.upper()} • {row.get('name', cid)[:15]}", fill=TEXT_WHITE, font=get_font("black", 19 if is_four else 20))
        draw.text((140, y0 + (48 if is_four else 62)), row.get("stack", "")[:24], fill=TEXT_MUTED, font=get_font("reg", 14 if is_four else 15))

        # Horizontal score bar
        total = float(row.get("total", 0))
        cur_score = total * prog
        bar_y0 = y0 + (16 if is_four else 26)
        bar_y1 = y0 + (48 if is_four else 66)
        draw.rounded_rectangle([bar_x0, bar_y0, bar_x0 + bar_max_w, bar_y1], radius=9, fill=(10, 14, 22, 230))
        fill_w = max(14, int(bar_max_w * (cur_score / 70.0)))
        if prog > 0.01:
            draw.rounded_rectangle([bar_x0, bar_y0, bar_x0 + fill_w, bar_y1], radius=9, fill=(*col, 245))

        # Numeric score + delta
        score_text = f"{int(round(cur_score))}/70"
        score_y = (bar_y0 + bar_y1) // 2
        draw.text((bar_x0 + bar_max_w + 24, score_y), score_text, fill=TEXT_WHITE, font=get_font("mono", 26 if is_four else 30), anchor="lm")
        delta = row.get("delta")
        if delta is not None and prog > 0.8:
            d_str = f"+{delta}" if delta > 0 else (f"{delta}" if delta < 0 else "±0")
            d_col = ACCENT_GREEN if delta > 0 else (ACCENT_RED if delta < 0 else TEXT_MUTED)
            draw.text((W - 64, score_y), d_str, fill=d_col, font=get_font("mono", 20 if is_four else 22), anchor="rm")

        # Category mini-pills
        scores = row.get("scores", {})
        if scores:
            short_map = [
                ("FUN", "fun"), ("GPLY", "gameplay"), ("LOOP", "gameLoop"),
                ("RPLY", "replayability"), ("GFX", "graphics"), ("FFCT", "funFactor"), ("EVOL", "changeOverTime"),
            ]
            cx = bar_x0
            py0 = y0 + (60 if is_four else 82)
            py1 = y0 + (88 if is_four else 112)
            for label, key in short_map:
                val = scores.get(key, "-")
                pill_txt = f"{label}:{val}"
                draw.rounded_rectangle([cx, py0, cx + 80, py1], radius=6, fill=(12, 17, 26, 230), outline=(55, 68, 92, 200), width=1)
                draw.text((cx + 40, (py0 + py1) // 2), pill_txt, fill=TEXT_WHITE, font=get_font("mono", 13), anchor="mm")
                cx += 86

    return img


def render_awards_card(scene, local_t, dur, t_global, media_cache):
    img = draw_studio_bg(t_global)
    draw = ImageDraw.Draw(img, "RGBA")

    title = scene.get("title", "SEASON 1 CATEGORY AWARDS")
    draw.text((W // 2, 104), title.upper(), fill=ACCENT_GOLD, font=get_font("black", 38), anchor="mm")

    awards = scene.get("awards", [])[:6]
    cols = 2
    card_w = 570
    card_h = 128
    gap_x, gap_y = 32, 22
    start_x = (W - (cols * card_w + gap_x)) // 2
    start_y = 152

    for idx, aw in enumerate(awards):
        appear = ease_out_cubic(min(1.0, max(0.0, (local_t - idx * 0.35) / 0.45)))
        if appear <= 0.02:
            continue
        r, c = divmod(idx, cols)
        x0 = start_x + c * (card_w + gap_x)
        y0 = start_y + r * (card_h + gap_y)
        cid = aw.get("entry_id", "v1")
        col = ENTRY_COLORS.get(cid, ACCENT_GOLD)
        draw_rounded_box(draw, [x0, y0, x0 + card_w, y0 + card_h], radius=14, fill=(18, 24, 38, int(235 * appear)), outline=(*col, int(225 * appear)), width=2)
        draw.text((x0 + 22, y0 + 22), aw.get("award", "AWARD").upper(), fill=ACCENT_GOLD, font=get_font("black", 18))
        draw.text((x0 + 22, y0 + 54), f"{cid.upper()} — {aw.get('winner', '')}", fill=TEXT_WHITE, font=get_font("black", 24))
        draw.text((x0 + 22, y0 + 92), aw.get("reason", "")[:56], fill=TEXT_MUTED, font=get_font("bold", 16))

    return img


def render_champion_spotlight(scene, local_t, dur, t_global, media_cache):
    img = draw_studio_bg(t_global)
    draw = ImageDraw.Draw(img, "RGBA")

    cid = scene.get("entry_id", "v1")
    col = ENTRY_COLORS.get(cid, ACCENT_GOLD)

    # Golden confetti rain
    conf_rng = np.random.default_rng(777)
    for i in range(65):
        cx0 = float(conf_rng.uniform(0, W))
        cy0 = float(conf_rng.uniform(-H, H))
        spd = float(conf_rng.uniform(70, 175))
        ccol = [ACCENT_GOLD, ACCENT_CYAN, TEXT_WHITE, col][i % 4]
        x = (cx0 + math.sin(t_global * 2.5 + i) * 28.0) % W
        y = (cy0 + t_global * spd) % H
        draw.rectangle([x, y, x + 9, y + 5], fill=(*ccol, 185))

    # Trophy banner
    draw.text((W // 2, 98), "SAND SWARM SEASON 1 CHAMPION", fill=ACCENT_GOLD, font=get_font("black", 26), anchor="mm")
    draw.text((W // 2, 148), f"{cid.upper()} — {scene.get('name', 'CHAMPION')}", fill=TEXT_WHITE, font=get_font("black", 50), anchor="mm")

    # Center-left gameplay showcase
    vx0, vy0, vw, vh = 64, 198, 660, 385
    ms = media_cache.get(scene.get("media"))
    if ms:
        frame = ms.get_frame(local_t, vw, vh)
        img.paste(frame, (vx0, vy0))
    draw = ImageDraw.Draw(img, "RGBA")
    draw.rounded_rectangle([vx0 - 3, vy0 - 3, vx0 + vw + 3, vy0 + vh + 3], radius=14, outline=(*ACCENT_GOLD, 255), width=4)

    # Right Champion Stats Card
    px0, py0, px1, py1 = 754, 198, W - 64, 583
    draw_rounded_box(draw, [px0, py0, px1, py1], radius=16, fill=(20, 26, 40, 240), outline=(*ACCENT_GOLD, 235), width=3)
    draw.text((px0 + 28, py0 + 28), "FINAL SCORE", fill=ACCENT_GOLD, font=get_font("black", 18))
    draw.text((px0 + 28, py0 + 60), f"{scene.get('final_score', 0)}/70", fill=TEXT_WHITE, font=get_font("mono", 52))
    draw.text((px0 + 28, py0 + 132), scene.get("arc", "Champion Trajectory")[:38], fill=ACCENT_CYAN, font=get_font("bold", 19))
    draw.line([(px0 + 28, py0 + 168), (px1 - 28, py0 + 168)], fill=(*ACCENT_GOLD, 140), width=2)

    y = py0 + 186
    for line in scene.get("highlights", [])[:4]:
        for wl in textwrap.wrap(line, width=32)[:2]:
            draw.text((px0 + 28, y), "• " + wl if wl == textwrap.wrap(line, width=32)[0] else "  " + wl, fill=TEXT_WHITE, font=get_font("bold", 18))
            y += 26
        y += 8

    return img


def render_cliffhanger_card(scene, local_t, dur, t_global, media_cache):
    img = draw_studio_bg(t_global)
    draw = ImageDraw.Draw(img, "RGBA")

    kicker = scene.get("kicker", "NEXT TIME ON SAND SWARM")
    draw.text((W // 2, 108), kicker.upper(), fill=ACCENT_GOLD, font=get_font("black", 22), anchor="mm")
    title = scene.get("title", "WHO WILL ADAPT?")
    draw.text((W // 2, 160), title.upper(), fill=TEXT_WHITE, font=get_font("black", 50), anchor="mm")

    targets = scene.get("targets", [])[:3]
    y = 228
    for idx, tgt in enumerate(targets):
        cid = tgt.get("entry_id", f"v{idx+1}")
        col = ENTRY_COLORS.get(cid, ACCENT_GOLD)
        draw_rounded_box(draw, [90, y, W - 90, y + 102], radius=14, fill=(17, 23, 35, 232), outline=(*col, 215), width=2)
        draw.rounded_rectangle([112, y + 28, 178, y + 74], radius=10, fill=(*col, 255))
        draw.text((145, y + 51), cid.upper(), fill=(10, 14, 22, 255), font=get_font("black", 22), anchor="mm")
        draw.text((202, y + 22), tgt.get("headline", ""), fill=TEXT_WHITE, font=get_font("black", 22))
        draw.text((202, y + 58), tgt.get("detail", "")[:78], fill=TEXT_MUTED, font=get_font("bold", 17))
        y += 120

    return img


RENDERERS = {
    "title_card": render_title_card,
    "contestant_spotlight": render_contestant_spotlight,
    "gallery_montage": render_gallery_montage,
    "evolution_montage": render_evolution_montage,
    "scoreboard_reveal": render_scoreboard_reveal,
    "awards_card": render_awards_card,
    "champion_spotlight": render_champion_spotlight,
    "cliffhanger_card": render_cliffhanger_card,
}


def render_episode(script_path, out_mp4, poster_path=None):
    with open(script_path, "r", encoding="utf-8") as f:
        spec = json.load(f)

    scenes = spec.get("scenes", [])
    if not scenes:
        raise ValueError("Episode script has no scenes")

    episode_badge = spec.get("episode_badge", "SAND SWARM • LIVE")
    round_badge = spec.get("round_badge", "ROUND 1")
    music_style = spec.get("music_style", "upbeat")
    voice_cfg = spec.get("voice", {})
    default_voice = voice_cfg.get("voice", "am_michael")
    default_speed = voice_cfg.get("speed", 1.08)

    os.makedirs(os.path.dirname(os.path.abspath(out_mp4)), exist_ok=True)
    if poster_path:
        os.makedirs(os.path.dirname(os.path.abspath(poster_path)), exist_ok=True)

    # Pre-load all media sources referenced by scenes
    media_cache = {}
    def _reg_media(p):
        if p and p not in media_cache:
            media_cache[p] = MediaSource(p)

    for sc in scenes:
        _reg_media(sc.get("media"))
        for it in sc.get("items", []):
            _reg_media(it.get("media"))
        for st in sc.get("stages", []):
            _reg_media(st.get("media"))

    with tempfile.TemporaryDirectory(prefix="sandswarm_studio_") as tmpdir:
        # 1. Synthesize voiceovers & build timeline
        timeline = []
        voice_events = []
        sfx_events = []
        cursor_t = 0.0

        for idx, sc in enumerate(scenes):
            narration = sc.get("narration", "").strip()
            tts_wav = None
            speech_dur = 0.0
            if narration:
                tts_wav = os.path.join(tmpdir, f"tts_{idx:02d}.wav")
                sc_speaker = sc.get("speaker", "HOST")
                sc_voice = sc.get("voice")
                sc_speed = sc.get("speed", default_speed)
                if not sc_voice and sc_speaker.upper() == "HOST":
                    sc_voice = default_voice
                tts_wav, speech_dur = synthesize_tts(
                    narration, tts_wav, voice=sc_voice, speed=sc_speed, speaker=sc_speaker
                )

            lead_in = float(sc.get("lead_in", 0.35))
            tail_out = float(sc.get("tail_out", 0.65))
            min_dur = float(sc.get("min_duration", 3.5))
            sc_dur = max(min_dur, lead_in + speech_dur + tail_out)

            if tts_wav and speech_dur > 0:
                voice_events.append((cursor_t + lead_in, tts_wav))

            sfx_kind = sc.get("sfx")
            if sfx_kind:
                sfx_events.append((cursor_t + float(sc.get("sfx_delay", 0.05)), sfx_kind))
            elif idx > 0:
                sfx_events.append((cursor_t, "whoosh"))

            timeline.append({
                "scene": sc,
                "start": cursor_t,
                "end": cursor_t + sc_dur,
                "dur": sc_dur,
                "speech_start": lead_in,
                "speech_dur": speech_dur,
            })
            cursor_t += sc_dur

        total_dur = cursor_t
        total_frames = int(math.ceil(total_dur * FPS))

        # 2. Mix master audio WAV
        master_wav = os.path.join(tmpdir, "master_audio.wav")
        mix_episode_audio(voice_events, sfx_events, total_dur, master_wav, style=music_style)

        # 3. Choose poster frame timestamp (prefer scoreboard_reveal or champion_spotlight near end of animation)
        poster_t = min(total_dur * 0.5, 2.0)
        for seg in timeline:
            st = seg["scene"].get("type")
            if st in ("champion_spotlight", "scoreboard_reveal"):
                poster_t = seg["start"] + min(seg["dur"] - 0.5, 2.8)
                if st == "champion_spotlight":
                    break
        poster_frame_idx = min(total_frames - 1, max(0, int(poster_t * FPS)))
        saved_poster = False

        # 4. Stream raw RGB24 frames to ffmpeg & mux with master_audio.wav
        ff_cmd = [
            "ffmpeg", "-y",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-pix_fmt", "rgb24",
            "-s", f"{W}x{H}",
            "-r", str(FPS),
            "-i", "-",
            "-i", master_wav,
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "20",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "192k",
            "-movflags", "+faststart",
            "-shortest",
            out_mp4,
        ]
        proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

        trans_dur = 0.35
        seg_idx = 0

        for f_idx in range(total_frames):
            t = f_idx / float(FPS)
            while seg_idx + 1 < len(timeline) and t >= timeline[seg_idx]["end"]:
                seg_idx += 1
            seg = timeline[seg_idx]
            sc = seg["scene"]
            local_t = t - seg["start"]

            renderer = RENDERERS.get(sc.get("type", "title_card"), render_title_card)
            frame_img = renderer(sc, local_t, seg["dur"], t, media_cache)

            # Active subtitle caption
            cap = get_active_caption(sc.get("narration", ""), local_t, seg["speech_start"], seg["speech_dur"])
            draw_broadcast_chrome(frame_img, episode_badge, sc.get("round_badge", round_badge), cap, sc.get("speaker", "HOST"))

            # Crossfade from previous scene if within trans_dur
            if seg_idx > 0 and local_t < trans_dur:
                prev_seg = timeline[seg_idx - 1]
                prev_sc = prev_seg["scene"]
                prev_renderer = RENDERERS.get(prev_sc.get("type", "title_card"), render_title_card)
                prev_img = prev_renderer(prev_sc, prev_seg["dur"], prev_seg["dur"], t, media_cache)
                draw_broadcast_chrome(prev_img, episode_badge, prev_sc.get("round_badge", round_badge), None)
                alpha = ease_in_out(local_t / trans_dur)
                frame_img = Image.blend(prev_img, frame_img, alpha)

            if poster_path and not saved_poster and f_idx == poster_frame_idx:
                frame_img.save(poster_path, "PNG")
                saved_poster = True

            proc.stdin.write(frame_img.tobytes())

        proc.stdin.close()
        stderr_out = proc.stderr.read().decode("utf-8", errors="replace")
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg failed ({ret}):\n{stderr_out}")

        print(f"Rendered {out_mp4} ({total_dur:.2f}s, {total_frames} frames)")
        if poster_path and saved_poster:
            print(f"Saved poster {poster_path}")


def main():
    parser = argparse.ArgumentParser(description="Render a Sand Swarm Game Show episode MP4.")
    parser.add_argument("script", help="Path to episode JSON script")
    parser.add_argument("-o", "--output", required=True, help="Output MP4 path")
    parser.add_argument("--poster", help="Optional output PNG poster frame path")
    args = parser.parse_args()
    render_episode(args.script, args.output, args.poster)


if __name__ == "__main__":
    main()
