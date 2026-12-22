"""Generate private Danish dinner prompts locally. Input is four display names or names and a weekly activity grid."""
import json
import sys
import wave
from pathlib import Path

from piper import PiperVoice

data = json.load(sys.stdin)
names = data["names"] if isinstance(data, dict) else data
activities = data.get("activities") if isinstance(data, dict) else None
if activities is not None and (len(activities) != 7 or any(
        not isinstance(row, list) or len(row) != 4 or any(
            not isinstance(a, str) or len(a) > 100 for a in row) for row in activities)):
    raise ValueError("Expected seven days of four activity labels")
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
appointments = {}
for index, name in enumerate(names):
    questions[f"ask{index}"] = f"{name}, spiser du hjemme i aften?"
    questions[f"group{index}"] = f"{name}, vi mangler svar for følgende dage."
    for day, label in enumerate(days):
        questions[f"ask{index}-{day}"] = f"{name}, spiser du hjemme på {label}?"
        if activities and activities[day][index].strip():
            activity = activities[day][index].strip()
            key = f"appointment{index}-{day}"
            appointments[key] = activity
            questions[key] = f"{name}, du har {activity} på {label}. Spiser du hjemme den dag?"

for key, text in questions.items():
    with wave.open(str(folder / f"{key}.wav"), "wb") as out:
        voice.synthesize_wav(text, out)
    with wave.open(str(folder / f"{key}.wav"), "rb") as audio:
        duration = audio.getnframes() / audio.getframerate()
        if not 0.25 < duration < 15:
            raise ValueError("Unexpected prompt duration")
        print(f"Prompt {key} verified ({duration:.1f} s)")

(folder / "activities.json").write_text(json.dumps(appointments), encoding="utf-8")
(folder / "names.json").write_text(json.dumps(names), encoding="utf-8")
