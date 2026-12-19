# Language Learning

Learn six languages for Bible reading and Christian church life, offline:
Greek and Hebrew (reading the Bible), Korean, Chinese, Spanish and French
(speaking/listening with brothers and sisters).

- **Today** — spaced-repetition flashcards (SM-2, recall first then grade),
  daily new-word cap, streak and known-word progress per language.
- **Alphabet** — Greek, Hebrew (with final forms), Hangul, pinyin + tones,
  Spanish/French letters and accents; tap to hear examples, letter quiz.
- **Reading** — graded church-life phrases/verse fragments, tap a word for
  its gloss, listen and shadow, translation toggle.
- **Listening** — hear a word, choose the meaning (browser text-to-speech;
  voice availability varies by device/language).
- **Plan & settings** — sequenced curriculum (one Bible + one spoken
  language active at a time), active-language picker, new words/day,
  transliteration and speech-rate settings.

Starter packs: alphabet + 100 frequency/church-life words + 12 phrases per
language, with transliteration and gloss. Greek NT / Hebrew OT fragments are
public-domain ancient texts; modern-language phrases are original. No
copyrighted Bible translation text is bundled. Progress is stored only in
this browser (localStorage). Works offline after first load.

## Files
- `index.html`, `style.css`, `app.js` — UI
- `engine.js` — pure SM-2/queue/quiz engine (unit-tested)
- `data.js` — bundled starter packs for all six languages
- `sw.js` — offline cache (`language-learning-v1`)
