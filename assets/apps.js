/*
 * App registry — add a new app by adding an object to this array.
 *
 *   id:          folder name under /apps/ (e.g. "tuner" -> apps/tuner/)
 *   name:        display name
 *   description: one or two sentences
 *   icon:        emoji shown on the card when the app has no icon image
 *   iconUrl:     optional path to an icon image; without it the home page
 *                falls back to apps/<id>/icons/icon-192.png
 *   tags:        categories used for the filter chips
 *   status:      "live" | "beta" | "soon"   ("soon" cards are not clickable)
 *   url:         optional; defaults to "apps/<id>/"; may point to a site redirect or external app
 *   groupWith:   optional id of another app whose card opens both apps in a chooser
 *   version:     cache version in apps/<id>/sw.js; keep in sync when bumping
 *                (scripts/check-versions.py verifies registry, sw.js and index.html agree)
 */
window.APPS = [
  {
    id: "define",
    version: "define-v15",
    name: "Define",
    description: "Look up English words, trace their origins, and explore source-backed definitions. The starter works offline, and the complete pack enables full offline lookup when available.",
    icon: "📖",
    iconUrl: "apps/define/icons/icon.svg",
    tags: ["Reading", "Study", "Tools"],
    status: "live"
  },
  {
    id: "rise",
    version: "rise-v105",
    name: "Rise",
    description: "Start the day with a verse from the Recovery Version. Install it to your phone’s home screen for a quiet, one-tap morning opening.",
    icon: "☀️",
    iconUrl: "apps/rise/icons/icon.svg",
    tags: ["Reading", "Worship"],
    status: "live"
  },
  {
    id: "bible-compare",
    version: "bible-compare-v9",
    name: "Bible Compare",
    description: "Read Scripture and compare the same verses side by side across translations, with the Recovery Version first. It works offline.",
    icon: "⇄",
    iconUrl: "apps/bible-compare/icons/icon.svg",
    tags: ["Study", "Reading", "Tools"],
    status: "beta"
  },
  {
    id: "bible-connections",
    version: "bible-connections-v22",
    name: "Bible Connections",
    description: "Explore Bible cross-references in an interactive map. Trace connections between chapters and verses, entirely offline.",
    icon: "🌈",
    iconUrl: "apps/bible-connections/icons/icon.svg",
    tags: ["Study", "Tools"],
    status: "live"
  },
  {
    id: "chronological-bible",
    version: "chronological-bible-v52",
    name: "Chronological Bible",
    description: "Read the Recovery Version in a chronological sequence adapted from Edward Reese. It works offline.",
    icon: "📖",
    iconUrl: "apps/chronological-bible/icons/icon.svg",
    tags: ["Study", "Reading"],
    status: "live"
  },
  {
    id: "meeting-schedule",
    version: "meeting-schedule-v8",
    name: "Meeting Schedule",
    description: "Create a meeting schedule and present it full-screen with an optional date.",
    icon: "🗓",
    iconUrl: "apps/meeting-schedule/icons/icon.svg",
    tags: ["Presentation"],
    status: "live"
  },
  {
    id: "show-time",
    version: "show-time-v48",
    name: "Show Time",
    description: "A minimal full-screen timer, clock, and stopwatch. Use keyboard controls and keep a private session history.",
    icon: "◷",
    iconUrl: "apps/show-time/icons/icon.svg",
    tags: ["Presentation"],
    status: "live"
  },
  {
    id: "bible-translation-explorer",
    version: "bible-translation-explorer-v46",
    name: "Bible Translation Explorer",
    description: "Compare 11 Bible translations with adjustable literalness and readability weights. Export scores and charts offline.",
    icon: "📊",
    iconUrl: "apps/bible-translation-explorer/icons/icon.svg",
    tags: ["Study", "Tools"],
    status: "beta"
  },
  {
    id: "bible-translation-explorer-original",
    version: "bible-translation-original-study-v7",
    name: "Bible Translation Explorer (Wu 2017)",
    description: "Explore literalness and readability scores for nine translations from Wu’s 2017 study, alongside an independent Recovery Version estimate.",
    icon: "📊",
    iconUrl: "apps/bible-translation-explorer-original/icons/icon.svg",
    tags: ["Study", "Tools"],
    status: "beta",
    groupWith: "bible-translation-explorer"
  },
  {
    id: "logostype",
    version: "logostype-v289",
    name: "Logos Type",
    description: "Type the Scriptures and read what you typed. Practice on your own or race against friends.",
    icon: "⌨",
    iconUrl: "apps/logostype/icons/icon.png",
    tags: ["Study", "Memory"],
    status: "live",
    url: "apps/logostype/"
  },
  {
    id: "test",
    version: "test-v23",
    name: "Test",
    description: "Recite memorized text by typing it, whether it's a Bible verse or another passage. Compare your response with the reference to find missing, changed, and extra words.",
    icon: "✓",
    iconUrl: "apps/test/icons/icon.svg",
    tags: ["Study", "Memory"],
    status: "beta",
    url: "apps/test"
  },
  {
    id: "verse-review",
    version: "verse-review-v14",
    name: "Verse Review",
    description: "Create Bible verse flashcards to practice memorizing Scripture, then review each card on a spaced schedule. Private and offline-friendly.",
    icon: "🧠",
    iconUrl: "apps/verse-review/icons/icon.svg",
    tags: ["Study", "Memory"],
    status: "beta",
    url: "apps/verse-review"
  },
  {
    id: "big-text",
    version: "big-text-v184",
    name: "Show Songs",
    description: "Display hymn numbers or lyrics full-screen, seamlessly.",
    icon: "🎵",
    iconUrl: "apps/show-songs/icons/icon.svg",
    tags: ["Worship", "Presentation"],
    status: "live",
    url: "apps/show-songs"
  },
  {
    id: "verses",
    version: "verse-lookup-v72",
    name: "Show Words",
    description: "Look up a Bible verse and display it full-screen for projectors and livestreams.",
    icon: "▤",
    iconUrl: "apps/show-words/icons/icon.svg",
    tags: ["Worship", "Presentation"],
    status: "live",
    url: "apps/show-words"
  },
  {
    id: "tunes",
    version: "tunes-v25",
    name: "Tune",
    description: "Chromatic instrument tuner using your device microphone. Great for guitars, ukuleles, and vocals.",
    icon: "🎸",
    iconUrl: "apps/tune/icons/icon.svg",
    tags: ["Worship", "Music"],
    status: "live",
    url: "apps/tune/"
  },
  {
    id: "qr-code",
    version: "qr-code-v7",
    name: "QR Code",
    description: "Create static, customizable QR codes from any text or link. Works offline.",
    icon: "🔳",
    iconUrl: "apps/qr-code/icons/icon.svg",
    tags: ["Tools", "Share"],
    status: "beta"
  },
  {
    id: "verse-designer",
    version: "verse-designer-v28",
    name: "Verse Designer",
    description: "Design beautiful Bible verse wallpapers and shareable images with custom typography and gradients. Export as PNG, offline.",
    icon: "❝",
    iconUrl: "apps/verse-designer/icons/icon.svg",
    tags: ["Tools", "Worship", "Memory"],
    status: "live"
  },
  {
    id: "songs",
    version: "songbook-v13",
    name: "Songbook",
    description: "Browse thousands of songs, build set lists, and present lyrics full-screen. Works offline.",
    icon: "🎵",
    iconUrl: "apps/songs/icons/icon.svg",
    tags: ["Worship", "Music", "Presentation"],
    status: "beta",
    url: "apps/songs"
  },
  {
    id: "verse-inserter",
    version: "verse-inserter-v25",
    name: "Verse Inserter",
    description: "Paste or upload an outline and it finds the verse references, lets you review the uncertain ones, and inserts the verse text where you choose. It works offline.",
    icon: "📥",
    iconUrl: "apps/verse-inserter/icons/icon.svg",
    tags: ["Study", "Tools", "Reading"],
    status: "beta"
  },
];
