// ============================================================
//  ParenChecker  |  script.js
//  PDA simulation, real-time validation, step-by-step trace
// ============================================================

const PAIRS   = { ')': '(', ']': '[', '}': '{' };
const OPENERS = new Set(['(', '[', '{']);
const CLOSERS = new Set([')', ']', '}']);

// ── Core PDA algorithm ─────────────────────────────────────
function checkBalance(expr) {
  const stack = [];
  const steps = [];

  // Step 0: initialise (q_start → q_loop)
  steps.push({ index: -1, ch: 'ε', action: 'init', actionText: 'Initialise. Move q_start → q_loop. Push ⊥ marker.', stack: [] });

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];

    if (OPENERS.has(ch)) {
      stack.push(ch);
      steps.push({ index: i, ch, action: 'push', actionText: `Read "${ch}". Push onto stack.`, stack: [...stack] });

    } else if (CLOSERS.has(ch)) {
      const expected = PAIRS[ch];

      if (stack.length === 0) {
        steps.push({ index: i, ch, action: 'error', actionText: `Read "${ch}". Stack is ⊥ only — no match. REJECT.`, stack: [] });
        return { balanced: false, reason: `Closing "${ch}" at position ${i + 1} found with empty stack.`, steps };
      }

      const top = stack[stack.length - 1];
      if (top !== expected) {
        steps.push({ index: i, ch, action: 'error', actionText: `Read "${ch}". Top is "${top}" ≠ expected "${expected}". REJECT.`, stack: [...stack] });
        return { balanced: false, reason: `Mismatch at position ${i + 1}: "${ch}" cannot close "${top}".`, steps };
      }

      stack.pop();
      steps.push({ index: i, ch, action: 'pop', actionText: `Read "${ch}". Pop "${top}" — matched pair removed.`, stack: [...stack] });

    } else {
      steps.push({ index: i, ch, action: 'skip', actionText: `Read "${ch}". Not a bracket — skip.`, stack: [...stack] });
    }
  }

  if (stack.length > 0) {
    const unclosed = stack.join(' ');
    steps.push({ index: expr.length, ch: 'ε', action: 'error', actionText: `End of input. Stack has ${stack.length} unclosed: ${unclosed}. REJECT.`, stack: [...stack] });
    return { balanced: false, reason: `${stack.length} unclosed bracket(s) remain: ${unclosed}`, steps };
  }

  steps.push({ index: expr.length, ch: 'ε', action: 'done', actionText: 'End of input. Stack has only ⊥. Move q_loop → q_accept. ACCEPT.', stack: [] });
  return { balanced: true, reason: 'All brackets correctly matched and nested.', steps };
}

// ── DOM helpers ────────────────────────────────────────────
const $ = id => document.getElementById(id);
function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }
function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Real-time validation ───────────────────────────────────
let rtTimer = null;
$('expr-input').addEventListener('input', function () {
  clearTimeout(rtTimer);
  rtTimer = setTimeout(doRealTime, 80);
});

function doRealTime() {
  const val = $('expr-input').value;
  const dot  = $('rt-dot');
  const txt  = $('rt-text');
  const dep  = $('rt-depth');

  if (!val) {
    dot.className = 'rt-dot rt-idle';
    txt.textContent = 'Start typing to validate live...';
    dep.textContent = '';
    return;
  }

  // Quick in-progress stack trace
  const stack = [];
  let errorPos = -1;
  let errorMsg = '';

  for (let i = 0; i < val.length; i++) {
    const ch = val[i];
    if (OPENERS.has(ch)) {
      stack.push(ch);
    } else if (CLOSERS.has(ch)) {
      if (stack.length === 0) { errorPos = i; errorMsg = `"${ch}" at col ${i+1}: nothing to close`; break; }
      const top = stack[stack.length - 1];
      if (top !== PAIRS[ch]) { errorPos = i; errorMsg = `"${ch}" at col ${i+1}: mismatches "${top}"`; break; }
      stack.pop();
    }
  }

  const depth = stack.length;

  if (errorPos >= 0) {
    dot.className = 'rt-dot rt-error';
    txt.textContent = `Error: ${errorMsg}`;
    dep.textContent = '';
  } else if (depth === 0) {
    dot.className = 'rt-dot rt-ok';
    txt.textContent = 'Looks balanced so far';
    dep.textContent = '';
  } else {
    dot.className = 'rt-dot rt-warn';
    txt.textContent = `Open stack depth: ${depth}  (${stack.join(' ')} awaiting close)`;
    dep.textContent = '';
  }
}

// ── Simulation state ───────────────────────────────────────
let simSteps    = [];
let simIndex    = 0;
let simExpr     = '';
let simTimer    = null;
let simPlaying  = false;

function pdaStateFor(step) {
  if (step.action === 'init')  return 'qstart';
  if (step.action === 'done')  return 'qaccept';
  if (step.action === 'error') return 'qreject';
  return 'qloop';
}

function initSim(steps, expr) {
  simSteps   = steps;
  simIndex   = 0;
  simExpr    = expr;
  simPlaying = false;
  show($('sim-section'));
  renderSim();
}

function renderSim() {
  const step = simSteps[simIndex];
  const state = pdaStateFor(step);

  // ── Highlight active PDA state ──────────────────────────
  ['qstart', 'qloop', 'qaccept', 'qreject'].forEach(s => {
    $('state-' + s).classList.toggle('sim-state-active', s === state);
  });

  // ── Visited states badge row ────────────────────────────
  const visited = new Set();
  for (let i = 0; i <= simIndex; i++) visited.add(pdaStateFor(simSteps[i]));
  const badgeEl = $('sim-visited-row');
  badgeEl.innerHTML = 'Visited: ' + [...visited].map(s => {
    const cls = s === 'qaccept' ? 'vbadge-accept' : s === 'qreject' ? 'vbadge-reject' : 'vbadge-normal';
    const label = { qstart:'q<sub>start</sub>', qloop:'q<sub>loop</sub>', qaccept:'q<sub>accept</sub>', qreject:'q<sub>reject</sub>' }[s];
    return `<span class="vbadge ${cls}">${label}</span>`;
  }).join('');

  // ── Stack visual ────────────────────────────────────────
  const stackEl = $('sim-stack-visual');
  stackEl.innerHTML = '';

  // Show ⊥ marker + stack items top-to-bottom
  const displayStack = [...step.stack].reverse(); // top first
  displayStack.forEach((ch, i) => {
    const cell = document.createElement('div');
    const isTop = i === 0;
    cell.className = 'sv-cell' + (isTop ? ' sv-top' : '');
    cell.innerHTML = `<span class="sv-sym">${escHtml(ch)}</span>${isTop ? '<span class="sv-tag">top</span>' : ''}`;
    stackEl.appendChild(cell);
  });

  // ⊥ always at bottom
  const bot = document.createElement('div');
  bot.className = 'sv-cell sv-bottom';
  bot.innerHTML = '<span class="sv-sym">⊥</span><span class="sv-tag">base</span>';
  stackEl.appendChild(bot);

  if (step.stack.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'sv-empty';
    empty.textContent = 'empty';
    stackEl.insertBefore(empty, bot);
  }

  // ── Input ribbon ────────────────────────────────────────
  const ribbonEl = $('sim-input-ribbon');
  ribbonEl.innerHTML = '';
  if (simExpr) {
    [...simExpr].forEach((ch, i) => {
      const sp = document.createElement('span');
      const isCurrent = i === step.index;
      const isPast    = i < step.index;
      sp.className = 'ir-char' + (isCurrent ? ' ir-current' : isPast ? ' ir-past' : '');
      sp.textContent = ch;
      ribbonEl.appendChild(sp);
    });
    if (step.index >= simExpr.length) {
      const end = document.createElement('span');
      end.className = 'ir-char ir-current';
      end.textContent = 'ε';
      ribbonEl.appendChild(end);
    }
  }

  // ── Step counter + action label ─────────────────────────
  $('sim-step-counter').textContent = `Step ${simIndex + 1} / ${simSteps.length}`;
  const actionLabel = $('sim-action-label');
  actionLabel.textContent = step.actionText;
  actionLabel.className = 'sim-action-label action-' + step.action;

  // ── Event log (cumulative, newest at top) ───────────────
  const logEl = $('sim-log');
  logEl.innerHTML = '';
  for (let i = simIndex; i >= 0; i--) {
    const s = simSteps[i];
    const entry = document.createElement('div');
    const cls = { push:'log-push', pop:'log-pop', skip:'log-skip', error:'log-error', done:'log-done', init:'log-init' }[s.action] || '';
    const prefix = { push:'PUSH', pop:'POP ', skip:'SKIP', error:'ERR!', done:'DONE', init:'INIT' }[s.action] || '    ';
    entry.className = 'log-entry ' + cls + (i === simIndex ? ' log-current' : '');
    entry.innerHTML = `<span class="log-step">${String(i + 1).padStart(2,'0')}</span><span class="log-prefix">${prefix}</span><span class="log-msg">${escHtml(s.actionText)}</span>`;
    logEl.appendChild(entry);
  }

  // ── Control button states ───────────────────────────────
  $('sim-btn-first').disabled = simIndex === 0;
  $('sim-btn-prev').disabled  = simIndex === 0;
  $('sim-btn-next').disabled  = simIndex === simSteps.length - 1;
  $('sim-btn-last').disabled  = simIndex === simSteps.length - 1;
  $('sim-btn-play').textContent = simPlaying ? '⏸' : '▶';
}

function simGo(index) {
  simIndex = Math.max(0, Math.min(index, simSteps.length - 1));
  renderSim();
}

function simPrev() { if (simIndex > 0) { simIndex--; renderSim(); } }
function simNext() { if (simIndex < simSteps.length - 1) { simIndex++; renderSim(); } }

function simTogglePlay() {
  simPlaying = !simPlaying;
  $('sim-btn-play').textContent = simPlaying ? '⏸' : '▶';
  if (simPlaying) advanceSim();
}

function advanceSim() {
  if (!simPlaying) return;
  if (simIndex >= simSteps.length - 1) { simPlaying = false; $('sim-btn-play').textContent = '▶'; return; }
  simIndex++;
  renderSim();
  setTimeout(advanceSim, 620);
}

// ── Render result ──────────────────────────────────────────
function renderResult(result) {
  const section = $('result-section');
  const display = $('result-display');
  show(section);
  display.className = 'result-display ' + (result.balanced ? 'balanced' : 'unbalanced');
  const cls  = result.balanced ? 'ok' : 'fail';
  const txt  = result.balanced ? 'BALANCED' : 'NOT BALANCED';
  display.innerHTML = `
    <div class="result-badge ${cls}">${txt}</div>
    <div class="result-reason">${escHtml(result.reason)}</div>`;
}

// ── Render trace table ─────────────────────────────────────
function renderTrace(steps) {
  const section = $('trace-section');
  const tbody   = $('trace-body');
  show(section);
  tbody.innerHTML = '';

  const totalBracket = steps.filter(s => s.action !== 'skip').length;
  const showSkips    = steps.length <= 40 || totalBracket <= 3;
  const displayed    = showSkips ? steps : steps.filter(s => s.action !== 'skip');

  displayed.forEach((step, idx) => {
    const tr = document.createElement('tr');
    const stackHtml = step.stack.length === 0
      ? `<span class="stack-empty">⊥ only</span>`
      : step.stack.map(c => `<span class="stack-item">${escHtml(c)}</span>`).join('');
    const cls = { push:'action-push', pop:'action-pop', skip:'action-skip', error:'action-error', done:'action-done', init:'action-done' }[step.action] || '';
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td class="char-cell">${escHtml(step.ch)}</td>
      <td class="${cls}">${escHtml(step.actionText)}</td>
      <td><div class="stack-cell">${stackHtml}</div></td>`;
    tbody.appendChild(tr);
  });

  if (!showSkips) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="4" style="color:var(--text-dim);font-size:0.72rem;text-align:center;padding:8px;">Non-bracket characters omitted for readability.</td>`;
    tbody.appendChild(tr);
  }
}

// ── Main run function ──────────────────────────────────────
function runCheck() {
  const input = $('expr-input').value;
  if (!input.trim()) { alert('Please enter an expression.'); return; }
  simPlaying = false;

  const result = checkBalance(input);
  renderResult(result);
  initSim(result.steps, input);
  renderTrace(result.steps);

  setTimeout(() => {
    $('result-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 50);
}

// ── Clear ──────────────────────────────────────────────────
function clearAll() {
  $('expr-input').value = '';
  simPlaying = false;
  hide($('result-section'));
  hide($('sim-section'));
  hide($('trace-section'));
  doRealTime();
  $('expr-input').focus();
}

// ── Load example ───────────────────────────────────────────
function loadExample(text) {
  $('expr-input').value = text;
  doRealTime();
  runCheck();
}

// ── Ctrl+Enter shortcut ────────────────────────────────────
$('expr-input').addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runCheck(); }
});
