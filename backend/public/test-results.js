/*
  Result page for a contestant of a TEST contest. No winner or loser: your own numbers, what you are strong and
  weak at, and every question you missed with the correct answer.

  Opened from the join page as /static/test-results.html#r=<results token>&p=<player token>.
  Data:  GET /api/results/:token        (public results, already exists)
         GET /api/results/:token/me     (your own answers, needs the player token, see BACKEND-CHANGES.md)
  Contests that are not tests are sent on to /results/:token (the existing page).

  The analysis is plain statistics (no trained model): accuracy per topic is pulled towards your overall accuracy
  when you answered few questions in that topic, so one lucky answer does not count as mastery.
*/
(function () {
  'use strict';

  var STRONG_AT = 0.7, WEAK_BELOW = 0.5, MIN_Q = 2, PRIOR = 2;
  var params = new URLSearchParams((location.hash || '').replace(/^#/, '') || location.search);
  var resultsToken = params.get('r') || params.get('t') || '';
  var playerToken = params.get('p') || '';

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function blank(v) { return v === undefined || v === null || String(v).trim() === ''; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function seconds(ms) { return (ms / 1000).toFixed(1) + 's'; }

  function fail(message) {
    $('loading').hidden = true;
    var e = $('error');
    e.textContent = message;
    e.hidden = false;
  }

  function getJson(url, headers) {
    return fetch(url, { headers: headers || {} }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, status: res.status, data: body && body.data !== undefined ? body.data : body }; });
    });
  }

  /* ---------- the analysis ---------- */

  function answerText(answer, q) {
    if (blank(answer)) return '';
    var key = String(answer).trim();
    var o = q && q.options;
    if (o && !Array.isArray(o) && o[key.toUpperCase()] !== undefined) return key.toUpperCase() + '. ' + o[key.toUpperCase()];
    return key;
  }
  function levelOf(n, mastery) { return n < MIN_Q ? 'unknown' : mastery >= STRONG_AT ? 'strong' : mastery < WEAK_BELOW ? 'weak' : 'average'; }
  function confidenceOf(n) { return n >= 4 ? 'high' : n >= 3 ? 'medium' : 'low'; }

  function analyse(questions) {
    var given = questions.filter(function (q) { return !blank(q.answer); });
    var correct = given.filter(function (q) { return q.correct; }).length;
    var overall = given.length ? correct / given.length : 0.5;
    var topics = {}, order = [];
    var levels = { easy: { n: 0, c: 0 }, medium: { n: 0, c: 0 }, hard: { n: 0, c: 0 } };
    var ratioSum = 0, ratioN = 0, rushed = 0, tookLong = 0, easyMisses = 0;
    var review = [];

    questions.forEach(function (q) {
      var topic = (q.category || '').trim() || 'General';
      var diff = levels[q.difficulty] ? q.difficulty : 'medium';
      var has = !blank(q.answer);
      if (has) {
        if (!topics[topic]) { topics[topic] = { name: topic, n: 0, c: 0 }; order.push(topic); }
        topics[topic].n += 1;
        if (q.correct) topics[topic].c += 1;
        levels[diff].n += 1;
        if (q.correct) levels[diff].c += 1;
        var limit = (q.timeLimitSeconds || 0) * 1000;
        var ratio = limit > 0 && q.timeMs != null ? Math.min(2, q.timeMs / limit) : null;
        if (ratio !== null) { ratioSum += ratio; ratioN += 1; }
        if (!q.correct) {
          if (ratio !== null && ratio < 0.3) rushed += 1;
          if (ratio !== null && ratio > 0.8) tookLong += 1;
          if (diff === 'easy') easyMisses += 1;
        }
      }
      if (!has || !q.correct) {
        review.push({ position: q.position, text: q.text, topic: topic, difficulty: diff, given: has ? answerText(q.answer, q) : '', right: answerText(q.correctAnswer, q), groupPct: q.groupCorrectPct, ms: q.timeMs });
      }
    });

    var cats = order.map(function (name) {
      var t = topics[name];
      var mastery = (t.c + PRIOR * overall) / (t.n + PRIOR);
      return { name: name, n: t.n, c: t.c, mastery: mastery, level: levelOf(t.n, mastery), confidence: confidenceOf(t.n) };
    }).sort(function (a, b) { return b.mastery - a.mastery; });
    var strong = cats.filter(function (t) { return t.level === 'strong'; });
    var weak = cats.filter(function (t) { return t.level === 'weak'; }).sort(function (a, b) { return b.n * (1 - b.mastery) - a.n * (1 - a.mastery); });

    var avg = ratioN ? ratioSum / ratioN : null;
    var wrongGiven = given.length - correct;
    var tips = [];
    if (strong[0]) tips.push('Your strongest topic is ' + strong[0].name + ' (' + strong[0].c + ' of ' + strong[0].n + ' right).');
    if (weak[0]) tips.push('Start with ' + weak[0].name + ': only ' + weak[0].c + ' of ' + weak[0].n + ' right.');
    if (rushed >= 2 && rushed * 2 >= wrongGiven) tips.push(rushed + ' of ' + wrongGiven + ' wrong answers came in under a third of the time allowed. Slowing down should help.');
    if (tookLong >= 2 && tookLong * 2 >= wrongGiven) tips.push(tookLong + ' of ' + wrongGiven + ' wrong answers took most of the time allowed. Those topics need more practice, not more time.');
    if (easyMisses >= 1) tips.push(plural(easyMisses, 'wrong answer was', 'wrong answers were') + ' on easy questions. Revise the basics.');
    if (questions.length - given.length > 0) tips.push(plural(questions.length - given.length, 'question was', 'questions were') + ' left unanswered.');
    if (given.length && correct === given.length && given.length === questions.length) tips.push('Every question was right. Try a harder set next.');

    return {
      total: questions.length, attempted: given.length, correct: correct, wrong: wrongGiven, unanswered: questions.length - given.length,
      accuracy: given.length ? Math.round((correct / given.length) * 100) : 0,
      cats: cats, strong: strong, weak: weak, levels: levels,
      speed: avg === null ? null : avg < 0.4 ? 'Fast: you finished questions well inside the time.' : avg > 0.75 ? 'Slow: you used most of the time on each question.' : 'Steady: you used a fair share of the time on each question.',
      tips: tips, review: review.sort(function (a, b) { return a.position - b.position; })
    };
  }

  /* ---------- drawing ---------- */

  function tile(label, value, sub) {
    var t = el('div', 'tile');
    add(t, el('p', 'label', label), el('span', 'num', value));
    if (sub) add(t, el('span', 'sub', sub));
    return t;
  }
  function bar(name, right, pct, tone, small) {
    var row = el('div', 'bar-row');
    var line = el('div', 'line');
    add(line, el('b', '', name), el('span', 'muted', right));
    var track = el('div', 'bar');
    var fill = el('span', tone);
    fill.style.width = Math.max(3, Math.round(pct * 100)) + '%';
    add(track, fill);
    add(row, line, track);
    if (small) add(row, el('span', 'muted small', small));
    return row;
  }
  var LEVEL_TEXT = { strong: 'Strong', average: 'Average', weak: 'Needs work', unknown: 'Too few answers' };
  var TONE = { strong: 'strong', average: '', weak: 'weak', unknown: 'neutral' };

  function drawAnalysis(root, a) {
    var tiles = el('div', 'tiles');
    add(tiles, tile('Correct', a.correct + ' of ' + a.total, a.attempted + ' answered'), tile('Accuracy', a.accuracy + '%', 'of answered questions'), tile('Wrong', String(a.wrong)), tile('Unanswered', String(a.unanswered)));
    add(root, tiles);

    var cols = el('div', 'cols');
    var topics = el('section', 'card');
    add(topics, el('h2', '', 'Strong and weak topics'));
    var sw = el('div', 'chips');
    a.strong.forEach(function (t) { add(sw, el('span', 'chip good', 'Strong · ' + t.name)); });
    a.weak.forEach(function (t) { add(sw, el('span', 'chip bad', 'Weak · ' + t.name)); });
    if (!sw.children.length) add(sw, el('span', 'muted small', 'No topic stands out yet. A topic needs at least ' + MIN_Q + ' answers to be rated.'));
    add(topics, sw);
    a.cats.forEach(function (t) { add(topics, bar(t.name, LEVEL_TEXT[t.level] + ' · ' + t.c + ' of ' + t.n + ' right', t.n ? t.c / t.n : 0, TONE[t.level], t.confidence + ' confidence')); });

    var how = el('section', 'card');
    add(how, el('h2', '', 'How you answered'));
    ['easy', 'medium', 'hard'].forEach(function (k) {
      var l = a.levels[k];
      if (l.n) add(how, bar(k.charAt(0).toUpperCase() + k.slice(1), l.c + ' of ' + l.n + ' right', l.c / l.n, 'neutral'));
    });
    if (a.speed) add(how, el('p', 'muted', a.speed));
    add(cols, topics, how);
    add(root, cols);

    if (a.tips.length) {
      var tips = el('section', 'card');
      add(tips, el('h2', '', 'What to work on'));
      var ul = el('ul', 'plain');
      a.tips.forEach(function (t) { add(ul, el('li', '', t)); });
      add(tips, ul);
      add(root, tips);
    }

    var rev = el('section', 'card');
    add(rev, el('h2', '', 'Questions to review'));
    if (!a.review.length) add(rev, el('p', 'muted', 'Nothing to review: every question was right.'));
    a.review.forEach(function (r) {
      var box = el('div', 'review');
      var chips = el('div', 'chips');
      add(chips, el('span', 'chip', 'Q' + r.position), el('span', 'chip', r.topic), el('span', 'chip', r.difficulty));
      if (typeof r.groupPct === 'number') add(chips, el('span', 'chip warn', Math.round(r.groupPct) + '% of the group got it right'));
      var grid = el('div', 'answers');
      var mine = el('div', 'ans mine');
      add(mine, el('b', '', 'Your answer'), document.createTextNode(r.given || 'Not answered'));
      var right = el('div', 'ans right');
      add(right, el('b', '', 'Correct answer'), document.createTextNode(r.right || 'Not available'));
      add(grid, mine, right);
      add(box, chips, el('p', 'q', r.text || 'Question ' + r.position), grid);
      add(rev, box);
    });
    add(root, rev);
  }

  function drawBoard(root, results, myId) {
    var rows = results.standings || [];
    if (!rows.length) return;
    var card = el('section', 'card');
    add(card, el('h2', '', 'How everyone did'));
    var wrap = el('div', 'scroll');
    var table = el('table', 'table');
    var head = el('tr');
    ['#', 'Name', 'Correct', 'Accuracy', 'Score'].forEach(function (h, i) { var th = el('th', i > 1 ? 'num' : '', h); add(head, th); });
    add(table, el('thead', '', '')).firstChild.appendChild(head);
    var body = el('tbody');
    rows.forEach(function (r) {
      var tr = el('tr', myId != null && r.participantId === myId ? 'me' : '');
      add(tr, el('td', '', String(r.rank)), el('td', '', r.name + (myId != null && r.participantId === myId ? ' (you)' : '')), el('td', 'num', r.correct + '/' + r.answered), el('td', 'num', r.accuracy + '%'), el('td', 'num', String(r.score)));
      add(body, tr);
    });
    add(table, body);
    add(wrap, table);
    add(card, wrap);
    var awards = results.awards || [];
    if (awards.length) {
      var chips = el('div', 'chips');
      awards.forEach(function (w) { add(chips, el('span', 'chip', (w.emoji ? w.emoji + ' ' : '') + w.title + ' · ' + w.name)); });
      add(card, chips);
    }
    add(root, card);
  }

  /* ---------- load ---------- */

  function run() {
    if (!resultsToken) return fail('This result link is incomplete. Open it again from the join page.');
    getJson('/api/results/' + encodeURIComponent(resultsToken)).then(function (res) {
      if (!res.ok || !res.data || !res.data.contest) return fail(res.status === 401 ? 'This result link has expired.' : 'The result could not be loaded.');
      var results = res.data;
      if (results.contest.type && results.contest.type !== 'test') { location.replace('/results/' + encodeURIComponent(resultsToken)); return; }
      $('title').textContent = results.contest.title || 'Your result';
      $('meta').textContent = plural(results.contest.totalQuestions || 0, 'question', 'questions');
      var content = $('content');

      var mePromise = playerToken
        ? getJson('/api/results/' + encodeURIComponent(resultsToken) + '/me', { Authorization: 'Bearer ' + playerToken }).catch(function () { return { ok: false }; })
        : Promise.resolve({ ok: false });
      return mePromise.then(function (me) {
        var myId = null;
        if (me.ok && me.data && Array.isArray(me.data.questions)) {
          myId = me.data.participant ? me.data.participant.id : null;
          if (me.data.participant) $('title').textContent = me.data.participant.name + ', here is your result';
          drawAnalysis(content, analyse(me.data.questions));
        } else {
          add(content, el('p', 'notice', 'Your detailed analysis is not available here. Open this page on the phone you used for the test, soon after it ended.'));
        }
        drawBoard(content, results, myId);
        add(content, el('p', 'muted small', 'The analysis is worked out from your answers with a statistical model. It is guidance, not a grade.'));
        $('loading').hidden = true;
        content.hidden = false;
      });
    }).catch(function () { fail('The result could not be loaded. Check your connection and refresh.'); });
  }
  run();
})();
