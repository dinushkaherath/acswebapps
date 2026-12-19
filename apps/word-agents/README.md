# Word Agents

Free Codenames-style word game for ACS Web Apps. Two teams share a 5x5
board; spymasters give a one-word clue plus a number, guessers tap cards to
reveal them. First team to reveal all its words wins; revealing the assassin
loses instantly.

## Features

- Standard 400-word English list (see Word list below), 9/8 red-blue split,
  7 neutral, 1 assassin.
- Spymaster key toggle, turn tracking, win/lose detection, optional turn timer.
- Game codes: the same code deals the same board and key on any device, and
  the share link carries the code (and custom pack) in the URL hash.
- Custom word packs: paste at least 25 words.
- **Clue helper (offline suggestion engine):** suggests one-word clues that
  link several of your team's unrevealed words while avoiding the other
  team, neutrals, and especially the assassin. Each suggestion shows the
  words it links, the risk words it might pull, and a suggested number.
  A guesser helper ranks board words for a clue you enter.
- Works fully offline after first load; no account, no network calls for play.

## How the suggestion engine works

No API and no word-embedding download. `data.js` holds a curated association
graph: about 400 clue words, each linked to board words with a strength
(e.g. `animal → Dog, Cat, Horse…`, `winter → Snow, Ice, Penguin…`), covering
all 400 standard words. For a board, every clue is scored by the strength of
its links to your unrevealed words, with a bonus for linking several, heavy
penalties for links to the opposing team, a smaller penalty for neutrals,
and a hard veto on clues strongly linked to the assassin. Scoring a board
takes a few milliseconds. Custom-pack words still get compound/stem matches
(e.g. clue `fire` links `Fireplace`).

## Word list

The 400 words are the standard English Codenames word list as collected in
the open [sagelga/codenames](https://github.com/sagelga/codenames) repository
(`wordlist/en-EN/default`, sourced there from seanlyons/codenames and
codenames.plus), verified at exactly 400 unique words. KodeNames.io likewise
lists an official English list of 400 words; the publisher does not publish
the deck as a list, so this community-collected list is the standard
reference. Word Agents is an unofficial, free, non-commercial fan-made game,
not affiliated with or endorsed by Czech Games Edition; "Codenames" is their
trademark, hence the different name.

## Files

- `index.html` — page shell, help, updater, usage counts.
- `style.css` — board/panel styling, light/dark, mobile.
- `data.js` — 400 words + clue association graph.
- `engine.js` — seeded board generation + suggestion/guesser ranking (pure, testable).
- `app.js` — game UI, timer, seed/pack handling, localStorage restore.
- `sw.js` — offline cache (`word-agents-v1`); bump with the updater
  `data-version` in `index.html` when files change.
- `manifest.webmanifest`, `icons/icon.svg` — installable PWA bits.
