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
days = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"]
questions = {"all": "Spiser du hjemme alle de dage?"}
for day, label in enumerate(days):
    questions[f"day{day}"] = label.capitalize() + "."
for index, name in enumerate(names):
    questions[f"ask{index}"] = f"{name}, spiser du hjemme i aften?"
    questions[f"group{index}"] = f"{name}, vi mangler svar for følgende dage."
    for day, label in enumerate(days):
        questions[f"ask{index}-{day}"] = f"{name}, spiser du hjemme på {label}?"

for key, text in questions.items():
    with wave.open(str(folder / f"{key}.wav"), "wb") as out:
        voice.synthesize_wav(text, out)
    with wave.open(str(folder / f"{key}.wav"), "rb") as audio:
        duration = audio.getnframes() / audio.getframerate()
        if not 0.25 < duration < 15:
            raise ValueError("Unexpected prompt duration")
        print(f"Prompt {key} verified ({duration:.1f} s)")

(folder / "names.json").write_text(json.dumps(names), encoding="utf-8")
