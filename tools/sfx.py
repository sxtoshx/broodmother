import math
import os
import random
import struct
import subprocess
import tempfile
import wave

RATE = 22050
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'sfx', 'g')


def silence(sec):
    return [0.0] * int(RATE * sec)


def tone(freq, sec, wave_kind='square', decay=0.0, vol=0.5, vibrato=0.0):
    out = []
    n = int(RATE * sec)
    phase = 0.0
    for i in range(n):
        t = i / RATE
        f = freq * (1 + vibrato * math.sin(2 * math.pi * 6 * t))
        phase += f / RATE
        frac = phase % 1.0
        if wave_kind == 'square':
            v = 1.0 if frac < 0.5 else -1.0
        elif wave_kind == 'triangle':
            v = 4 * abs(frac - 0.5) - 1
        else:
            v = math.sin(2 * math.pi * frac)
        env = math.exp(-decay * t) if decay else 1.0
        attack = min(1.0, i / (RATE * 0.004))
        release = min(1.0, (n - i) / (RATE * 0.01))
        out.append(v * vol * env * attack * release)
    return out


def noise(sec, vol=0.5, decay=20.0, hold=4):
    rnd = random.Random(1337)
    out, v = [], 0.0
    for i in range(int(RATE * sec)):
        if i % hold == 0:
            v = rnd.uniform(-1, 1)
        out.append(v * vol * math.exp(-decay * i / RATE))
    return out


def mix(*tracks):
    n = max(len(t) for t in tracks)
    return [sum(t[i] for t in tracks if i < len(t)) for i in range(n)]


def cat(*parts):
    out = []
    for p in parts:
        out.extend(p)
    return out


def register():
    click = cat(noise(0.025, 0.6, 90, 2), silence(0.05), noise(0.03, 0.7, 80, 2))
    bell = mix(tone(1318.5, 0.75, 'sine', 5.5, 0.45), tone(2637, 0.75, 'sine', 7, 0.25), tone(3951, 0.4, 'sine', 12, 0.12))
    return cat(click, silence(0.03), bell)


def chest():
    rattle = []
    for k in range(7):
        rattle += noise(0.05, 0.35 + 0.05 * (k % 2), 45, 6 + k % 3) + silence(0.075)
    pop = mix(tone(160, 0.18, 'square', 22, 0.5), noise(0.08, 0.5, 50, 3))
    sparkle = cat(tone(1568, 0.06, 'square', 0, 0.22), tone(2093, 0.12, 'square', 18, 0.2))
    return cat(rattle, pop, sparkle)


def legend():
    notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5]
    run = cat(*[tone(f, 0.085, 'square', 0, 0.32) for f in notes])
    chord = mix(tone(1046.5, 0.7, 'square', 2.5, 0.22, 0.012), tone(1318.5, 0.7, 'square', 2.5, 0.18, 0.012), tone(523.25, 0.7, 'triangle', 2.5, 0.35))
    return cat(run, chord)


def save(name, samples):
    peak = max(1e-9, max(abs(s) for s in samples))
    data = b''.join(struct.pack('<h', int(max(-1, min(1, s / peak * 0.9)) * 32767)) for s in samples)
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, f'{name}.wav')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(data)
        mp3 = os.path.join(OUT, f'{name}.mp3')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-ac', '1', '-b:a', '56k', mp3], check=True)
    print(name, round(len(samples) / RATE, 2), 's', os.path.getsize(mp3), 'bytes')


if __name__ == '__main__':
    for fn in (register, chest, legend):
        save(fn.__name__, fn())
