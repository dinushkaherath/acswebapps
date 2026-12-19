(function () {
  "use strict";
  var E = window.LangEngine, DATA = window.LANG_DATA;
  var ORDER = ["el", "he", "ko", "zh", "es", "fr"];
  var TTS = { el: "el-GR", he: "he-IL", ko: "ko-KR", zh: "zh-CN", es: "es-ES", fr: "fr-FR" };
  var store = {
    get: function (k, d) { try { var v = JSON.parse(localStorage.getItem("lang-learn:" + k)); return v == null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("lang-learn:" + k, JSON.stringify(v)); } catch (e) {} }
  };
  var lang = store.get("lang", "el");
  var active = store.get("active", ["el", "es"]);
  var newCap = store.get("newCap", 10);
  var rate = store.get("rate", 0.85);
  var showTranslit = store.get("translit", true);
  var tab = "today";
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function todayKey() { return new Date().toISOString().slice(0, 10); }
  function states(code) { return store.get("srs:" + code, {}); }
  function saveStates(code, s) { store.set("srs:" + code, s); }
  function markDay() { var d = store.get("days", {}); d[todayKey()] = true; store.set("days", d); }

  function speak(text, code) {
    if (!("speechSynthesis" in window)) { $("ttsNote").textContent = "Text-to-speech isn't available in this browser."; return; }
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = TTS[code]; u.rate = rate;
    var v = speechSynthesis.getVoices().filter(function (x) { return x.lang && x.lang.toLowerCase().indexOf(TTS[code].slice(0, 2)) === 0; })[0];
    if (v) u.voice = v;
    else $("ttsNote").textContent = "No " + DATA[code].name + " voice on this device — audio may use a default voice or stay silent. Reading/transliteration still work.";
    speechSynthesis.speak(u);
  }
  if ("speechSynthesis" in window) speechSynthesis.getVoices();

  function knownCount(code) {
    var s = states(code); return DATA[code].words.filter(function (_, i) { return E.isKnown(s[i]); }).length;
  }
  function dueInfo(code) { return E.buildQueue(DATA[code].words, states(code), Date.now(), newCap); }

  function renderLangs() {
    $("langs").innerHTML = ORDER.map(function (c) {
      var d = dueInfo(c);
      return '<button data-lang="' + c + '" aria-pressed="' + (c === lang) + '">' + esc(DATA[c].name) +
        (active.indexOf(c) >= 0 ? " ●" : "") + ' <span class="muted">' + (d.dueCount + d.newCount) + "</span></button>";
    }).join("");
    Array.prototype.forEach.call($("langs").children, function (b) {
      b.onclick = function () { lang = b.dataset.lang; store.set("lang", lang); session = null; render(); };
    });
    var days = store.get("days", {});
    $("summary").textContent = "🔥 " + E.streak(days, todayKey()) + "-day streak · Active: " +
      active.map(function (c) { return DATA[c].name; }).join(" + ") +
      " · Known: " + ORDER.map(function (c) { return DATA[c].name + " " + knownCount(c); }).join(" · ");
  }

  // ---- Today / flashcards ----
  var session = null;
  function startSession() {
    var q = dueInfo(lang);
    session = { queue: q.queue.slice(), done: 0, total: q.queue.length, revealed: false };
    render();
  }
  function viewToday(el) {
    var d = DATA[lang], q = dueInfo(lang);
    if (!session) {
      el.innerHTML = '<div class="panel"><h2>Today — ' + esc(d.name) + "</h2>" +
        "<p>" + q.dueCount + " reviews due · " + q.newCount + " new words · " + q.unseen + " unseen in starter pack · " +
        knownCount(lang) + "/" + d.words.length + " known</p>" +
        '<div class="progress"><i style="width:' + Math.round(100 * knownCount(lang) / d.words.length) + '%"></i></div>' +
        "<p class=\"muted\">Recall first, then reveal. Small daily beats weekly marathon — one Bible language + one spoken language active (Settings).</p>" +
        '<button class="primary" id="startBtn"' + (q.queue.length ? "" : " disabled") + ">Start session (" + q.queue.length + ")</button>" +
        (q.queue.length ? "" : '<p class="muted">All caught up. Come back tomorrow, or read/listen in the other tabs.</p>') + "</div>";
      var b = $("startBtn"); if (b) b.onclick = startSession;
      return;
    }
    if (!session.queue.length) {
      el.innerHTML = '<div class="panel card"><div class="big">✓</div><p>Session done — ' + session.done + ' cards.</p>' +
        '<button class="primary" id="againBtn">Back</button></div>';
      $("againBtn").onclick = function () { session = null; render(); };
      return;
    }
    var idx = session.queue[0], w = d.words[idx], isNew = !states(lang)[idx];
    el.innerHTML = '<div class="panel card"><p class="muted">' + (session.done + 1) + " / " + session.total +
      (isNew ? " · new" : " · review") + ' · <span class="chip">' + esc(w.cat || "") + "</span></p>" +
      '<div class="big"' + (lang === "he" ? ' dir="rtl"' : "") + ">" + esc(w.w) + "</div>" +
      (showTranslit ? '<div class="translit">' + esc(w.t) + "</div>" : "") +
      '<div class="row" style="justify-content:center;margin-top:10px"><button id="sayBtn">🔊 Listen</button>' +
      (session.revealed ? "" : '<button class="primary" id="revealBtn">Show meaning</button>') + "</div>" +
      (session.revealed
        ? '<div class="gloss">' + esc(w.g) + '</div><div class="grades">' +
          [[0, "Again"], [3, "Hard"], [4, "Good"], [5, "Easy"]].map(function (g) {
            return '<button data-grade="' + g[0] + '">' + g[1] + "</button>";
          }).join("") + "</div>"
        : '<p class="muted">Say the meaning out loud first — retrieval is what makes it stick.</p>') +
      "</div>";
    $("sayBtn").onclick = function () { speak(w.w, lang); };
    var r = $("revealBtn"); if (r) r.onclick = function () { session.revealed = true; render(); };
    Array.prototype.forEach.call(el.querySelectorAll("[data-grade]"), function (b) {
      b.onclick = function () {
        var s = states(lang), grade = +b.dataset.grade;
        s[idx] = E.review(s[idx] || E.newCard(Date.now()), grade, Date.now());
        saveStates(lang, s); markDay();
        session.queue.shift();
        if (grade === 0) session.queue.push(idx); // relearn this session
        else session.done++;
        session.revealed = false; render();
      };
    });
  }

  // ---- Alphabet ----
  function viewAlphabet(el) {
    var d = DATA[lang];
    el.innerHTML = '<div class="panel"><h2>' + esc(d.name) + " alphabet</h2>" +
      '<p class="muted">Tap a letter to hear its example. Learn to read aloud without transliteration — that unlocks everything else.</p>' +
      '<div class="alpha">' + d.alphabet.map(function (a, i) {
        return '<button data-a="' + i + '"><span class="ch">' + esc(a.char) + "</span>" + esc(a.name) +
          '<br><span class="muted">' + esc(a.sound) + "</span></button>";
      }).join("") + '</div><div id="alphaDetail" style="margin-top:12px"></div>' +
      '<div class="row"><button class="primary" id="alphaQuizBtn">Quiz me</button></div><div id="alphaQuiz"></div></div>';
    Array.prototype.forEach.call(el.querySelectorAll("[data-a]"), function (b) {
      b.onclick = function () {
        var a = d.alphabet[+b.dataset.a];
        $("alphaDetail").innerHTML = '<span class="big">' + esc(a.char) + "</span> " + esc(a.name) + " — " + esc(a.sound) +
          (a.example ? '<br>Example: <b>' + esc(a.example) + "</b> (" + esc(a.exampleGloss || "") + ")" : "");
        if (a.example) speak(a.example, lang);
      };
    });
    $("alphaQuizBtn").onclick = function () {
      var i = Math.floor(Math.random() * d.alphabet.length), a = d.alphabet[i];
      var opts = E.shuffle(d.alphabet.map(function (_, j) { return j; })).filter(function (j) { return j !== i; }).slice(0, 3).concat([i]);
      opts = E.shuffle(opts);
      $("alphaQuiz").innerHTML = '<p>Which letter is <b>' + esc(a.name) + "</b> (" + esc(a.sound) + ')?</p><div class="choices">' +
        opts.map(function (j) { return '<button data-q="' + j + '">' + esc(d.alphabet[j].char) + "</button>"; }).join("") + "</div>";
      Array.prototype.forEach.call($("alphaQuiz").querySelectorAll("[data-q]"), function (b) {
        b.onclick = function () {
          b.className = +b.dataset.q === i ? "right" : "wrong"; markDay();
          if (+b.dataset.q === i) setTimeout(function () { $("alphaQuizBtn").click(); }, 700);
        };
      });
    };
  }

  // ---- Reading / phrases ----
  function viewReading(el) {
    var d = DATA[lang];
    var glossMap = {};
    d.words.forEach(function (w) { glossMap[w.w.toLowerCase()] = w; });
    el.innerHTML = '<div class="panel"><h2>Church-life reading — ' + esc(d.name) + "</h2>" +
      '<p class="muted">Tap a word for its gloss. Listen, then shadow: repeat along with the audio. Translation toggle keeps coverage high.</p>' +
      d.phrases.map(function (p, pi) {
        var tokens = p.text.split(/(\s+)/).map(function (tok) {
          if (!tok.trim()) return tok;
          var clean = tok.replace(/[.,;:!?¿¡"'()«»]/g, "");
          return '<button data-tok="' + esc(clean) + '">' + esc(tok) + "</button>";
        }).join("");
        return '<div class="phrase"><div class="text"' + (lang === "he" ? ' dir="rtl"' : "") + ">" + tokens + "</div>" +
          (showTranslit && p.t ? '<div class="translit">' + esc(p.t) + "</div>" : "") +
          '<div class="row"><button data-say="' + pi + '">🔊 Listen &amp; shadow</button>' +
          '<button data-tr="' + pi + '">Translation</button>' + (p.ref ? '<span class="chip">' + esc(p.ref) + "</span>" : "") + "</div>" +
          '<div class="muted" id="tr' + pi + '" hidden>' + esc(p.g) + "</div></div>";
      }).join("") + '<div id="tokGloss" class="muted" style="margin-top:10px"></div></div>';
    Array.prototype.forEach.call(el.querySelectorAll("[data-tok]"), function (b) {
      b.onclick = function () {
        var w = glossMap[b.dataset.tok.toLowerCase()];
        $("tokGloss").textContent = w ? w.w + " · " + w.t + " — " + w.g : b.dataset.tok + " — not in starter pack yet; use the line translation.";
        speak(b.dataset.tok, lang);
      };
    });
    Array.prototype.forEach.call(el.querySelectorAll("[data-say]"), function (b) {
      b.onclick = function () { speak(d.phrases[+b.dataset.say].text, lang); markDay(); };
    });
    Array.prototype.forEach.call(el.querySelectorAll("[data-tr]"), function (b) {
      b.onclick = function () { var t = $("tr" + b.dataset.tr); t.hidden = !t.hidden; };
    });
  }

  // ---- Listening quiz ----
  function viewListen(el) {
    var d = DATA[lang];
    el.innerHTML = '<div class="panel"><h2>Listening — ' + esc(d.name) + "</h2>" +
      '<p class="muted">Hear the word, choose the meaning. Uses your browser\'s voice for this language if available.</p>' +
      '<button class="primary" id="listenStart">▶ Hear a word</button><div id="listenQuiz"></div></div>';
    $("listenStart").onclick = function () {
      var i = Math.floor(Math.random() * d.words.length), w = d.words[i];
      speak(w.w, lang);
      var opts = E.choices(d.words, i);
      $("listenQuiz").innerHTML = '<div class="row" style="margin-top:10px"><button id="replay">🔊 Again</button></div><div class="choices">' +
        opts.map(function (j) { return '<button data-q="' + j + '">' + esc(d.words[j].g) + "</button>"; }).join("") + "</div>" +
        '<div id="listenAns" class="muted"></div>';
      $("replay").onclick = function () { speak(w.w, lang); };
      Array.prototype.forEach.call($("listenQuiz").querySelectorAll("[data-q]"), function (b) {
        b.onclick = function () {
          var ok = +b.dataset.q === i;
          b.className = ok ? "right" : "wrong"; markDay();
          $("listenAns").textContent = w.w + " · " + w.t + " — " + w.g;
          if (ok) setTimeout(function () { $("listenStart").click(); }, 900);
        };
      });
    };
  }

  // ---- Plan / settings ----
  function viewPlan(el) {
    el.innerHTML = '<div class="panel"><h2>Plan</h2>' +
      "<p><b>One Bible language + one spoken language active.</b> Phase 1: Greek + Spanish. Phase 2: Hebrew (+Greek reading) + Korean. Phase 3: Chinese. Phase 4: French (fast after Spanish). Swap the spoken slot for whoever you're actually around in church life.</p>" +
      "<p class=\"muted\">Daily: alphabet until fluent, 10 new words + reviews (SRS), one reading line listened + shadowed, one listening quiz round. ~15 min per active language.</p>" +
      "<h3>Settings</h3><p>Active languages:</p>" +
      ORDER.map(function (c) {
        return '<label class="chk"><input type="checkbox" data-active="' + c + '"' + (active.indexOf(c) >= 0 ? " checked" : "") + "> " + esc(DATA[c].name) + "</label>";
      }).join("") +
      '<label class="chk">New words/day <input type="number" id="newCap" min="1" max="30" value="' + newCap + '" style="width:5rem"></label>' +
      '<label class="chk"><input type="checkbox" id="translitChk"' + (showTranslit ? " checked" : "") + "> Show transliteration</label>" +
      '<label class="chk">Speech rate <input type="range" id="rate" min="0.5" max="1.1" step="0.05" value="' + rate + '"></label>' +
      '<p class="muted" id="ttsNote"></p></div>';
    Array.prototype.forEach.call(el.querySelectorAll("[data-active]"), function (b) {
      b.onchange = function () {
        active = ORDER.filter(function (c) { return el.querySelector('[data-active="' + c + '"]').checked; });
        store.set("active", active); renderLangs();
      };
    });
    $("newCap").onchange = function () { newCap = Math.max(1, Math.min(30, +this.value || 10)); store.set("newCap", newCap); renderLangs(); };
    $("translitChk").onchange = function () { showTranslit = this.checked; store.set("translit", showTranslit); };
    $("rate").onchange = function () { rate = +this.value; store.set("rate", rate); };
  }

  function render() {
    renderLangs();
    Array.prototype.forEach.call($("tabs").children, function (b) { b.setAttribute("aria-pressed", b.dataset.tab === tab); });
    var el = $("view");
    ({ today: viewToday, alphabet: viewAlphabet, reading: viewReading, listen: viewListen, plan: viewPlan })[tab](el);
  }
  Array.prototype.forEach.call($("tabs").children, function (b) {
    b.onclick = function () { tab = b.dataset.tab; render(); };
  });
  render();
})();
