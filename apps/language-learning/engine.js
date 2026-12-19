// Language Learning engine: SM-2 spaced repetition + quiz helpers.
// Pure functions, no DOM — unit-tested in Node, used by app.js in browser.
(function (global) {
  "use strict";
  var DAY = 86400000;

  // SM-2: state {ef, reps, interval(days), due(ms)}; grade 0=Again 3=Hard 4=Good 5=Easy
  function newCard(now) { return { ef: 2.5, reps: 0, interval: 0, due: now || 0, lapses: 0 }; }
  function review(card, grade, now) {
    var c = { ef: card.ef, reps: card.reps, interval: card.interval, due: card.due, lapses: card.lapses || 0 };
    if (grade < 3) { c.reps = 0; c.interval = 0; c.lapses++; c.due = now + 10 * 60000; }
    else {
      if (c.reps === 0) c.interval = grade === 5 ? 3 : 1;
      else if (c.reps === 1) c.interval = grade === 3 ? 3 : 6;
      else c.interval = Math.max(1, Math.round(c.interval * c.ef * (grade === 3 ? 0.8 : grade === 5 ? 1.3 : 1)));
      c.reps++;
      c.due = now + c.interval * DAY;
    }
    c.ef = Math.max(1.3, c.ef + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
    return c;
  }
  function isDue(card, now) { return !card || card.due <= now; }
  function isKnown(card) { return !!card && card.reps >= 2 && card.interval >= 6; }

  // Build today's queue: due reviews first (oldest due first), then up to
  // newCap unseen words, in pack order (frequency/church priority).
  function buildQueue(words, states, now, newCap) {
    var due = [], fresh = [];
    words.forEach(function (w, i) {
      var s = states[i];
      if (!s) fresh.push(i);
      else if (s.due <= now) due.push(i);
    });
    due.sort(function (a, b) { return states[a].due - states[b].due; });
    return { queue: due.concat(fresh.slice(0, newCap)), dueCount: due.length, newCount: Math.min(newCap, fresh.length), unseen: fresh.length };
  }

  function shuffle(arr, rng) {
    var a = arr.slice(), r = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // Multiple choice: correct index + 3 distractors with distinct glosses.
  function choices(words, correctIdx, rng) {
    var seen = {}, pool = [];
    seen[words[correctIdx].g] = 1;
    shuffle(words.map(function (_, i) { return i; }), rng).forEach(function (i) {
      if (i !== correctIdx && !seen[words[i].g] && pool.length < 3) { seen[words[i].g] = 1; pool.push(i); }
    });
    return shuffle(pool.concat([correctIdx]), rng);
  }
  function streak(days, today) { // days: {yyyy-mm-dd:true}
    var n = 0, d = new Date(today + "T12:00:00");
    function key(x) { return x.toISOString().slice(0, 10); }
    if (!days[key(d)]) d = new Date(d - DAY);
    while (days[key(d)]) { n++; d = new Date(d - DAY); }
    return n;
  }
  var api = { DAY: DAY, newCard: newCard, review: review, isDue: isDue, isKnown: isKnown, buildQueue: buildQueue, shuffle: shuffle, choices: choices, streak: streak };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.LangEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
