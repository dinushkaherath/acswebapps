// Word Agents engine: seeded boards + offline clue suggestion.
// Pure logic, no DOM. Works in browser (globals) and Node (module.exports).
(function (root) {
  "use strict";
  var WORDS = typeof WA_WORDS !== "undefined" ? WA_WORDS : (root.WA_WORDS || []);
  var CLUES = typeof WA_CLUES !== "undefined" ? WA_CLUES : (root.WA_CLUES || {});

  function hashSeed(str) {
    var h = 2166136261 >>> 0;
    str = String(str == null ? "" : str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seedStr) {
    var a = hashSeed(seedStr) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // createGame(seed, packWords?) -> {seed, starting, cards:[{word,role,revealed}]}
  function createGame(seed, packWords) {
    seed = String(seed == null || seed === "" ? Math.random().toString(36).slice(2, 8) : seed).trim();
    var pool = (packWords && packWords.length >= 25) ? packWords.slice() : WORDS.slice();
    var rand = rng("word-agents:" + seed + ":" + pool.length + ":" + pool.slice(0, 3).join(","));
    var words = shuffle(pool, rand).slice(0, 25);
    var starting = rand() < 0.5 ? "red" : "blue";
    var other = starting === "red" ? "blue" : "red";
    var roles = [];
    var i;
    for (i = 0; i < 9; i++) roles.push(starting);
    for (i = 0; i < 8; i++) roles.push(other);
    for (i = 0; i < 7; i++) roles.push("neutral");
    roles.push("assassin");
    roles = shuffle(roles, rand);
    return {
      seed: seed,
      starting: starting,
      cards: words.map(function (w, k) { return { word: w, role: roles[k], revealed: false }; })
    };
  }

  // Precomputed index: word(lower) -> {clue: weight}; clue -> {word(lower): weight}
  var clueWords = {};   // clue -> {wordLower: {word, weight}}
  var wordClues = {};   // wordLower -> {clue: weight}
  Object.keys(CLUES).forEach(function (clue) {
    clueWords[clue] = {};
    CLUES[clue].forEach(function (pair) {
      var word = WORDS[pair[0]], wt = pair[1];
      if (!word) return;
      clueWords[clue][word.toLowerCase()] = { word: word, weight: wt };
      (wordClues[word.toLowerCase()] = wordClues[word.toLowerCase()] || {})[clue] = wt;
    });
  });

  function norm(s) { return String(s || "").trim().toLowerCase().replace(/[^a-z ]/g, ""); }

  // Association strength between a clue and a board word (0 = none).
  // Direct curated link, plus compound/stem matches for custom packs.
  function association(clue, word) {
    var c = norm(clue), w = norm(word);
    if (!c || !w || c === w) return 0;
    var direct = clueWords[c] && clueWords[c][w];
    if (direct) return direct.weight;
    // compound: clue+word or word+clue forms a known-ish compound stem
    if (w.indexOf(c) === 0 || w.slice(-c.length) === c) return 2.5;
    if (c.indexOf(w) === 0 || c.slice(-w.length) === w) return 2;
    // shared curated clues => related (weak, for guesser on custom words)
    return 0;
  }

  // Spymaster helper. cards: [{word,role,revealed}], team: 'red'|'blue'
  // Returns ranked [{clue, count, score, linked:[{word,weight}], risks:[{word,role,weight}]}]
  function suggestClues(cards, team, limit) {
    limit = limit || 8;
    var opp = team === "red" ? "blue" : "red";
    var open = cards.filter(function (c) { return !c.revealed; });
    var boardWords = {};
    open.forEach(function (c) { boardWords[norm(c.word)] = true; });
    var results = [];
    Object.keys(clueWords).forEach(function (clue) {
      if (boardWords[clue]) return; // clue can't be a board word
      var own = [], risks = [], oppSum = 0, neuSum = 0, assassinW = 0;
      open.forEach(function (card) {
        var wt = association(clue, card.word);
        if (!wt) return;
        if (card.role === team) own.push({ word: card.word, weight: wt });
        else {
          risks.push({ word: card.word, role: card.role, weight: wt });
          if (card.role === "assassin") assassinW = Math.max(assassinW, wt);
          else if (card.role === opp) oppSum += wt;
          else neuSum += wt;
        }
      });
      if (!own.length) return;
      own.sort(function (a, b) { return b.weight - a.weight; });
      risks.sort(function (a, b) { return b.weight - a.weight; });
      if (assassinW >= 2) return; // veto: assassin too close
      var top = own.slice(0, 4);
      var ownSum = top.reduce(function (s, x) { return s + x.weight; }, 0);
      var strong = own.filter(function (x) { return x.weight >= 2.5; }).length;
      // Reward linking several own words; penalize opponent/neutral pull.
      var score = ownSum + 1.6 * Math.max(0, strong - 1) + 0.7 * Math.max(0, own.length - strong)
        - 2.4 * oppSum - 0.9 * neuSum - 6 * assassinW;
      // Suggested number: strong links, trimmed if a risk word outranks the weakest link.
      var count = Math.max(1, Math.min(strong || 1, 4));
      var weakest = own[Math.min(count, own.length) - 1].weight;
      if (risks.length && risks[0].weight >= weakest && count > 1) count -= 1;
      results.push({
        clue: clue, count: count, score: Math.round(score * 10) / 10,
        linked: own.slice(0, Math.max(count, Math.min(own.length, 4))),
        risks: risks.slice(0, 3)
      });
    });
    results.sort(function (a, b) { return b.score - a.score || b.count - a.count; });
    // Prefer multi-word links at the top when scores are close.
    return results.slice(0, limit);
  }

  // Guesser helper: rank unrevealed board words for a clue.
  function rankGuesses(cards, clue) {
    return cards.filter(function (c) { return !c.revealed; })
      .map(function (c) { return { word: c.word, weight: association(clue, c.word) }; })
      .sort(function (a, b) { return b.weight - a.weight || a.word.localeCompare(b.word); });
  }

  var api = {
    WORDS: WORDS, CLUE_COUNT: Object.keys(clueWords).length,
    createGame: createGame, suggestClues: suggestClues,
    rankGuesses: rankGuesses, association: association, hashSeed: hashSeed
  };
  root.WordAgents = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
