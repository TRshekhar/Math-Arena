/* Final results page, served at /results/<signed token>. Data comes from GET /api/results/<token>. */
(() => {
  'use strict';

  const token = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '');
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const seconds = (ms) => (ms === null || ms === undefined ? '–' : `${(ms / 1000).toFixed(1)}s`);
  const percent = (v) => (v === null || v === undefined ? '–' : `${v}%`);

  function renderWinner(d) {
    const w = d.winner;
    if (!w) return;
    $('winner').hidden = false;
    if (w.type === 'draw') {
      $('winner-title').textContent = "🤝 It's a draw!";
      $('winner-sub').textContent = d.teams.map((t) => `${t.name} ${t.score}`).join('  –  ');
    } else {
      $('winner-title').textContent = `🏆 ${w.name} ${w.type === 'team' ? 'win' : 'wins'}!`;
      $('winner-sub').textContent = `${w.score} points`;
    }
    if (d.loser) {
      $('loser').hidden = false;
      $('loser').textContent = `😅 ${d.loser.name} (${d.loser.score} points): better luck next time!`;
    }
  }

  function renderTeams(d) {
    const box = $('teams');
    box.hidden = !d.teams;
    for (const t of d.teams || []) {
      const b = el('div', 'teambox');
      b.dataset.team = t.team;
      b.append(el('span', '', `${t.name} · ${t.players} player${t.players === 1 ? '' : 's'}`), el('b', '', String(t.score)));
      box.append(b);
    }
  }

  function renderAwards(d) {
    const box = $('awards');
    if (!d.awards.length) { $('awards-h').hidden = true; return; }
    for (const a of d.awards) {
      const card = el('div', 'award');
      card.append(el('div', 'emoji', a.emoji), el('div', 'atitle', a.title), el('div', 'aname', a.name), el('div', 'adetail', a.detail));
      box.append(card);
    }
  }

  function renderStandings(d) {
    const versus = d.contest.type === 'versus';
    $('th-team').hidden = !versus;
    const body = $('standings');
    for (const s of d.standings) {
      const tr = el('tr');
      tr.append(el('td', '', String(s.rank)), el('td', '', s.name));
      if (versus) tr.append(el('td', '', d.teams ? d.teams[s.team - 1].name : ''));
      tr.append(
        el('td', 'num', String(s.score)),
        el('td', 'num', String(s.correct)),
        el('td', 'num', percent(s.accuracy)),
        el('td', 'num', seconds(s.avgMs)),
      );
      body.append(tr);
    }
  }

  async function load() {
    try {
      const res = await fetch(`/api/results/${encodeURIComponent(token)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error?.message || 'Could not load the results.');
      const d = body.data;
      document.title = `${d.contest.title} · Results`;
      $('subtitle').textContent = `${d.contest.title} · ${d.contest.askedQuestions} question${d.contest.askedQuestions === 1 ? '' : 's'}`;
      renderWinner(d);
      renderTeams(d);
      renderAwards(d);
      renderStandings(d);
      $('state').hidden = true;
      $('content').hidden = false;
    } catch (err) {
      $('state').textContent = err.message;
    }
  }

  load();
})();
