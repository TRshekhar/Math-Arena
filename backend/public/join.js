/* Medhavega player page. Protocol: SOCKETS.md (player:join, player:rejoin, answer:submit and the events the server sends). */
(function () {
  'use strict';

  var NAME_PATTERN = /^(?=.{2,24}$)[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/; // letters, digits and single spaces between words
  var code = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '').toUpperCase();
  var teamParam = Number(new URLSearchParams(location.search).get('team'));
  var presetTeam = teamParam === 1 || teamParam === 2 ? teamParam : null;
  var TOKEN_KEY = 'bb:token:' + code;

  var $ = function (id) { return document.getElementById(id); };
  var VIEWS = ['join', 'wait', 'lobby', 'intro', 'countdown', 'question', 'result', 'test', 'testdone', 'ended', 'blocked'];
  var ARENA_VIEWS = ['question', 'result'];
  var REFRESH_VIEWS = ['lobby', 'intro', 'countdown', 'question', 'result']; // screens that show the floating Refresh button (the test screen has Refresh in its Quick tools)
  var scores = { 1: 0, 2: 0 };
  var board = []; // latest leaderboard rows
  var roster = { 1: [], 2: [] };
  var paused = false;
  var currentTick = null;
  var versus = function () { return info && info.type === 'versus'; };

  var info = null; // public contest info
  var socket = null;
  var me = null; // { id, name, team }
  var team = presetTeam;
  var offset = 0; // serverNow - Date.now()
  var question = null;
  var timerId = null;
  var inRoom = false; // true once the organiser has let this player in

  function show(name) {
    VIEWS.forEach(function (v) { $('view-' + v).hidden = v !== name; });
    var refreshButton = $('refresh-button');
    if (refreshButton) refreshButton.hidden = !inRoom || REFRESH_VIEWS.indexOf(name) === -1;
    var arena = ARENA_VIEWS.indexOf(name) !== -1;
    document.body.classList.toggle('arena', arena);
    document.body.classList.toggle('testing', name === 'test');
    $('arena-top').hidden = !arena;
    // A test contest has no teams: no team scores on top, only the clock.
    var teams = !info || info.type === 'versus';
    $('score-1').hidden = !teams;
    $('score-2').hidden = !teams;
    $('arena-top').classList.toggle('novs', !teams);
  }
  function blocked(title, text) {
    $('blocked-title').textContent = title;
    $('blocked-text').textContent = text;
    show('blocked');
  }
  function setAlert(text, extraClass) {
    var box = $('alert');
    box.textContent = text || '';
    box.className = 'alert' + (extraClass ? ' ' + extraClass : '');
    box.hidden = !text;
    if (text) box.scrollIntoView({ block: 'nearest' });
  }
  function teamName(n) {
    return info && info.teamNames && info.teamNames[n - 1] ? info.teamNames[n - 1] : 'Team ' + n;
  }
  function paintTeam(n) {
    document.body.classList.remove('team-1', 'team-2');
    var badge = $('team-badge');
    if (n && info && info.type === 'versus') {
      document.body.classList.add('team-' + n);
      badge.textContent = teamName(n);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }
  function now() { return Date.now() + offset; }
  function syncClock(serverNow) { if (typeof serverNow === 'number') offset = serverNow - Date.now(); }

  /* ---------- arena helpers ---------- */
  function scoreOf(v) { return v && typeof v === 'object' ? Number(v.score || 0) : Number(v || 0); }
  function readScores(teams) {
    if (!teams) return;
    if (Array.isArray(teams)) {
      teams.forEach(function (t, i) { scores[t.team || i + 1] = scoreOf(t); });
    } else {
      [1, 2].forEach(function (n) { if (teams[n] != null) scores[n] = scoreOf(teams[n]); });
    }
    paintScores();
  }
  function paintScores() {
    $('score-1-val').textContent = String(scores[1]);
    $('score-2-val').textContent = String(scores[2]);
    $('score-1-name').textContent = teamName(1);
    $('score-2-name').textContent = teamName(2);
  }
  function readRoster(payload) {
    var list = payload && (payload.participants || payload.players || payload.members);
    var teams = payload && payload.teams;
    var next = { 1: [], 2: [] };
    if (Array.isArray(list)) {
      list.forEach(function (p) { if (next[p.team]) next[p.team].push(p.name); });
    } else if (Array.isArray(teams)) {
      teams.forEach(function (t, i) { var n = t.team || i + 1; if (next[n]) next[n] = (t.members || []).map(function (m) { return m.name || m; }); });
    } else if (teams && typeof teams === 'object') {
      [1, 2].forEach(function (n) { var t = teams[n]; if (t && Array.isArray(t.members)) next[n] = t.members.map(function (m) { return m.name || m; }); });
    }
    if (next[1].length || next[2].length) roster = next;
  }
  function fillList(id, names) {
    var ul = $(id);
    ul.textContent = '';
    names.slice(0, 8).forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      if (me && n === me.name) li.className = 'me';
      ul.appendChild(li);
    });
    if (names.length > 8) { var more = document.createElement('li'); more.textContent = '+' + (names.length - 8); ul.appendChild(more); }
  }
  function showIntro() {
    $('intro-name-1').textContent = teamName(1);
    $('intro-name-2').textContent = teamName(2);
    fillList('intro-list-1', roster[1]);
    fillList('intro-list-2', roster[2]);
    show('intro');
  }
  function onStarted(payload) {
    syncClock(payload && payload.serverNow);
    readRoster(payload);
    if (versus()) showIntro();
  }
  var bubbleTimer = null;
  function bubble(text, teamNumber) {
    var el = $('q-bubble');
    el.textContent = text;
    el.className = 'bubble b' + teamNumber;
    el.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () { el.hidden = true; }, 3000);
  }
  function teamOfName(name) {
    if (me && name === me.name && team) return team;
    for (var n = 1; n <= 2; n++) if (roster[n].indexOf(name) !== -1) return n;
    return 0;
  }
  // The server may name fields differently; read what is there and skip what is not.
  function normalizeRows(rows) {
    return (rows || []).map(function (row, i) {
      var name = row.name || row.playerName || row.displayName || row.participantName || '';
      return {
        rank: row.rank != null ? row.rank : i + 1,
        name: name,
        team: row.team || teamOfName(name),
        score: row.score != null ? row.score : (row.points != null ? row.points : row.totalScore || 0),
        correct: row.correct != null ? row.correct : row.correctCount,
        wrong: row.wrong != null ? row.wrong : row.wrongCount
      };
    }).filter(function (row) { return row.name; });
  }
  function openBoard() {
    var box = $('board-rows');
    box.textContent = '';
    if (!board.length) {
      var empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'Scores appear after the first question ends.';
      box.appendChild(empty);
    }
    board.forEach(function (row, i) {
      var div = document.createElement('div');
      div.className = 'lb-row t' + (row.team || 0);
      var left = document.createElement('div');
      var name = document.createElement('div');
      name.className = 'lb-name';
      name.textContent = (row.rank != null ? row.rank : i + 1) + '. ' + row.name;
      left.appendChild(name);
      if (row.correct != null || row.wrong != null) {
        var meta = document.createElement('div');
        meta.className = 'lb-meta';
        meta.textContent = (row.correct || 0) + ' correct · ' + (row.wrong || 0) + ' wrong';
        left.appendChild(meta);
      }
      var score = document.createElement('div');
      score.className = 'lb-score';
      score.textContent = String(row.score);
      div.appendChild(left);
      div.appendChild(score);
      box.appendChild(div);
    });
    var dialog = $('board-dialog');
    if (dialog.showModal) { if (!dialog.open) dialog.showModal(); } else { dialog.setAttribute('open', ''); }
  }
  $('score-1').addEventListener('click', openBoard);
  $('score-2').addEventListener('click', openBoard);
  $('board-close').addEventListener('click', function () { $('board-dialog').close(); });

  /* ---------- messages ---------- */
  var JOIN_ERRORS = {
    WRONG_PIN: 'That PIN is not right. Check it with the organiser.',
    NOT_FOUND: 'This contest is not open yet, or the code is wrong.',
    JOIN_CLOSED: 'The organiser has closed joining.',
    ENDED: 'This contest has already finished.',
    ALREADY_JOINED: 'You have already joined this contest.',
    ALREADY_PENDING: 'Your request is already waiting for the organiser.',
    BUSY: 'The server is busy. Try again in a moment.',
    VALIDATION: 'Check your name and PIN and try again.',
    TOO_MANY: 'Too many tries. Wait a few minutes and try again.'
  };
  var TEAM_FULL = 'Team full. This team has no room left.';

  function isFull(error) {
    return error && (error.code === 'FULL' || error.code === 'TEAM_FULL');
  }

  /* ---------- start ---------- */
  fetch('/api/public/contests/' + encodeURIComponent(code))
    .then(function (response) { return response.json().then(function (json) { return { ok: response.ok, json: json }; }); })
    .then(function (result) {
      if (!result.ok || !result.json.data) {
        blocked('Not open yet', 'This contest is not open, or the code is wrong. Ask the organiser.');
        return;
      }
      info = result.json.data;
      $('contest-title').textContent = info.title || 'Contest';
      paintScores();
      if (info.type === 'versus') {
        $('team1-name').textContent = teamName(1);
        $('team2-name').textContent = teamName(2);
        if (!presetTeam) $('team-choice').hidden = false;
        paintTeam(presetTeam);
        if (presetTeam) $('join-sub').textContent = 'You are joining ' + teamName(presetTeam) + '. Enter your name and the PIN.';
      }
      var token = readToken();
      if (token) return rejoin(token);
      if (info.joinOpen === false) return blocked('Joining is closed', 'The organiser is not letting new players in right now.');
      show('join');
    })
    .catch(function () { blocked('No connection', 'Could not reach the contest. Check your connection and reload.'); });

  function readToken() { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } }
  function saveToken(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { /* storage unavailable */ } }
  function clearToken() { try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* storage unavailable */ } }

  /* A random id kept in this browser so the organiser's reports can count different and returning players
     (names can repeat). It holds no personal data. If storage is blocked, no id is sent. */
  var DEVICE_KEY = 'bb_device_id';
  function deviceId() {
    try {
      var id = localStorage.getItem(DEVICE_KEY);
      if (id && /^[A-Za-z0-9_-]{8,64}$/.test(id)) return id;
      var bytes = new Uint8Array(16);
      (window.crypto || window.msCrypto).getRandomValues(bytes);
      id = '';
      for (var i = 0; i < bytes.length; i++) id += (bytes[i] % 36).toString(36);
      localStorage.setItem(DEVICE_KEY, id);
      return id;
    } catch (e) { return null; }
  }

  /* ---------- socket ---------- */
  function connect() {
    if (socket) return socket;
    socket = io();
    socket.on('join:approved', function (payload) {
      saveToken(payload.token);
      enter(payload.state);
    });
    socket.on('join:rejected', function (payload) {
      var reason = payload && payload.reason;
      $('join-button').disabled = false;
      if (reason === 'team_full') {
        show('join');
        setAlert(TEAM_FULL, 'team-full');
      } else if (reason === 'banned') {
        blocked('You cannot join', 'The organiser has blocked this name for this contest.');
      } else if (reason === 'invalid_name') {
        show('join');
        setAlert('Names can only use letters, numbers and spaces.');
      } else {
        show('join');
        setAlert('The organiser did not accept your request.');
      }
    });
    socket.on('kicked', function () { inRoom = false; clearToken(); blocked('You were removed', 'The organiser removed you from this contest.'); });
    socket.on('replaced', function () { blocked('Opened somewhere else', 'This contest is open on another tab or device. Use that one.'); });
    socket.on('team:changed', function (payload) { team = payload.team; if (me) me.team = team; paintTeam(team); $('lobby-team').textContent = payload.teamName || teamName(team); });
    socket.on('contest:started', onStarted);
    socket.on('test:state', function (payload) { startTest(payload && payload.test ? Object.assign({ serverNow: payload.serverNow }, payload.test) : payload); });
    socket.on('test:time', onTestTime);
    socket.on('test:locked', function (payload) { if (test && payload && payload.questionIndex != null) { test.locked[payload.questionIndex] = true; renderQuestionTest(); if (test.questions.every(function (q) { return test.locked[q.index]; })) { test.finished = true; showTestDone(); } } });
    socket.on('question:countdown', onCountdown);
    socket.on('question:show', onQuestion);
    socket.on('hand:state', function (payload) { applyHand(payload && payload.hand); });
    socket.on('contest:paused', function (payload) { setPaused(true, payload); });
    socket.on('contest:resumed', function (payload) { setPaused(false, payload); });
    socket.on('question:time', function (payload) {
      if (!question || payload.index !== question.index) return;
      syncClock(payload.serverNow);
      question.endsAt = payload.endsAt;
      question.limitSeconds = payload.limitSeconds;
    });
    socket.on('answer:locked', function (payload) {
      lockOptions();
      var mine = payload.reason === 'team_answered';
      var by = payload.by && (payload.by.name || payload.by);
      var picked = payload.answer != null ? payload.answer : payload.option;
      if (mine && picked != null) markTeamPick(String(picked));
      if (mine && by) bubble(by + (picked != null && String(picked).length < 3 ? ' picked ' + picked : ' answered'), team || 1);
      $('q-status').textContent = mine ? 'Your team has answered.' : 'The other team has answered.';
    });
    socket.on('question:result', onResult);
    socket.on('contest:ended', onEnded);
    socket.on('disconnect', function () { $('q-status').textContent = 'Connection lost. Trying again…'; });
    socket.on('connect', function () {
      var t = readToken();
      if (t && me) rejoin(t, true);
    });
    return socket;
  }

  function send(event, payload) {
    return new Promise(function (resolve, reject) {
      connect().timeout(10000).emit(event, payload, function (timedOut, reply) {
        if (timedOut) return reject({ code: 'TIMEOUT', message: 'The server did not answer.' });
        if (reply && reply.ok) return resolve(reply.data);
        reject((reply && reply.error) || { code: 'ERROR', message: 'Request failed.' });
      });
    });
  }

  /* ---------- refresh ---------- */
  // Re-syncs this page with the server: a new clock offset and a fresh snapshot of where the contest is.
  // If the connection is gone or the server does not answer, the page is reloaded (the saved token logs the player back in).
  var refreshBtn = $('refresh-button');
  var refreshing = false;
  var toolRefresh = $('tool-refresh');
  function setRefreshBusy(on) {
    refreshBtn.disabled = on;
    refreshBtn.classList.toggle('busy', on);
    if (toolRefresh) { toolRefresh.disabled = on; toolRefresh.classList.toggle('busy', on); }
  }
  function endRefresh() { refreshing = false; setRefreshBusy(false); }
  function doRefresh() {
    if (refreshing) return;
    var token = readToken();
    if (!token || !socket || !socket.connected) { location.reload(); return; }
    refreshing = true;
    setRefreshBusy(true);
    var minShown = new Promise(function (resolve) { setTimeout(resolve, 700); }); // so the tap visibly does something
    send('time:sync')
      .then(function (data) { syncClock(data.serverNow); return send('player:rejoin', { token: token }); })
      .then(function (data) {
        if (data && data.ended) { clearToken(); showEnded(data.resultsUrl, token); return; }
        enter(data.state);
      })
      .then(function () { return minShown; })
      .then(endRefresh, function () { location.reload(); });
  }
  refreshBtn.addEventListener('click', doRefresh);
  if (toolRefresh) toolRefresh.addEventListener('click', function () { closeDialog('tool-dialog'); doRefresh(); });

  function rejoin(token, quiet) {
    return send('player:rejoin', { token: token })
      .then(function (data) {
        if (data && data.ended) {
          var kept = token;
          clearToken();
          return showEnded(data.resultsUrl, kept);
        }
        enter(data.state);
      })
      .catch(function () {
        clearToken();
        if (!quiet) show(info && info.joinOpen === false ? 'blocked' : 'join');
      });
  }

  /* ---------- join form ---------- */
  var nameInput = $('name');
  var help = $('name-help');
  function checkName() {
    var value = nameInput.value;
    var good = NAME_PATTERN.test(value.trim());
    var touched = value.length > 0;
    nameInput.setAttribute('aria-invalid', touched && !good ? 'true' : 'false');
    help.className = 'help' + (touched && !good ? ' bad' : '');
    help.textContent = touched && !good
      ? (/[^A-Za-z0-9 ]/.test(value) ? 'Only letters, numbers and spaces are allowed.' : 'Use 2 to 24 characters, with single spaces between words.')
      : 'Letters, numbers and spaces, 2 to 24 characters.';
    return good;
  }
  nameInput.addEventListener('input', checkName);

  $('join-form').addEventListener('submit', function (event) {
    event.preventDefault();
    setAlert('');
    var chosen = team;
    if (info && info.type === 'versus' && !chosen) {
      var radio = document.querySelector('input[name="team"]:checked');
      chosen = radio ? Number(radio.value) : null;
      if (!chosen) return setAlert('Pick your team first.');
    }
    if (!checkName()) { nameInput.focus(); return; }
    var pin = $('pin').value.trim();
    if (!pin) { $('pin').focus(); return setAlert('Enter the PIN.'); }

    var name = nameInput.value.trim();
    $('join-button').disabled = true;
    team = chosen;
    paintTeam(team);

    var payload = { code: code, name: name, pin: pin };
    var device = deviceId();
    if (device) payload.deviceId = device;
    if (chosen) payload.team = chosen;

    // An older server may not know "team" yet. If it refuses the field, join without it.
    send('player:join', payload)
      .catch(function (error) {
        if (error && error.code === 'VALIDATION' && payload.team) {
          var retry = { code: code, name: name, pin: pin };
          if (device) retry.deviceId = device;
          return send('player:join', retry);
        }
        throw error;
      })
      .then(function () {
        me = me || { name: name, team: team };
        // With auto-approve the "approved" event can arrive before this reply is handled.
        if (!inRoom) show('wait');
      })
      .catch(function (error) {
        $('join-button').disabled = false;
        if (isFull(error)) return setAlert(TEAM_FULL, 'team-full');
        setAlert(JOIN_ERRORS[error && error.code] || (error && error.message) || 'Could not join. Try again.');
      });
  });

  $('leave-button').addEventListener('click', function () {
    send('player:leave').catch(function () {}).then(function () {
      clearToken();
      if (socket) socket.disconnect();
      socket = null;
      me = null;
      inRoom = false;
      show('join');
    });
  });

  /* ---------- approved: show where the contest is ---------- */
  function enter(state) {
    inRoom = true;
    state = state || {};
    if (state.me) me = state.me;
    armShield();
    if (me && me.team) { team = me.team; paintTeam(team); }
    $('lobby-name').textContent = (me && me.name) || 'Player';
    $('lobby-team').textContent = info && info.type === 'versus' && team ? teamName(team) : '';
    paintScores();
    readRoster(state);
    readScores(state.teams);
    if (state.result && Array.isArray(state.result.leaderboard)) board = normalizeRows(state.result.leaderboard);
    else if (Array.isArray(state.leaderboard)) board = normalizeRows(state.leaderboard);
    var phase = state.phase;
    var wasPaused = state.paused;
    applyHand(state.hand);
    if (state.test && phase !== 'ended') {
      startTest(Object.assign({ serverNow: state.serverNow }, state.test));
    } else if (phase === 'question' && state.question) {
      onQuestion(state.question, state.myAnswer, state.locked);
    } else if (state.result) {
      onResult(state.result);
    } else if (phase === 'countdown' && state.countdown) {
      onCountdown(state.countdown);
    } else if (phase === 'ended') {
      showEnded(state.resultsUrl, readToken());
    } else if (phase === 'started' && versus()) {
      showIntro();
    } else {
      show('lobby');
    }
    if (wasPaused) setPaused(true, wasPaused);
  }

  /* ---------- raise a hand (SOCKETS.md "Hand raise"): hand:raise { message? } / hand:lower, server sends hand:state ---------- */
  var handUp = false;
  var HAND_ERRORS = {
    TOO_FAST: 'Please wait a moment before raising your hand again.',
    KICKED: 'You were removed from this contest.',
    ENDED: 'The contest has ended.',
    VALIDATION: 'That message is not allowed.'
  };
  function applyHand(hand) {
    handUp = Boolean(hand && hand.state === 'raised');
    paintHand();
  }
  function paintHand() {
    $('hand-btn').classList.toggle('up', handUp);
    $('hand-btn').setAttribute('aria-pressed', handUp ? 'true' : 'false');
    $('hand-btn-lobby').textContent = handUp ? '✋ Hand raised' : '✋ Raise hand';
    $('hand-title').textContent = handUp ? 'Your hand is raised' : 'Raise your hand';
    $('hand-info').textContent = handUp ? 'The organiser has been told. Lower it if you no longer need help.' : 'The organiser will see your name and message.';
    $('hand-reasons').hidden = handUp;
    $('hand-message').hidden = handUp;
    $('hand-send').hidden = handUp;
    $('hand-lower').hidden = !handUp;
    $('tool-hand-label').textContent = handUp ? 'Hand raised (tap to change)' : 'Raise hand';
  }
  function openHand() {
    $('hand-error').hidden = true;
    paintHand();
    var d = $('hand-dialog');
    if (d.showModal) { if (!d.open) d.showModal(); } else { d.setAttribute('open', ''); }
  }
  function closeHand() { var d = $('hand-dialog'); if (d.close) d.close(); else d.removeAttribute('open'); }
  function handError(text) { $('hand-error').textContent = text; $('hand-error').hidden = false; }
  $('hand-btn').addEventListener('click', openHand);
  $('hand-btn-lobby').addEventListener('click', openHand);
  $('hand-close').addEventListener('click', closeHand);
  Array.prototype.forEach.call(document.querySelectorAll('#hand-reasons .chip-btn'), function (b) {
    b.addEventListener('click', function () {
      $('hand-message').value = b.dataset.reason;
      Array.prototype.forEach.call(document.querySelectorAll('#hand-reasons .chip-btn'), function (o) { o.classList.toggle('on', o === b); });
    });
  });
  $('hand-form').addEventListener('submit', function (event) {
    event.preventDefault();
    if (!socket) return;
    $('hand-send').disabled = true;
    socket.emit('hand:raise', { message: $('hand-message').value.trim() }, function (res) {
      $('hand-send').disabled = false;
      if (res && res.ok) { applyHand(res.data && res.data.hand || { state: 'raised' }); closeHand(); $('hand-message').value = ''; return; }
      handError(res && res.error ? (HAND_ERRORS[res.error.code] || res.error.message || 'Could not raise your hand.') : 'The organiser could not be reached.');
    });
  });
  $('hand-lower').addEventListener('click', function () {
    if (!socket) return;
    socket.emit('hand:lower', {}, function (res) { applyHand(res && res.ok && res.data && res.data.hand || { state: 'lowered' }); closeHand(); });
  });

  /* ---------- pause (SOCKETS.md: contest:paused / contest:resumed) ---------- */
  function setPaused(on, payload) {
    payload = payload || {};
    syncClock(payload.serverNow);
    if (test) {
      // Self-paced test: freeze the test clock and the open question's clock, then restart them.
      var heading = document.querySelector('#pause-banner h2');
      if (heading) heading.textContent = 'Test paused';
      if (on) { stopFocus(); frozenTotal = payload.totalRemainingMs != null ? payload.totalRemainingMs : payload.remainingMs != null ? payload.remainingMs : (test.totalEndsAt ? test.totalEndsAt - now() : 0); }
      paused = on;
      $('pause-banner').hidden = !on;
      document.body.classList.toggle('paused', on);
      if (!on) {
        frozenTotal = null;
        if (payload.totalEndsAt || payload.endsAt) test.totalEndsAt = payload.totalEndsAt || payload.endsAt;
        startFocus(test.current);
      }
      paintTestTimer();
      return;
    }
    paused = on;
    $('pause-banner').hidden = !on;
    document.body.classList.toggle('paused', on);
    if (on) {
      stopTimer();
      if (payload.remainingMs != null) {
        var secs = Math.ceil(payload.remainingMs / 1000);
        if (!$('view-question').hidden) $('q-timer').textContent = String(secs);
        if (!$('view-countdown').hidden) $('countdown-number').textContent = String(Math.max(1, secs));
      }
      return;
    }
    // Resumed: a running question restarts from its new end time. A countdown gets a fresh question:countdown.
    if (question && payload.endsAt) question.endsAt = payload.endsAt;
    if (!$('view-question').hidden && currentTick) {
      stopTimer();
      currentTick();
      timerId = setInterval(currentTick, 200);
    }
  }

  /* ---------- countdown ---------- */
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

  // Shows a countdown number with the bounce animation; the animation restarts only when the number changes.
  var lastNumber = null;
  function bounceNumber(n) {
    if (n === lastNumber) return;
    lastNumber = n;
    var el = $('countdown-number');
    el.textContent = String(n);
    el.classList.remove('count-bounce');
    void el.offsetWidth; // restart the animation
    el.classList.add('count-bounce');
  }

  function onCountdown(payload) {
    lastNumber = null;
    syncClock(payload.serverNow);
    stopTimer();
    $('countdown-question').textContent = payload.number ? 'Question ' + payload.number + (payload.total ? ' of ' + payload.total : '') : '';
    show('countdown');
    var startsAt = payload.startsAt;
    function tick() {
      var left = Math.max(0, Math.ceil((startsAt - now()) / 1000));
      bounceNumber(Math.max(1, left));
      if (left <= 0) stopTimer();
    }
    tick();
    timerId = setInterval(tick, 200);
  }

  /* ---------- question ---------- */
  function onQuestion(q, myAnswer, locked) {
    syncClock(q.serverNow);
    question = q;
    stopTimer();
    $('q-number').textContent = 'Question ' + q.number + (q.total ? ' of ' + q.total : '');
    $('q-text').textContent = q.text;
    $('q-status').textContent = '';
    $('q-bubble').hidden = true;
    var box = $('q-options');
    box.textContent = '';
    var form = $('q-text-form');
    var isText = !q.options;
    form.hidden = !isText;
    box.hidden = isText;
    if (isText) {
      $('q-answer').value = myAnswer || '';
      $('q-answer').disabled = Boolean(myAnswer || locked);
      form.querySelector('button').disabled = Boolean(myAnswer || locked);
    } else {
      var entries = Array.isArray(q.options)
        ? q.options.map(function (text, i) { return ['ABCD'.charAt(i), text]; })
        : Object.keys(q.options).map(function (key) { return [key, q.options[key]]; });
      entries.forEach(function (entry) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'option' + (myAnswer === entry[0] ? ' picked' : '');
        button.dataset.key = entry[0];
        var letter = document.createElement('span');
        letter.className = 'letter';
        letter.textContent = entry[0];
        var text = document.createElement('span');
        text.textContent = entry[1];
        button.appendChild(letter);
        button.appendChild(text);
        button.disabled = Boolean(myAnswer || locked);
        button.addEventListener('click', function () { submit(entry[0]); });
        box.appendChild(button);
      });
    }
    if (myAnswer) $('q-status').textContent = 'Answer locked in.';
    show('question');

    function tick() {
      var leftMs = Math.max(0, question.endsAt - now());
      var totalMs = (question.limitSeconds || 1) * 1000;
      $('q-timer').textContent = String(Math.ceil(leftMs / 1000));
      $('q-timer').classList.toggle('low', leftMs <= 5000 && leftMs > 0);
      $('q-bar').style.transform = 'scaleX(' + Math.max(0, Math.min(1, leftMs / totalMs)) + ')';
      if (leftMs <= 0) stopTimer();
    }
    currentTick = tick;
    tick();
    if (!paused) timerId = setInterval(tick, 200);
  }

  function markTeamPick(key) {
    Array.prototype.forEach.call($('q-options').children, function (b) { if (b.dataset.key === key) b.classList.add('locked-team'); });
  }

  function lockOptions() {
    Array.prototype.forEach.call($('q-options').children, function (b) { b.disabled = true; });
    $('q-answer').disabled = true;
    $('q-text-form').querySelector('button').disabled = true;
  }

  var ANSWER_ERRORS = {
    TIME_UP: 'Time is up.',
    ALREADY_ANSWERED: 'You have already answered.',
    LOCKED: 'Your team or the other team has already answered.',
    STALE: 'That question is over.',
    NO_QUESTION: 'There is no question right now.',
    PAUSED: 'The battle is paused.',
    KICKED: 'You were removed from this contest.'
  };

  function submit(answer) {
    if (!question) return;
    lockOptions();
    Array.prototype.forEach.call($('q-options').children, function (b) {
      if (b.dataset.key === answer) b.classList.add('picked');
    });
    $('q-status').textContent = 'Sending…';
    send('answer:submit', { questionIndex: question.index, answer: answer })
      .then(function () { $('q-status').textContent = 'Answer locked in.'; })
      .catch(function (error) {
        $('q-status').textContent = ANSWER_ERRORS[error && error.code] || (error && error.message) || 'Could not send your answer.';
      });
  }

  $('q-text-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var value = $('q-answer').value.trim();
    if (value) submit(value);
  });

  /* ---------- result ---------- */
  function onResult(r) {
    stopTimer();
    readScores(r.teams);
    if (Array.isArray(r.leaderboard)) board = normalizeRows(r.leaderboard);
    var verdict = $('r-verdict');
    if (r.wasCorrect) { verdict.textContent = 'Correct'; verdict.className = 'verdict good'; }
    else if (r.yourAnswer == null || r.yourAnswer === '') { verdict.textContent = 'No answer'; verdict.className = 'verdict bad'; }
    else { verdict.textContent = 'Wrong'; verdict.className = 'verdict bad'; }
    var right = r.correct ? (r.correct.text ? r.correct.answer + ' · ' + r.correct.text : r.correct.answer) : '';
    $('r-correct').textContent = right ? 'Right answer: ' + right : '';
    $('r-points').textContent = String(r.pointsGained != null ? r.pointsGained : 0);
    $('r-score').textContent = String(r.score != null ? r.score : 0);
    $('r-rank').textContent = r.rank != null ? String(r.rank) : '–';
    var board = $('r-board');
    board.textContent = '';
    (r.leaderboard || []).forEach(function (row) {
      var li = document.createElement('li');
      if (me && row.name === me.name) li.className = 'me';
      var left = document.createElement('span');
      left.textContent = (row.rank != null ? row.rank + '. ' : '') + row.name;
      var score = document.createElement('span');
      score.textContent = String(row.score);
      li.appendChild(left);
      li.appendChild(score);
      board.appendChild(li);
    });
    $('r-next').textContent = r.isLast ? 'That was the last question.' : (r.nextIn ? 'Next question in ' + r.nextIn + ' seconds…' : 'Waiting for the next question…');
    show('result');
  }


  /* ---------- self-paced test ----------
     Every contestant moves through the questions alone (BACKEND-CHANGES.md "Self-paced test").
     Events: test:state, test:time, test:locked from the server; test:focus, answer:submit, question:report, test:finish from here. */
  var test = null; // { timing, totalSeconds, questionSeconds, totalEndsAt, questions, answers, locked, later, left, current, finished }
  var testTick = null;
  var focusAt = 0; // when the open question's clock started running
  var focusBase = 0; // ms the open question had left at that moment
  var frozenTotal = null; // ms left on the test clock while paused

  function two(n) { return n < 10 ? '0' + n : String(n); }
  function mmss(ms) {
    var t = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return h ? h + ':' + two(m) + ':' + two(s) : two(m) + ':' + two(s);
  }
  function hasTotal() { return test && test.timing !== 'perQuestion'; }
  function hasPerQuestion() { return test && test.timing !== 'total'; }
  function laterKey() { return 'bb:later:' + code; }
  function readLater() { try { return JSON.parse(sessionStorage.getItem(laterKey()) || '{}'); } catch (e) { return {}; } }
  function saveLater() { try { sessionStorage.setItem(laterKey(), JSON.stringify(test.later)); } catch (e) { /* storage unavailable */ } }

  function questionLeft() {
    if (!hasPerQuestion()) return null;
    var i = test.current;
    if (paused) return test.left[i] != null ? test.left[i] : focusBase;
    return Math.max(0, focusBase - (Date.now() - focusAt));
  }
  function startFocus(i) {
    var base = test.left[i];
    if (base == null) base = (test.questionSeconds || 0) * 1000;
    focusBase = base;
    focusAt = Date.now();
  }
  function stopFocus() { if (test && hasPerQuestion()) test.left[test.current] = questionLeft(); }

  function answeredCount() {
    var n = 0;
    test.questions.forEach(function (q) { if (test.answers[q.index] != null && test.answers[q.index] !== '') n++; });
    return n;
  }

  function startTest(t, extra) {
    extra = extra || {};
    syncClock(t.serverNow);
    var answers = {};
    var given = extra.answers || t.answers || {};
    Object.keys(given).forEach(function (k) { answers[k] = given[k]; });
    var locked = {};
    (extra.locked || t.locked || []).forEach(function (i) { locked[i] = true; });
    var left = {};
    // remaining = { totalMs, questions: [ms | null per question] }; null means no per-question timer (SOCKETS.md section 12)
    var remaining = (t.remaining && t.remaining.questions) || {};
    Object.keys(remaining).forEach(function (k) { if (remaining[k] != null) left[k] = remaining[k]; });
    test = {
      timing: ['total', 'perQuestion', 'both'].indexOf(t.timing) !== -1 ? t.timing : 'total',
      totalSeconds: t.totalSeconds || null,
      questionSeconds: t.questionSeconds || null,
      totalEndsAt: t.totalEndsAt || null,
      questions: (t.questions || []).map(function (q, i) {
        var index = q.index != null ? q.index : i;
        return { index: index, number: q.number != null ? q.number : index + 1, id: q.id, type: q.type, text: q.text, options: q.options || null, category: q.category, difficulty: q.difficulty };
      }),
      answers: answers, locked: locked, later: readLater(), left: left, current: Math.min(Math.max(0, t.current || 0), Math.max(0, (t.questions || []).length - 1)), finished: Boolean(t.finished)
    };
    armShield();
    $('t-finish').hidden = false;
    if (test.finished) return showTestDone();
    show('test');
    renderQuestionTest();
    focusQuestion(test.current, true);
    startTestTicker();
  }

  function startTestTicker() {
    stopTestTicker();
    paintTestTimer();
    testTick = setInterval(onTestTick, 250);
  }
  function stopTestTicker() { if (testTick) { clearInterval(testTick); testTick = null; } }

  function onTestTick() {
    if (!test || paused) return;
    paintTestTimer();
    if (hasTotal() && test.totalEndsAt && test.totalEndsAt - now() <= 0) { lockAllTest('Time is up. The test is over.'); return; }
    if (hasPerQuestion() && !test.locked[test.current] && questionLeft() <= 0) {
      test.locked[test.current] = true;
      renderQuestionTest();
      paintMap();
      $('t-status').textContent = 'Time is up for this question.';
      moveToNextOpen();
    }
  }

  function paintTestTimer() {
    if (!test) return;
    var timer = $('t-timer'), sub = $('t-timer-sub'), bar = $('t-bar');
    if (hasTotal()) {
      var left = paused && frozenTotal !== null ? frozenTotal : (test.totalEndsAt ? test.totalEndsAt - now() : 0);
      timer.textContent = mmss(left);
      timer.classList.toggle('low', left <= 60000 && left > 0);
      var total = Math.max((test.totalSeconds || 0) * 1000, left, 1);
      bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, left / total)) + ')';
      if (test.timing === 'both') { sub.hidden = false; sub.textContent = 'This question: ' + Math.ceil(questionLeft() / 1000) + ' s'; } else { sub.hidden = true; }
    } else {
      var q = questionLeft();
      timer.textContent = String(Math.ceil(q / 1000));
      timer.classList.toggle('low', q <= 5000 && q > 0);
      bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, q / Math.max(1, (test.questionSeconds || 1) * 1000))) + ')';
      sub.hidden = true;
    }
  }

  // Locks everything: the test clock ran out. The server also ends the contest.
  function lockAllTest(message) {
    test.questions.forEach(function (q) { test.locked[q.index] = true; });
    stopTestTicker();
    renderQuestionTest();
    paintMap();
    $('t-status').textContent = message;
    $('t-finish').hidden = true;
  }

  function isLocked(i) { return Boolean(test && test.locked[i]); }

  // Opens question i; tells the server which one is open so a per-question clock runs only on it.
  function focusQuestion(i, first) {
    if (!test) return;
    if (!first) stopFocus();
    test.current = i;
    startFocus(i);
    if (!isLocked(i)) {
      send('test:focus', { questionIndex: i }).then(function (data) {
        if (!data || test.current !== i) return;
        if (hasPerQuestion() && data.remainingMs != null) { test.left[i] = data.remainingMs; startFocus(i); }
        if (data.totalEndsAt) test.totalEndsAt = data.totalEndsAt;
        if (data.locked) { test.locked[i] = true; renderQuestionTest(); paintMap(); }
      }).catch(function () { /* an older server does not know test:focus; the local clock keeps running */ });
    }
  }

  function goTo(i) {
    if (!test || i < 0 || i >= test.questions.length || i === test.current) return;
    saveTextIfNeeded();
    focusQuestion(i);
    renderQuestionTest();
    paintTestTimer();
  }
  function moveToNextOpen() {
    var n = test.questions.length;
    for (var step = 1; step < n; step++) {
      var i = (test.current + step) % n;
      if (!isLocked(i)) { setTimeout(function (target) { return function () { if (test && !paused) goTo(target); }; }(i), 1200); return; }
    }
  }

  function renderQuestionTest() {
    if (!test) return;
    var i = test.current;
    var q = test.questions[i];
    if (!q) return;
    var locked = isLocked(i);
    $('t-number').textContent = 'Question ' + q.number + ' of ' + test.questions.length;
    $('t-later-tag').hidden = !test.later[i];
    $('t-text').textContent = q.text;
    $('t-status').textContent = locked ? (test.finished ? 'Submitted.' : 'This question is locked.') : '';
    var box = $('t-options'), form = $('t-text-form');
    var isText = !q.options;
    box.hidden = isText;
    form.hidden = !isText;
    box.textContent = '';
    var mine = test.answers[i];
    if (isText) {
      $('t-answer').value = mine != null ? mine : '';
      $('t-answer').disabled = locked;
      form.querySelector('button').disabled = locked;
    } else {
      var entries = Array.isArray(q.options)
        ? q.options.map(function (text, n) { return ['ABCD'.charAt(n), text]; })
        : Object.keys(q.options).map(function (key) { return [key, q.options[key]]; });
      entries.forEach(function (entry) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'option' + (mine === entry[0] ? ' picked-test' : '');
        button.dataset.key = entry[0];
        var letter = document.createElement('span');
        letter.className = 'letter';
        letter.textContent = entry[0];
        var text = document.createElement('span');
        text.textContent = entry[1];
        button.appendChild(letter);
        button.appendChild(text);
        button.disabled = locked;
        button.addEventListener('click', function () { chooseTest(entry[0]); });
        box.appendChild(button);
      });
    }
    $('t-prev').disabled = i <= 0;
    $('t-next').disabled = i >= test.questions.length - 1;
    $('tool-later-label').textContent = test.later[i] ? 'Remove from See later' : 'See later';
    $('tool-later').classList.toggle('on', Boolean(test.later[i]));
    paintMap();
  }

  var ANSWER_ERRORS_TEST = {
    TIME_UP: 'Time is up for this question.',
    LOCKED: 'This question is locked.',
    STALE: 'That question is closed.',
    PAUSED: 'The test is paused.',
    FINISHED: 'You have already finished the test.',
    KICKED: 'You were removed from this contest.'
  };

  function sendAnswer(i, answer, previous) {
    $('t-status').textContent = 'Saving…';
    send('answer:submit', { questionIndex: i, answer: answer })
      .then(function () { if (test && test.current === i) $('t-status').textContent = 'Answer saved.'; paintMap(); })
      .catch(function (error) {
        if (!test) return;
        test.answers[i] = previous;
        if (error && (error.code === 'TIME_UP' || error.code === 'LOCKED')) test.locked[i] = true;
        if (test.current === i) { renderQuestionTest(); $('t-status').textContent = ANSWER_ERRORS_TEST[error && error.code] || (error && error.message) || 'Could not save your answer.'; }
      });
  }
  function chooseTest(key) {
    var i = test.current;
    if (isLocked(i) || test.answers[i] === key) return;
    var previous = test.answers[i];
    test.answers[i] = key;
    renderQuestionTest();
    sendAnswer(i, key, previous);
  }
  function saveTextIfNeeded() {
    if (!test || $('t-text-form').hidden) return;
    var i = test.current;
    var value = $('t-answer').value.trim();
    if (value && value !== test.answers[i] && !isLocked(i)) {
      var previous = test.answers[i];
      test.answers[i] = value;
      sendAnswer(i, value, previous);
    }
  }
  $('t-text-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var value = $('t-answer').value.trim();
    if (!value) { $('t-status').textContent = 'Type an answer first.'; return; }
    var i = test.current;
    if (isLocked(i)) return;
    var previous = test.answers[i];
    test.answers[i] = value;
    paintMap();
    sendAnswer(i, value, previous);
  });
  $('t-prev').addEventListener('click', function () { goTo(test.current - 1); });
  $('t-next').addEventListener('click', function () { goTo(test.current + 1); });

  /* mini map */
  function paintMap() {
    if (!test) return;
    var done = answeredCount();
    var total = test.questions.length;
    $('map-count').textContent = done + '/' + total;
    $('map-fill').style.width = (total ? Math.round(done / total * 100) : 0) + '%';
  }
  function openMap() {
    var grid = $('map-grid');
    grid.textContent = '';
    var done = answeredCount();
    var later = 0;
    test.questions.forEach(function (q) {
      var i = q.index;
      var answered = test.answers[i] != null && test.answers[i] !== '';
      if (test.later[i]) later++;
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.setAttribute('role', 'listitem');
      cell.className = 'map-cell' + (answered ? ' answered' : '') + (test.later[i] ? ' later' : '') + (i === test.current ? ' now' : '') + (isLocked(i) ? ' locked' : '');
      cell.textContent = String(q.number);
      cell.setAttribute('aria-label', 'Question ' + q.number + ', ' + (answered ? 'answered' : 'not answered') + (test.later[i] ? ', see later' : ''));
      cell.addEventListener('click', function () { $('map-dialog').close(); goTo(i); });
      grid.appendChild(cell);
    });
    $('map-summary').textContent = done + ' answered · ' + (test.questions.length - done) + ' not answered' + (later ? ' · ' + later + ' to see later' : '');
    openDialog('map-dialog');
  }
  function openDialog(id) { var d = $(id); if (d.showModal) { if (!d.open) d.showModal(); } else { d.setAttribute('open', ''); } }
  function closeDialog(id) { var d = $(id); if (d.close) d.close(); else d.removeAttribute('open'); }
  $('map-btn').addEventListener('click', function () { if (test) openMap(); });
  $('map-close').addEventListener('click', function () { closeDialog('map-dialog'); });

  /* quick tools */
  $('tool-btn').addEventListener('click', function () { openDialog('tool-dialog'); });
  $('tool-close').addEventListener('click', function () { closeDialog('tool-dialog'); });
  $('tool-hand').addEventListener('click', function () { closeDialog('tool-dialog'); openHand(); });
  $('tool-later').addEventListener('click', function () {
    var i = test.current;
    if (test.later[i]) delete test.later[i]; else test.later[i] = true;
    saveLater();
    closeDialog('tool-dialog');
    renderQuestionTest();
  });
  $('tool-report').addEventListener('click', function () {
    closeDialog('tool-dialog');
    $('report-error').hidden = true;
    $('report-message').value = '';
    Array.prototype.forEach.call(document.querySelectorAll('#report-reasons .chip-btn'), function (o) { o.classList.remove('on'); });
    openDialog('report-dialog');
  });
  $('report-close').addEventListener('click', function () { closeDialog('report-dialog'); });
  Array.prototype.forEach.call(document.querySelectorAll('#report-reasons .chip-btn'), function (b) {
    b.addEventListener('click', function () {
      $('report-message').dataset.reason = b.dataset.reason;
      Array.prototype.forEach.call(document.querySelectorAll('#report-reasons .chip-btn'), function (o) { o.classList.toggle('on', o === b); });
    });
  });
  var REPORT_ERRORS = { ALREADY_REPORTED: 'You have already reported this question.', TOO_FAST: 'Please wait a moment before sending another report.', VALIDATION: 'That note is not allowed.', KICKED: 'You were removed from this contest.' };
  $('report-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var reason = $('report-message').dataset.reason || 'Something else';
    var message = $('report-message').value.trim();
    $('report-send').disabled = true;
    send('question:report', { questionIndex: test.current, reason: reason, message: message })
      .then(function () {
        closeDialog('report-dialog');
        $('report-message').dataset.reason = '';
        $('t-status').textContent = 'Thanks. The organiser has been told about this question.';
      })
      .catch(function (error) {
        $('report-error').textContent = error && error.code === 'TIMEOUT' ? 'Reporting is not available on this server yet.' : (REPORT_ERRORS[error && error.code] || (error && error.message) || 'Could not send the report.');
        $('report-error').hidden = false;
      })
      .then(function () { $('report-send').disabled = false; });
  });

  /* finish early */
  $('t-finish').addEventListener('click', function () {
    saveTextIfNeeded();
    var left = test.questions.length - answeredCount();
    $('finish-text').textContent = left ? 'You have not answered ' + left + ' question' + (left === 1 ? '' : 's') + '. You cannot change your answers after you finish.' : 'You have answered every question. You cannot change your answers after you finish.';
    $('finish-error').hidden = true;
    openDialog('finish-dialog');
  });
  $('finish-close').addEventListener('click', function () { closeDialog('finish-dialog'); });
  $('finish-yes').addEventListener('click', function () {
    $('finish-yes').disabled = true;
    send('test:finish', {})
      .then(function () { closeDialog('finish-dialog'); test.finished = true; showTestDone(); })
      .catch(function (error) {
        $('finish-error').textContent = error && error.code === 'TIMEOUT' ? 'The server did not confirm. Try again.' : (error && error.message) || 'Could not finish the test.';
        $('finish-error').hidden = false;
      })
      .then(function () { $('finish-yes').disabled = false; });
  });
  function showTestDone() {
    stopTestTicker();
    $('testdone-text').textContent = 'You answered ' + answeredCount() + ' of ' + test.questions.length + ' questions. The results appear when the test ends.';
    show('testdone');
  }

  /* ---------- screenshot deterrents ----------
     A web page cannot block the operating system from taking a screenshot (only a native app can).
     What this does: a faint watermark with the player's name (so a leaked picture can be traced), a cover while the page
     is out of focus, a cover and an emptied clipboard when PrintScreen or a snipping shortcut is pressed,
     and no copying, selecting, dragging, context menu or printing of the test. */
  var shieldArmed = false;
  var coverTimer = null;
  function cover(on) { $('blur-cover').hidden = !on; }
  function coverFor(ms) { cover(true); clearTimeout(coverTimer); coverTimer = setTimeout(function () { if (!document.hidden && document.hasFocus()) cover(false); }, ms); }
  function armShield() {
    if (shieldArmed || !info || info.type !== 'test') return;
    shieldArmed = true;
    document.body.classList.add('secure');
    var shield = $('shield');
    var label = (me && me.name) || 'player';
    for (var n = 0; n < 90; n++) { var span = document.createElement('span'); span.textContent = label; shield.appendChild(span); }
    shield.hidden = false;
    var guarded = function () { return document.body.classList.contains('secure') && (!$('view-test').hidden || !$('view-question').hidden); };
    document.addEventListener('visibilitychange', function () { if (!guarded()) return; if (document.hidden) cover(true); else if (document.hasFocus()) cover(false); });
    window.addEventListener('blur', function () { if (guarded()) cover(true); });
    window.addEventListener('focus', function () { cover(false); });
    document.addEventListener('keyup', function (e) {
      if (!guarded()) return;
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        coverFor(2500);
        try { navigator.clipboard.writeText(' ').catch(function () { /* clipboard not allowed */ }); } catch (err) { /* clipboard not available */ }
      }
    });
    document.addEventListener('keydown', function (e) {
      if (!guarded()) return;
      var key = String(e.key || '').toLowerCase();
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (key === 's' || key === '3' || key === '4' || key === '5')) coverFor(2500);
      if ((e.ctrlKey || e.metaKey) && (key === 'p' || key === 's' || key === 'c' || key === 'u')) e.preventDefault();
    });
    ['contextmenu', 'copy', 'cut', 'dragstart'].forEach(function (name) {
      document.addEventListener(name, function (e) { if (guarded()) e.preventDefault(); });
    });
    document.addEventListener('selectstart', function (e) { if (guarded() && !(e.target && e.target.tagName === 'INPUT')) e.preventDefault(); });
  }

  function onTestTime(payload) {
    if (!test || !payload) return;
    syncClock(payload.serverNow);
    if (payload.totalEndsAt != null) test.totalEndsAt = payload.totalEndsAt;
    if (payload.totalSeconds != null) test.totalSeconds = payload.totalSeconds;
    if (payload.questionSeconds != null) {
      var diff = (payload.questionSeconds - (test.questionSeconds || 0)) * 1000;
      test.questionSeconds = payload.questionSeconds;
      // A longer (or shorter) per-question time moves the time left on the open question by the same amount.
      if (hasPerQuestion() && diff) { focusBase = Math.max(0, focusBase + diff); }
    }
    if (paused && (payload.totalRemainingMs != null || payload.remainingMs != null)) frozenTotal = payload.totalRemainingMs != null ? payload.totalRemainingMs : payload.remainingMs;
    paintTestTimer();
  }

  /* ---------- end ---------- */
  // A test contest has its own result page (no winner or loser, personal analysis). The player token goes in the
  // URL fragment, which the browser never sends to a server. Other contests keep the normal results page.
  function resultsHref(resultsUrl, playerToken) {
    if (!resultsUrl || !info || info.type !== 'test') return resultsUrl;
    var resultsToken = String(resultsUrl).split('?')[0].split('/').filter(Boolean).pop();
    if (!resultsToken) return resultsUrl;
    return '/static/test-results.html#r=' + encodeURIComponent(resultsToken) + (playerToken ? '&p=' + encodeURIComponent(playerToken) : '');
  }
  function showEnded(resultsUrl, playerToken) {
    stopTimer();
    stopTestTicker();
    test = null;
    cover(false);
    var link = $('results-link');
    if (resultsUrl) {
      link.href = resultsHref(resultsUrl, playerToken || readToken());
      link.textContent = info && info.type === 'test' ? 'See my result' : 'See the results';
      link.hidden = false;
    } else { link.hidden = true; }
    show('ended');
  }
  function onEnded(payload) {
    var kept = readToken();
    clearToken();
    showEnded(payload && payload.resultsUrl, kept);
  }
})();
