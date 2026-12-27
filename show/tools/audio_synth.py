#!/usr/bin/env python3
"""Procedural broadcast game-show audio synthesizer, TTS wrapper, and mixer."""

import json
import math
import os
import subprocess
import tempfile
import urllib.request
import urllib.error
import numpy as np
from scipy.io import wavfile

SR = 44100
LEMONADE_BASE_URL = os.environ.get("LEMONADE_URL", "http://127.0.0.1:13305")
KOKORO_MODEL = os.environ.get("KOKORO_MODEL", "kokoro-v1")

SPEAKER_VOICES = {
    "HOST": ("am_michael", 1.08),
    "JUDGE": ("bm_george", 1.04),
    "ANALYST": ("af_heart", 1.08),
}
_KOKORO_READY = False


def ensure_kokoro_loaded():
    """Ensure Lemonade server is reachable and kokoro-v1 is loaded."""
    global _KOKORO_READY
    if _KOKORO_READY:
        return
    health_url = f"{LEMONADE_BASE_URL}/api/v1/health"
    try:
        with urllib.request.urlopen(health_url, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            loaded = [m.get("model_name") for m in data.get("all_models_loaded", [])]
            if KOKORO_MODEL in loaded:
                _KOKORO_READY = True
                return
    except Exception as exc:
        raise RuntimeError(
            f"Lemonade server not reachable at {health_url}: {exc}"
        ) from exc

    # Load kokoro-v1 via CLI
    subprocess.run(
        ["lemonade", "load", KOKORO_MODEL],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    _KOKORO_READY = True


def _adsr(n, attack=0.01, decay=0.05, sustain=0.7, release=0.08):
    env = np.ones(n, dtype=np.float32) * sustain
    a = min(int(attack * SR), n)
    d = min(int(decay * SR), max(0, n - a))
    r = min(int(release * SR), n)
    if a > 0:
        env[:a] = np.linspace(0.0, 1.0, a, dtype=np.float32)
    if d > 0:
        env[a : a + d] = np.linspace(1.0, sustain, d, dtype=np.float32)
    if r > 0:
        env[-r:] *= np.linspace(1.0, 0.0, r, dtype=np.float32)
    return env


def _note_freq(midi_note):
    return 440.0 * (2.0 ** ((midi_note - 69) / 12.0))


def _poly_blep_saw(phase):
    return 2.0 * (phase - np.floor(phase + 0.5))


def _synth_kick(n_samples):
    t = np.arange(n_samples, dtype=np.float32) / SR
    freq = 145.0 * np.exp(-t * 28.0) + 46.0
    phase = np.cumsum(2.0 * np.pi * freq / SR)
    body = np.sin(phase) * np.exp(-t * 11.0)
    click = np.sin(2.0 * np.pi * 1200.0 * t) * np.exp(-t * 120.0) * 0.25
    return (body + click).astype(np.float32)


def _synth_snare(n_samples, rng):
    t = np.arange(n_samples, dtype=np.float32) / SR
    noise = rng.uniform(-1.0, 1.0, n_samples).astype(np.float32)
    # Simple high-pass via diff
    hp = np.diff(noise, prepend=0.0)
    tone = np.sin(2.0 * np.pi * 185.0 * t) * np.exp(-t * 22.0)
    return (hp * np.exp(-t * 18.0) * 0.55 + tone * 0.45).astype(np.float32)


def _synth_hat(n_samples, rng, open_hat=False):
    t = np.arange(n_samples, dtype=np.float32) / SR
    noise = rng.uniform(-1.0, 1.0, n_samples).astype(np.float32)
    hp = np.diff(noise, prepend=0.0)
    decay = 12.0 if open_hat else 45.0
    return (hp * np.exp(-t * decay) * 0.22).astype(np.float32)


def generate_theme_bed(duration_sec, style="upbeat", seed=42):
    """Generate a stereo 44.1kHz energetic game-show synth music bed."""
    n_total = int(math.ceil(duration_sec * SR))
    left = np.zeros(n_total, dtype=np.float32)
    right = np.zeros(n_total, dtype=np.float32)
    rng = np.random.default_rng(seed)

    bpm = 124.0 if style == "upbeat" else (114.0 if style == "tension" else 130.0)
    step_sec = 60.0 / bpm / 4.0  # 16th note
    step_samples = int(step_sec * SR)
    num_steps = int(math.ceil(n_total / step_samples))

    # Chord progressions in MIDI (root, third, fifth, seventh)
    if style == "tension":
        prog = [
            [45, 57, 60, 64],  # Am
            [41, 53, 57, 60],  # F
            [43, 55, 59, 62],  # G
            [40, 52, 56, 59],  # E
        ]
    elif style == "finale":
        prog = [
            [48, 60, 64, 67],  # C
            [43, 55, 59, 62],  # G
            [45, 57, 60, 64],  # Am
            [41, 53, 57, 60],  # F
        ]
    else:
        prog = [
            [48, 60, 64, 67],  # C
            [45, 57, 60, 64],  # Am
            [41, 53, 57, 60],  # F
            [43, 55, 59, 62],  # G
        ]

    kick_buf = _synth_kick(int(0.22 * SR))
    snare_buf = _synth_snare(int(0.18 * SR), rng)
    hat_c = _synth_hat(int(0.06 * SR), rng, open_hat=False)
    hat_o = _synth_hat(int(0.14 * SR), rng, open_hat=True)

    for step in range(num_steps):
        pos = step * step_samples
        if pos >= n_total:
            break
        bar_step = step % 16
        chord = prog[(step // 16) % len(prog)]

        # Drums
        if bar_step in (0, 4, 8, 12) or (style != "tension" and bar_step == 14):
            end = min(n_total, pos + len(kick_buf))
            k = kick_buf[: end - pos] * 0.42
            left[pos:end] += k
            right[pos:end] += k

        if bar_step in (4, 12):
            end = min(n_total, pos + len(snare_buf))
            s = snare_buf[: end - pos] * 0.30
            left[pos:end] += s
            right[pos:end] += s

        if bar_step % 2 == 0:
            hb = hat_o if bar_step == 10 else hat_c
            end = min(n_total, pos + len(hb))
            h = hb[: end - pos] * 0.25
            left[pos:end] += h * 0.9
            right[pos:end] += h * 1.1

        # Funky octave bass on driving 8ths
        if bar_step in (0, 2, 3, 6, 8, 10, 11, 14):
            bass_midi = chord[0] + (12 if bar_step in (3, 11) else 0)
            freq = _note_freq(bass_midi)
            dur = int(step_samples * 1.6)
            end = min(n_total, pos + dur)
            n = end - pos
            t = np.arange(n, dtype=np.float32) / SR
            phase = freq * t
            sig = (0.6 * np.sin(2.0 * np.pi * phase) + 0.4 * _poly_blep_saw(phase))
            env = _adsr(n, attack=0.005, decay=0.06, sustain=0.55, release=0.04)
            b = sig * env * 0.20
            left[pos:end] += b
            right[pos:end] += b

        # Sparkly game-show arpeggio
        arp_idx = [0, 1, 2, 3, 2, 1, 3, 2][bar_step % 8]
        arp_midi = chord[arp_idx] + (12 if (step // 8) % 2 == 1 else 0)
        freq = _note_freq(arp_midi)
        dur = int(step_samples * 1.2)
        end = min(n_total, pos + dur)
        n = end - pos
        t = np.arange(n, dtype=np.float32) / SR
        sig = (
            0.55 * np.sin(2.0 * np.pi * freq * t)
            + 0.30 * np.sin(2.0 * np.pi * freq * 2.0 * t)
            + 0.15 * np.sin(2.0 * np.pi * freq * 3.0 * t)
        )
        env = _adsr(n, attack=0.004, decay=0.05, sustain=0.25, release=0.05)
        a = sig * env * (0.11 if style != "tension" else 0.08)
        pan_l = 0.7 if (step % 2 == 0) else 1.2
        pan_r = 1.2 if (step % 2 == 0) else 0.7
        left[pos:end] += a * pan_l
        right[pos:end] += a * pan_r

        # Warm chord stab on beat 1 of each bar
        if bar_step == 0:
            dur = int(step_samples * 15)
            end = min(n_total, pos + dur)
            n = end - pos
            t = np.arange(n, dtype=np.float32) / SR
            pad = np.zeros(n, dtype=np.float32)
            for m in chord[1:]:
                f = _note_freq(m)
                pad += np.sin(2.0 * np.pi * f * t) + 0.25 * np.sin(2.0 * np.pi * f * 1.004 * t)
            pad /= len(chord[1:])
            env = _adsr(n, attack=0.08, decay=0.25, sustain=0.55, release=0.2)
            p = pad * env * 0.12
            left[pos:end] += p
            right[pos:end] += p

    stereo = np.stack([left, right], axis=1)
    peak = np.max(np.abs(stereo)) + 1e-6
    return (stereo / peak * 0.75).astype(np.float32)


def generate_sfx(kind="hit", duration_sec=None):
    """Generate a stereo broadcast SFX stinger."""
    rng = np.random.default_rng(1337)
    if kind == "whoosh":
        dur = duration_sec or 0.38
        n = int(dur * SR)
        t = np.arange(n, dtype=np.float32) / SR
        noise = rng.uniform(-1.0, 1.0, n).astype(np.float32)
        env = np.sin(np.pi * t / dur) ** 2
        sweep = np.sin(2.0 * np.pi * (220.0 + 900.0 * (t / dur)) * t) * 0.35
        sig = (noise * 0.25 + sweep) * env * 0.65
        return np.stack([sig, sig * 0.95], axis=1)

    if kind == "riser":
        dur = duration_sec or 1.4
        n = int(dur * SR)
        t = np.arange(n, dtype=np.float32) / SR
        frac = t / dur
        freq = 180.0 * (2.0 ** (2.5 * frac))
        phase = np.cumsum(2.0 * np.pi * freq / SR)
        sig = (np.sin(phase) * 0.5 + _poly_blep_saw(phase / (2.0 * np.pi)) * 0.3) * (frac ** 1.6) * 0.6
        return np.stack([sig, sig], axis=1)

    if kind == "fanfare":
        dur = duration_sec or 1.6
        n = int(dur * SR)
        out = np.zeros(n, dtype=np.float32)
        notes = [(0.0, 60, 0.16), (0.16, 64, 0.16), (0.32, 67, 0.16), (0.48, 72, 1.05)]
        for start_s, midi, ndur in notes:
            p = int(start_s * SR)
            m = min(n - p, int(ndur * SR))
            if m <= 0:
                continue
            t = np.arange(m, dtype=np.float32) / SR
            f = _note_freq(midi)
            brass = (
                0.55 * np.sin(2.0 * np.pi * f * t)
                + 0.30 * _poly_blep_saw(f * t)
                + 0.20 * np.sin(2.0 * np.pi * f * 2.0 * t)
            )
            env = _adsr(m, attack=0.015, decay=0.08, sustain=0.72, release=0.25)
            out[p : p + m] += brass * env * 0.45
        return np.stack([out, out], axis=1)

    if kind == "chime":
        dur = duration_sec or 0.65
        n = int(dur * SR)
        t = np.arange(n, dtype=np.float32) / SR
        sig = (
            np.sin(2.0 * np.pi * 880.0 * t) * np.exp(-t * 7.0)
            + 0.6 * np.sin(2.0 * np.pi * 1318.5 * t) * np.exp(-t * 9.0)
        ) * 0.55
        return np.stack([sig, sig], axis=1)

    # Default: punchy broadcast hit
    dur = duration_sec or 0.42
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float32) / SR
    sub = np.sin(2.0 * np.pi * (110.0 * np.exp(-t * 9.0) + 42.0) * t) * np.exp(-t * 7.5)
    chord = (
        np.sin(2.0 * np.pi * 261.6 * t)
        + np.sin(2.0 * np.pi * 329.6 * t)
        + np.sin(2.0 * np.pi * 392.0 * t)
    ) * 0.22 * np.exp(-t * 10.0)
    sig = (sub * 0.7 + chord) * 0.8
    return np.stack([sig, sig], axis=1)


def synthesize_tts(text, out_wav, voice="am_michael", speed=1.08, speaker=None):
    """Synthesize broadcast voiceover via Lemonade + Kokoro TTS, return (wav_path, duration_sec)."""
    clean_text = " ".join(text.strip().split())
    if not clean_text:
        return None, 0.0

    ensure_kokoro_loaded()

    if speaker and speaker.upper() in SPEAKER_VOICES and not voice:
        voice, speed = SPEAKER_VOICES[speaker.upper()]
    elif not voice:
        voice = "am_michael"

    # Guard against legacy espeak numeric speed/voice values
    if isinstance(speed, (int, float)) and speed > 4.0:
        speed = 1.08
    if isinstance(voice, str) and ("en-us" in voice or "+" in voice):
        voice = SPEAKER_VOICES.get((speaker or "HOST").upper(), ("am_michael", 1.08))[0]

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        raw_wav = tmp.name

    try:
        payload = json.dumps({
            "model": KOKORO_MODEL,
            "input": clean_text,
            "voice": voice,
            "speed": float(speed),
            "response_format": "wav",
        }).encode("utf-8")

        req = urllib.request.Request(
            f"{LEMONADE_BASE_URL}/api/v1/audio/speech",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            audio_bytes = resp.read()
        if len(audio_bytes) < 1000:
            raise RuntimeError(f"Kokoro TTS returned unexpectedly small audio ({len(audio_bytes)} bytes)")
        with open(raw_wav, "wb") as f:
            f.write(audio_bytes)

        # Convert 24kHz float32 WAV -> 44.1kHz PCM16 mono with gentle broadcast polish
        ff_cmd = [
            "ffmpeg", "-y", "-i", raw_wav,
            "-af", "highpass=f=75,acompressor=threshold=-18dB:ratio=2.4:attack=8:release=80,silenceremove=start_periods=1:start_threshold=-48dB,areverse,silenceremove=start_periods=1:start_threshold=-48dB,areverse",
            "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", out_wav,
        ]
        subprocess.run(ff_cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        sr_read, data = wavfile.read(out_wav)
        dur = len(data) / float(sr_read)
        return out_wav, dur
    finally:
        if os.path.exists(raw_wav):
            os.remove(raw_wav)


def mix_episode_audio(voice_events, sfx_events, total_duration, out_wav, style="upbeat"):
    """
    Mix procedural music bed, SFX stingers, and voiceover tracks with smooth ducking.
    voice_events: list of (start_sec, wav_path)
    sfx_events: list of (start_sec, sfx_kind)
    """
    n_total = int(math.ceil(total_duration * SR))
    bed = generate_theme_bed(total_duration, style=style)
    if len(bed) < n_total:
        pad = np.zeros((n_total - len(bed), 2), dtype=np.float32)
        bed = np.vstack([bed, pad])
    else:
        bed = bed[:n_total]

    # Build voice track and ducking envelope
    voice_track = np.zeros(n_total, dtype=np.float32)
    duck_mask = np.ones(n_total, dtype=np.float32)

    for start_sec, wav_path in voice_events:
        if not wav_path or not os.path.exists(wav_path):
            continue
        sr_v, data = wavfile.read(wav_path)
        if data.ndim > 1:
            data = data.mean(axis=1)
        samples = data.astype(np.float32) / 32768.0
        peak = np.max(np.abs(samples)) + 1e-6
        samples = samples / peak * 0.90

        pos = int(start_sec * SR)
        end = min(n_total, pos + len(samples))
        if end <= pos:
            continue
        voice_track[pos:end] += samples[: end - pos]

        # Duck music bed during speech with smooth 0.20s ramps
        ramp = int(0.20 * SR)
        d_start = max(0, pos - ramp)
        d_end = min(n_total, end + ramp)
        duck_level = 0.20
        duck_mask[pos:end] = np.minimum(duck_mask[pos:end], duck_level)
        if pos > d_start:
            ramp_down = np.linspace(1.0, duck_level, pos - d_start, dtype=np.float32)
            duck_mask[d_start:pos] = np.minimum(duck_mask[d_start:pos], ramp_down)
        if d_end > end:
            ramp_up = np.linspace(duck_level, 1.0, d_end - end, dtype=np.float32)
            duck_mask[end:d_end] = np.minimum(duck_mask[end:d_end], ramp_up)

    # Apply fade in/out to bed
    fade_in = min(int(0.5 * SR), n_total)
    fade_out = min(int(1.2 * SR), n_total)
    bed[:fade_in] *= np.linspace(0.0, 1.0, fade_in, dtype=np.float32)[:, None]
    bed[-fade_out:] *= np.linspace(1.0, 0.0, fade_out, dtype=np.float32)[:, None]

    mix = bed * (0.34 * duck_mask[:, None])

    # Overlay SFX
    for start_sec, kind in sfx_events:
        sfx = generate_sfx(kind)
        pos = int(start_sec * SR)
        end = min(n_total, pos + len(sfx))
        if end > pos:
            mix[pos:end] += sfx[: end - pos] * 0.48

    # Overlay voiceover centered
    mix[:, 0] += voice_track * 0.96
    mix[:, 1] += voice_track * 0.96

    # Soft limiter & normalize
    mix = np.tanh(mix * 1.05) * 0.92
    pcm16 = (np.clip(mix, -1.0, 1.0) * 32767.0).astype(np.int16)
    wavfile.write(out_wav, SR, pcm16)
    return out_wav
