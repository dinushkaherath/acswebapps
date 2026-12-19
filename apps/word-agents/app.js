// Word Agents UI
(function () {
  "use strict";
  var E = window.WordAgents;
  var $ = function (id) { return document.getElementById(id); };
  var game = null, turn = "red", over = false, spy = false, pack = null;
  var timerInt = null, timerLeft = 0;

  function parsePack(text) {
    var seen = {}, out = [];
    String(text || "").split(/[\n,;]+/).forEach(function (w) {
      w = w.trim().replace(/\s+/g, " ");
      if (!w) return;
      var k = w.toLowerCase();
      if (!seen[k]) { seen[k] = 1; out.push(w.replace(/\b\w/g, function (c) { return c.toUpperCase(); })); }
    });
    return out;
  }
  function remaining(team) {
    return game.cards.filter(function (c) { return c.role === team && !c.revealed; }).length;
  }
  function save() {
    try {
      localStorage.setItem("word-agents-v1", JSON.stringify({
        seed: game.seed, pack: pack, revealed: game.cards.map(function (c) { return c.revealed; }),
        turn: turn, over: over, spy: spy
      }));
    } catch (e) {}
  }
  function newGame(seed, keepPack) {
    if (!keepPack) pack = null;
    game = E.createGame(seed, pack);
    turn = game.starting; over = false;
    $("seed").value = game.seed.toUpperCase();
    $("helperTeam").value = turn;
    $("suggestions").innerHTML = ""; $("guessRanking").innerHTML = "";
    startTimer();
    render(); save();
  }
  function render() {
    $("score").innerHTML = '<span class="r">Red ' + remaining("red") + '</span> · <span class="b">Blue ' + remaining("blue") + "</span>";
    var banner = $("turnBanner");
    if (over) { banner.textContent = over; banner.className = "turn"; }
    else {
      banner.textContent = (turn === "red" ? "Red" : "Blue") + " team's turn" + (turn === game.starting ? " (started)" : "");
      banner.className = "turn " + turn;
    }
    var board = $("board"); board.innerHTML = "";
    game.cards.forEach(function (card, i) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "card"; b.textContent = card.word;
      if (card.revealed) { b.classList.add("revealed", card.role); b.disabled = true; }
      else if (spy) b.classList.add("key-" + card.role);
      b.setAttribute("aria-label", card.word + (card.revealed ? " revealed " + card.role : spy ? " key " + card.role : ""));
      b.addEventListener("click", function () { reveal(i); });
      board.appendChild(b);
    });
    $("spyToggle").setAttribute("aria-pressed", spy ? "true" : "false");
    $("spyToggle").textContent = spy ? "Hide key" : "Spymaster key";
  }
  function endGame(msg) { over = msg; stopTimer(); }
  function reveal(i) {
    if (over) return;
    var card = game.cards[i];
    if (card.revealed) return;
    card.revealed = true;
    var other = turn === "red" ? "blue" : "red";
    if (card.role === "assassin") endGame("💀 Assassin! " + cap(other) + " wins.");
    else if (remaining("red") === 0) endGame("🏆 Red wins!");
    else if (remaining("blue") === 0) endGame("🏆 Blue wins!");
    else if (card.role !== turn) { turn = other; $("helperTeam").value = turn; startTimer(); }
    render(); save();
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function startTimer() {
    stopTimer();
    if (!$("timerOn").checked || over) { $("timer").textContent = ""; return; }
    timerLeft = Math.max(1, Number($("timerMins").value) || 2) * 60;
    tick();
    timerInt = setInterval(function () {
      timerLeft--; tick();
      if (timerLeft <= 0) { stopTimer(); $("status").textContent = "Time! Turn passes."; passTurn(); }
    }, 1000);
  }
  function tick() {
    var m = Math.floor(timerLeft / 60), s = timerLeft % 60;
    $("timer").textContent = m + ":" + (s < 10 ? "0" : "") + s;
  }
  function stopTimer() { if (timerInt) clearInterval(timerInt); timerInt = null; }
  function passTurn() {
    if (over) return;
    turn = turn === "red" ? "blue" : "red";
    $("helperTeam").value = turn;
    startTimer(); render(); save();
  }

  $("newGame").addEventListener("click", function () { newGame("", true); });
  $("endTurn").addEventListener("click", passTurn);
  $("spyToggle").addEventListener("click", function () { spy = !spy; render(); save(); });
  $("applySeed").addEventListener("click", function () { newGame($("seed").value.trim().toLowerCase(), true); });
  $("copyLink").addEventListener("click", function () {
    var url = location.origin + location.pathname + "#code=" + encodeURIComponent(game.seed);
    if (pack) url += "&pack=" + encodeURIComponent(pack.join(","));
    function done() { $("status").textContent = "Share link copied: code " + game.seed.toUpperCase(); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { prompt("Copy this link:", url); });
    else prompt("Copy this link:", url);
  });
  $("applyPack").addEventListener("click", function () {
    var words = parsePack($("pack").value);
    if (words.length < 25) { $("packStatus").textContent = "Need at least 25 unique words (have " + words.length + ")."; return; }
    pack = words;
    $("packStatus").textContent = "Custom pack: " + words.length + " words.";
    newGame($("seed").value.trim().toLowerCase() || game.seed, true);
  });
  $("clearPack").addEventListener("click", function () {
    pack = null; $("pack").value = ""; $("packStatus").textContent = "Standard 400-word list.";
    newGame(game.seed, true);
  });
  $("timerOn").addEventListener("change", startTimer);
  $("timerMins").addEventListener("change", startTimer);

  $("suggest").addEventListener("click", function () {
    var team = $("helperTeam").value;
    var list = E.suggestClues(game.cards, team, 8);
    var ol = $("suggestions"); ol.innerHTML = "";
    if (!list.length) { ol.innerHTML = "<li>No safe clue found — try a 1-word clue for your strongest word.</li>"; return; }
    list.forEach(function (s) {
      var li = document.createElement("li");
      var risk = s.risks.length
        ? ' <span class="risk">risk: ' + s.risks.map(function (r) { return r.word + " (" + r.role + ")"; }).join(", ") + "</span>" : "";
      li.innerHTML = '<span class="clue"></span> <strong></strong> <span class="linked"></span>' + risk;
      li.querySelector(".clue").textContent = s.clue;
      li.querySelector("strong").textContent = s.count;
      li.querySelector(".linked").textContent = "→ " + s.linked.map(function (x) { return x.word; }).join(", ");
      ol.appendChild(li);
    });
  });
  $("rankGuesses").addEventListener("click", function () {
    var clue = $("guessClue").value.trim();
    var n = Math.max(1, Number($("guessNum").value) || 1);
    var ranked = E.rankGuesses(game.cards, clue).filter(function (r) { return r.weight > 0; });
    var ol = $("guessRanking"); ol.innerHTML = "";
    if (!clue || !ranked.length) { ol.innerHTML = "<li>No association found for that clue on this board.</li>"; return; }
    ranked.slice(0, Math.max(n + 2, 5)).forEach(function (r, i) {
      var li = document.createElement("li");
      li.textContent = r.word + (i < n ? "  ← guess" : "  (backup)");
      ol.appendChild(li);
    });
  });

  // Restore from share link, else saved game, else fresh.
  var hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (hash.get("pack")) { pack = parsePack(hash.get("pack")); if (pack.length < 25) pack = null; else $("pack").value = pack.join("\n"); }
  if (hash.get("code")) {
    newGame(hash.get("code").toLowerCase(), true);
  } else {
    var restored = false;
    try {
      var saved = JSON.parse(localStorage.getItem("word-agents-v1") || "null");
      if (saved && saved.seed) {
        pack = saved.pack && saved.pack.length >= 25 ? saved.pack : null;
        if (pack) $("pack").value = pack.join("\n");
        game = E.createGame(saved.seed, pack);
        (saved.revealed || []).forEach(function (r, i) { if (game.cards[i]) game.cards[i].revealed = !!r; });
        turn = saved.turn || game.starting; over = saved.over || false; spy = !!saved.spy;
        $("seed").value = game.seed.toUpperCase();
        $("helperTeam").value = turn;
        render(); restored = true;
      }
    } catch (e) {}
    if (!restored) newGame("", true);
  }
})();
