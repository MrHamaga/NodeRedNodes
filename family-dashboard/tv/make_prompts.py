"""Generate private Danish dinner prompts locally. Input is a JSON array of four display names."""
import json
import sys
import wave
from pathlib import Path

from piper import PiperVoice

names = json.load(sys.stdin)
if not isinstance(names, list) or len(names) != 4 or any(
        not isinstance(n, str) or not n.strip() or len(n) > 60 for n in names):
    raise ValueError("Expected four names")

voice = PiperVoice.load(sys.argv[1])
folder = Path(sys.argv[2])
folder.mkdir(parents=True, exist_ok=True)
questions = [f"{name}, spiser du hjemme i aften?" for name in names]
for index, text in enumerate(questions):
    with wave.open(str(folder / f"ask{index}.wav"), "wb") as out:
        voice.synthesize_wav(text, out)
    with wave.open(str(folder / f"ask{index}.wav"), "rb") as audio:
        duration = audio.getnframes() / audio.getframerate()
        if not 0.6 < duration < 15:
            raise ValueError("Unexpected prompt duration")
        print(f"Prompt {index + 1} verified ({duration:.1f} s)")

(folder / "names.json").write_text(json.dumps(names), encoding="utf-8")
