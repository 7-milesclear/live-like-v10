'use strict';
/*
 * Live like V10 — 루틴은 작은 것부터
 * 개인용 홈트 습관 앱 (웹앱 / PWA). 모든 기록은 이 기기의 localStorage에만 저장됩니다.
 */

const APP_VERSION = '1.0.0';
const STORE_KEY = 'v10.state.v1';
const DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일']; // 월요일 시작

/* ============================================================
 * 1. 기본 데이터
 * ============================================================ */

const EX = {
  pushup: {
    name: '푸시업', unit: 'reps', perRep: 2.5,
    cues: ['손은 어깨너비보다 살짝 넓게', '머리부터 발끝까지 일직선 유지', '가슴이 바닥 가까이 갈 때까지 내려가기', '팔꿈치는 몸통에서 45도 정도'],
  },
  squat: {
    name: '스쿼트', unit: 'reps', perRep: 2,
    cues: ['발은 어깨너비, 발끝은 살짝 바깥으로', '엉덩이를 뒤로 빼면서 앉기', '무릎은 발끝 방향으로', '허벅지가 바닥과 평행할 때까지'],
  },
  plank: {
    name: '플랭크', unit: 'sec', perRep: 1,
    cues: ['팔꿈치는 어깨 바로 아래', '엉덩이가 처지거나 솟지 않게', '배와 엉덩이에 힘 꽉', '숨은 참지 말고 천천히'],
  },
  birddog: {
    name: '버드독', unit: 'lr', perRep: 3,
    cues: ['네발 자세: 손은 어깨 아래, 무릎은 골반 아래', '반대쪽 팔과 다리를 동시에 쭉 뻗기', '허리가 꺾이지 않게 배에 힘', '1~2초 멈췄다가 천천히 돌아오기'],
  },
};
const ORDER = ['pushup', 'squat', 'plank', 'birddog'];

// 운동량 조정 제안 단위 / 설정 화면 조절 단위 / 범위
const SUGGEST_STEP = { pushup: 1, squat: 2, plank: 5, birddog: 1 };
const SETTING_STEP = { pushup: 1, squat: 1, plank: 5, birddog: 1 };
const MIN_TARGET = { pushup: 1, squat: 5, plank: 10, birddog: 2 };
const MAX_TARGET = { pushup: 100, squat: 200, plank: 600, birddog: 50 };

const MODES = {
  normal: { label: '기본 루틴', transition: 45, desc: '컨디션 괜찮은 날 하는 기본 루틴이야.' },
  short: { label: '축약 루틴', transition: 30, desc: '시간 없는 날: 세트 수와 휴식을 줄였어. 버드독은 빼고.' },
  min: { label: '최소 루틴', transition: 20, desc: '피곤한 날: 딱 3분. 시작했다는 게 중요해.' },
  single: { label: '단독 운동', transition: 0, desc: '' },
};

const CONDITIONS = {
  good: { label: '괜찮아', desc: '기본 루틴 · 15~20분', mode: 'normal' },
  busy: { label: '시간이 부족해', desc: '축약 루틴 · 7~10분', mode: 'short' },
  tired: { label: '너무 피곤해', desc: '최소 루틴 · 3~5분', mode: 'min' },
  sick: { label: '몸이 아파', desc: '통증·몸살이면 휴식', mode: null },
};

const FEEDBACK = { 1: '생각보다 여유로웠어', 2: '적당했어', 3: '조금 힘들었어', 4: '너무 힘들었어' };

const DEFAULT_NAGS = [
  '운동해야지. 헬스장 안 갈 거면 집에서라도 해라.',
  '열심히 살아야지. 너 우승팀 삼성팬 아니야?',
  '뱃살 빼야 된다 이제~ 군대에서 해놓은 근육은 다 까먹은 지 꽤 됐다.',
  '오늘 운동 아직 안 했네! 10분만 투자해 볼까?',
  '헬스장 못 가도 괜찮아. 집에서 시작하면 되지!',
  '3분이면 된다. 3분도 못 내면 그건 핑계지.',
  'V10은 하루아침에 안 된다. 오늘 한 세트부터.',
];

function defaultSettings() {
  return {
    weeklyGoal: 4,
    homeDays: [0, 2, 4], // 월·수·금
    sound: true,
    voice: true,
    exercises: {
      pushup: { target: 12, sets: 3, rest: 90 },
      squat: { target: 30, sets: 3, rest: 60 },
      plank: { target: 60, sets: 2, rest: 60 },
      birddog: { target: 8, sets: 2, rest: 45 },
    },
    nags: DEFAULT_NAGS.slice(),
  };
}

function freshState() {
  return { v: 1, settings: defaultSettings(), sessions: [], active: null, condition: null, dismissed: {}, prefs: { installTipHidden: false } };
}

/* ============================================================
 * 2. 유틸
 * ============================================================ */

const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function pad(n) { return String(n).padStart(2, '0'); }
function dkey(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseKey(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function monIdx(d) { return (d.getDay() + 6) % 7; }
function weekStart(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -monIdx(x)); }
function fmtDate(k) { const d = parseKey(k); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAY_NAMES[monIdx(d)]})`; }
function fmtMD(d) { return `${d.getMonth() + 1}/${d.getDate()}`; }
function fmtClock(sec) { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${pad(sec % 60)}`; }
function fmtDur(sec) { const m = Math.round(sec / 60); return m < 1 ? '1분 미만' : `${m}분`; }
function daysBetween(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 86400000); }

function unitWord(key) { return EX[key].unit === 'sec' ? '초' : '회'; }
function fmtTarget(key, t) {
  const u = EX[key].unit;
  return u === 'sec' ? `${t}초` : u === 'lr' ? `좌우 ${t}회` : `${t}회`;
}
function fmtItem(it) { return `${EX[it.key].name} ${fmtTarget(it.key, it.target)} × ${it.sets}`; }
function setsText(e) {
  if (e.unit === 'lr') return e.sets.map((x) => (x.done ? `${x.left}/${x.right}` : '–')).join(' · ') + ' (좌/우)';
  if (e.unit === 'sec') return e.sets.map((x) => (x.done ? `${x.sec}초` : '–')).join(' · ');
  return e.sets.map((x) => (x.done ? `${x.reps}` : '–')).join(' · ') + '회';
}
function modeName(s) {
  if (s.mode === 'single') return `${EX[s.plan ? s.plan[0].key : s.exercises[0].key].name} 단독`;
  return MODES[s.mode] ? MODES[s.mode].label : '홈트';
}

/* ============================================================
 * 3. 저장소
 * ============================================================ */

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? normalize(JSON.parse(raw)) : freshState();
  } catch (e) {
    console.warn('기록을 읽지 못했어요', e);
    return freshState();
  }
}

function normalize(s) {
  const f = freshState();
  if (!s || typeof s !== 'object') return f;
  const st = Object.assign({}, f, s);
  const ss = s.settings || {};
  st.settings = Object.assign({}, f.settings, ss);
  st.settings.exercises = {};
  for (const k of ORDER) st.settings.exercises[k] = Object.assign({}, f.settings.exercises[k], (ss.exercises || {})[k] || {});
  if (!Array.isArray(st.settings.homeDays)) st.settings.homeDays = f.settings.homeDays;
  if (!Array.isArray(st.settings.nags)) st.settings.nags = f.settings.nags;
  if (!Array.isArray(st.sessions)) st.sessions = [];
  st.dismissed = st.dismissed || {};
  st.prefs = Object.assign({}, f.prefs, s.prefs || {});
  return st;
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('저장 공간이 부족해서 저장하지 못했어'); }
}

/* ============================================================
 * 4. 계산 (통계 · 루틴 · 추천)
 * ============================================================ */

const isPractice = (s) => s.type === 'home' || s.type === 'gym';
function sessionsOn(k) { return state.sessions.filter((s) => s.date === k); }

function dayStatus(k) {
  const ss = sessionsOn(k);
  const home = ss.some((s) => s.type === 'home');
  const gym = ss.some((s) => s.type === 'gym');
  return { home, gym, did: home || gym, rest: ss.some((s) => s.type === 'rest') };
}

// 운동 실천일(하루 1번)과 운동 횟수(세션 수)를 따로 센다
function weekStats(start) {
  let days = 0, home = 0, gym = 0;
  for (let i = 0; i < 7; i++) {
    const ss = sessionsOn(dkey(addDays(start, i))).filter(isPractice);
    if (ss.length) days++;
    home += ss.filter((s) => s.type === 'home').length;
    gym += ss.filter((s) => s.type === 'gym').length;
  }
  const goal = state.settings.weeklyGoal;
  return { days, home, gym, total: home + gym, goal, rate: Math.min(1, days / goal), bonus: Math.max(0, days - goal) };
}

function daysSinceLastPractice() {
  const ks = state.sessions.filter(isPractice).map((s) => s.date).sort();
  if (!ks.length) return null;
  return daysBetween(ks[ks.length - 1], dkey());
}

function buildPlan(mode, key) {
  const ex = state.settings.exercises;
  const it = (k, o = {}) => ({
    key: k,
    target: o.target != null ? o.target : ex[k].target,
    sets: o.sets != null ? o.sets : ex[k].sets,
    rest: o.rest != null ? o.rest : ex[k].rest,
  });
  switch (mode) {
    case 'short':
      return [
        it('pushup', { sets: Math.min(2, ex.pushup.sets), rest: Math.min(60, ex.pushup.rest) }),
        it('squat', { sets: Math.min(2, ex.squat.sets), rest: Math.min(45, ex.squat.rest) }),
        it('plank', { sets: 1 }),
      ];
    case 'min':
      return [
        it('squat', { target: Math.min(15, ex.squat.target), sets: 1 }),
        it('plank', { target: Math.min(30, ex.plank.target), sets: 1 }),
        it('birddog', { target: Math.min(6, ex.birddog.target), sets: 1 }),
      ];
    case 'single':
      return [it(key)];
    default:
      return ORDER.map((k) => it(k));
  }
}

// 세트 사이엔 운동별 휴식, 다음 종목으로 넘어갈 땐 짧은 준비 휴식
function restAfter(plan, mode, ei, si) {
  const item = plan[ei];
  if (si < item.sets - 1) return item.rest;
  if (ei < plan.length - 1) return Math.min(item.rest, MODES[mode].transition);
  return 0;
}

function estimateSec(plan, mode) {
  let t = 0;
  plan.forEach((item, ei) => {
    const e = EX[item.key];
    const work = e.unit === 'sec' ? item.target + 3 : e.unit === 'lr' ? item.target * 2 * e.perRep : item.target * e.perRep;
    for (let si = 0; si < item.sets; si++) t += work + 5 + restAfter(plan, mode, ei, si);
  });
  return t;
}
function estLabel(plan, mode) { return `약 ${Math.max(1, Math.round(estimateSec(plan, mode) / 60))}분`; }

function metTarget(s, key) {
  const e = s.exercises.find((x) => x.key === key);
  if (!e) return null;
  return e.sets.every((st) => st.done && (e.unit === 'lr' ? st.left >= e.target && st.right >= e.target : e.unit === 'sec' ? st.sec >= e.target : st.reps >= e.target));
}

// 규칙 기반 운동량 조정 제안 (자동 변경 X, 제안만)
function getSuggestions() {
  const out = [];
  const ex = state.settings.exercises;
  const normals = state.sessions
    .filter((s) => s.type === 'home' && s.mode === 'normal' && s.status === 'completed')
    .sort((a, b) => b.endedAt - a.endedAt);
  for (const key of ORDER) {
    const cur = ex[key].target;
    const rel = normals.filter((s) => s.exercises.some((e) => e.key === key && e.target === cur));
    if (!rel.length) continue;
    const l2 = rel.slice(0, 2), l3 = rel.slice(0, 3);
    let dir = null, reason = '';
    if (l2.length === 2 && l2.every((s) => s.feedback === 4)) { dir = 'down'; reason = "최근 2번 연속 '너무 힘들었어'"; }
    else if (l2.length === 2 && l2.every((s) => metTarget(s, key) === false)) { dir = 'down'; reason = '최근 2번 연속 목표를 다 못 채웠어'; }
    else if (l3.length === 3 && l3.every((s) => s.feedback === 1) && l3.every((s) => metTarget(s, key))) { dir = 'up'; reason = "최근 3번 연속 목표 달성 + '여유로웠어'"; }
    if (!dir) continue;
    const next = dir === 'up' ? Math.min(MAX_TARGET[key], cur + SUGGEST_STEP[key]) : Math.max(MIN_TARGET[key], cur - SUGGEST_STEP[key]);
    if (next === cur) continue;
    const id = `${key}:${dir}:${rel[0].id}`;
    if (state.dismissed[id]) continue;
    out.push({ id, key, dir, cur, next, reason });
  }
  return out;
}

function nagForToday() {
  const n = state.settings.nags;
  if (!n.length) return null;
  let h = 0;
  for (const c of dkey()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return n[(h + ui.nagShift) % n.length];
}

function lastPainRecently() {
  const last = state.sessions.filter((s) => s.type === 'home').sort((a, b) => b.endedAt - a.endedAt)[0];
  return !!(last && last.pain && daysBetween(last.date, dkey()) <= 2);
}

/* ============================================================
 * 5. 화면 상태 & 렌더링
 * ============================================================ */

const ui = {
  tab: 'home', nagShift: 0, workoutMode: 'normal', openEx: {},
  statsWeek: 0, selDay: null, chartKey: 'pushup', chartSel: null,
  openRec: null, recLimit: 20, player: false, summary: null,
};

const isStandalone = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function render() {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
  const views = { home: viewHome, workout: viewWorkout, stats: viewStats, settings: viewSettings };
  $('#view').innerHTML = views[ui.tab]();
}

function head(eyebrow, title) {
  return `<header class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1></div>
    <div class="brand">Live like V10<small>루틴은 작은 것부터</small></div></header>`;
}

function weekStrip(start, clickable, selKey) {
  const today = dkey();
  let h = '<div class="week">';
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i), k = dkey(d), s = dayStatus(k);
    let cls = 'dot', inner = String(d.getDate()), label = '기록 없음';
    if (s.did) { cls += ' did' + (s.home && s.gym ? ' both' : s.gym ? ' gym' : ''); inner = '✓'; label = s.home && s.gym ? '홈트+헬스장' : s.gym ? '헬스장' : '홈트'; }
    else if (s.rest) { cls += ' rest'; inner = '–'; label = '휴식'; }
    else if (state.settings.homeDays.includes(i)) { cls += ' plan'; label = '홈트 예정일'; }
    const tag = clickable ? 'button' : 'div';
    const attrs = clickable ? `data-action="sel-day" data-key="${k}"` : '';
    h += `<${tag} class="day${k === today ? ' today' : ''}${selKey === k ? ' sel' : ''}" ${attrs} aria-label="${fmtDate(k)} ${label}">
      <span class="dname">${DAY_NAMES[i]}</span><span class="${cls}">${inner}</span></${tag}>`;
  }
  h += `</div><div class="week-legend">
    <span><i style="background:var(--blue)"></i>홈트</span>
    <span><i style="background:var(--teal)"></i>헬스장</span>
    <span><i style="border:1.5px dashed var(--line-strong)"></i>홈트 요일</span>
    <span><i style="background:rgba(255,255,255,.12)"></i>휴식</span></div>`;
  return h;
}

function goalBar(ws) {
  const pct = Math.round(ws.rate * 100);
  return `<div class="goal"><div class="goal-top"><b class="num">${ws.days} / ${ws.goal}일 실천</b>
    <span class="num">${pct}%${ws.bonus ? ` · <span class="bonus">+${ws.bonus}일 보너스</span>` : ''}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div></div>`;
}

function planChips(plan) { return `<div class="chips">${plan.map((it) => `<span class="chip">${fmtItem(it)}</span>`).join('')}</div>`; }

/* ---------- 홈 ---------- */
function viewHome() {
  const now = new Date(), today = dkey(now);
  const st = dayStatus(today);
  const todayPractice = sessionsOn(today).filter(isPractice);
  const isHomeDay = state.settings.homeDays.includes(monIdx(now));
  const ws = weekStats(weekStart(now));
  const title = st.did ? '오늘도 해냈다' : st.rest ? '오늘은 쉬어가는 날' : isHomeDay ? '오늘은 홈트 데이' : '오늘은 자유 운동일';
  let h = head(`${now.getMonth() + 1}월 ${now.getDate()}일 ${DAY_NAMES[monIdx(now)]}요일`, title);

  if (isIOS() && !isStandalone() && !state.prefs.installTipHidden) {
    h += `<div class="card" style="margin-bottom:12px"><p class="card-title" style="font-size:16px">홈 화면에 추가해서 앱처럼 써</p>
      <p class="card-sub">사파리 아래쪽 <b>공유 버튼</b> → <b>홈 화면에 추가</b>를 누르면 V10 아이콘이 생겨.</p>
      <button class="link" data-action="install-hide">알겠어</button></div>`;
  }

  if (state.active) {
    const a = state.active;
    const total = a.plan.reduce((n, x) => n + x.sets, 0);
    const done = a.results.reduce((n, r) => n + r.sets.filter(Boolean).length, 0);
    h += `<div class="card hero" style="margin-bottom:12px"><p class="card-title">하던 운동이 있어</p>
      <p class="card-sub">${esc(modeName(a))} · ${done}/${total}세트 진행</p>
      <div class="row" style="margin-top:14px"><button class="btn primary grow" data-action="resume">이어하기</button>
      <button class="btn ghost" data-action="quit-active">끝내기</button></div></div>`;
  }

  if (st.did) {
    const lines = todayPractice.map((s) => (s.type === 'gym' ? `헬스장 · ${s.minutes}분` : `${modeName(s)} · ${fmtDur(s.durationSec)}${s.status === 'partial' ? ' (부분 완료)' : ''}`));
    h += `<div class="card done"><p class="card-title">오늘 운동 완료 ✓</p>
      <p class="card-sub">${lines.map(esc).join('<br>')}</p>
      <p class="card-sub" style="margin-top:10px">이번 주 ${ws.days}/${ws.goal}일째. 더 하고 싶으면 아래에서 골라.</p></div>`;
  } else if (st.rest) {
    h += `<div class="card"><p class="card-title">휴식으로 기록했어</p>
      <p class="card-sub">푹 쉬고 내일 다시 가자. 마음 바뀌면 아래에서 바로 시작해도 돼.</p>
      <button class="link" data-action="undo-rest">휴식 기록 취소</button></div>`;
  } else {
    const gap = daysSinceLastPractice();
    const left = Math.max(0, ws.goal - ws.days);
    let sub = left ? `이번 주 ${ws.days}/${ws.goal}일. 목표까지 ${left}일 남았어.` : `이번 주 목표 ${ws.goal}일 달성! 오늘 하면 보너스야.`;
    if (gap != null && gap >= 3) sub = `벌써 ${gap}일째 쉬는 중. 다 무너진 거 아니야 — 3분짜리 최소 루틴으로 다시 시작하자.`;
    const nag = nagForToday();
    h += `<div class="card hero"><p class="card-title">${isHomeDay ? '오늘 홈트 할 차례야' : '오늘은 쉬어도 되는 날'}</p>
      <p class="card-sub">${sub}</p>
      ${lastPainRecently() ? '<p class="card-sub" style="color:var(--warn);margin-top:8px">지난 운동 때 통증이 있었지. 아직 아프면 오늘은 쉬어가자.</p>' : ''}
      ${nag ? `<p class="nag">“${esc(nag)}”${state.settings.nags.length > 1 ? '<button data-action="nag-next">다른 잔소리</button>' : ''}</p>` : ''}</div>`;
  }

  // 컨디션 체크 → 추천
  const cond = state.condition && state.condition.date === today ? state.condition.value : null;
  h += `<h2 class="section">${st.did ? '한 번 더 할래?' : '오늘 컨디션 어때?'}</h2><div class="cond-grid">`;
  for (const [k, c] of Object.entries(CONDITIONS)) {
    h += `<button class="cond${cond === k ? ' on' : ''}" data-action="cond" data-v="${k}" aria-pressed="${cond === k}"><b>${c.label}</b><span>${c.desc}</span></button>`;
  }
  h += '</div>';
  if (cond) h += recoCard(cond);

  // 4분할 바로 시작
  h += `<h2 class="section">바로 시작<span class="aside">운동 하나만</span></h2><div class="quad">`;
  for (const k of ORDER) {
    const e = state.settings.exercises[k];
    h += `<button data-action="start" data-mode="single" data-key="${k}"><b>${EX[k].name}</b><span>${fmtTarget(k, e.target)} × ${e.sets}세트</span><i>▶</i></button>`;
  }
  h += '</div>';

  // 이번 주
  h += `<h2 class="section">이번 주<span class="aside">목표 주 ${ws.goal}일</span></h2>
    <div class="card">${weekStrip(weekStart(now), false)}${goalBar(ws)}</div>`;

  // 운동량 조정 제안
  const sugg = getSuggestions();
  if (sugg.length) {
    h += `<h2 class="section">운동량 조정 제안</h2>`;
    for (const s of sugg) {
      h += `<div class="card"><div class="suggest"><div class="ico ${s.dir}">${s.dir === 'up' ? '↑' : '↓'}</div><div class="grow">
        <p><b>${EX[s.key].name}</b> ${fmtTarget(s.key, s.cur)} → <b>${fmtTarget(s.key, s.next)}</b>${s.dir === 'up' ? '로 올려볼까?' : '로 낮춰볼까?'}<br>
        <span style="color:var(--sub);font-size:13px">${s.reason}</span></p>
        <div class="row"><button class="btn primary small" data-action="sugg-apply" data-id="${s.id}">적용</button>
        <button class="btn ghost small" data-action="sugg-dismiss" data-id="${s.id}">다음에</button></div></div></div></div>`;
    }
  }
  return h;
}

function recoCard(cond) {
  if (cond === 'sick') {
    return `<div class="card reco"><div class="reco-head"><b>오늘은 쉬자</b><span>휴식</span></div>
      <p class="card-sub">통증이나 몸살이 있을 땐 쉬는 게 맞아. 쉬는 것도 루틴이야.</p>
      <div class="stack" style="margin-top:14px"><button class="btn primary block" data-action="rest" data-v="sick">휴식으로 기록</button>
      <button class="link" data-action="start" data-mode="min" style="width:100%">가벼운 정도면 최소 루틴만 할래</button></div></div>`;
  }
  const mode = CONDITIONS[cond].mode;
  const plan = buildPlan(mode);
  return `<div class="card reco"><div class="reco-head"><b>${MODES[mode].label}</b><span>${estLabel(plan, mode)}</span></div>
    ${planChips(plan)}
    <button class="btn primary big block" data-action="start" data-mode="${mode}">운동 시작</button>
    ${cond === 'tired' ? '<button class="link" data-action="rest" data-v="tired" style="width:100%;margin-top:6px">오늘은 그냥 쉴래</button>' : ''}</div>`;
}

/* ---------- 운동 ---------- */
function viewWorkout() {
  const mode = ui.workoutMode;
  const plan = buildPlan(mode);
  const totalSets = plan.reduce((n, x) => n + x.sets, 0);
  let h = head('홈트레이닝', '운동');
  h += `<div class="seg" role="tablist">${['normal', 'short', 'min'].map((m) => `<button role="tab" class="${m === mode ? 'on' : ''}" data-action="mode" data-v="${m}">${MODES[m].label.replace(' 루틴', '')}</button>`).join('')}</div>`;
  h += `<div class="est"><span>${MODES[mode].label} · ${plan.length}종목 · ${totalSets}세트</span><b>${estLabel(plan, mode)}</b></div>`;
  plan.forEach((it, i) => {
    const open = !!ui.openEx[it.key];
    h += `<div class="card ex-card${open ? ' open' : ''}"><button data-action="toggle-ex" data-key="${it.key}" aria-expanded="${open}">
      <span class="ex-num">${i + 1}</span><span class="ex-main"><b>${EX[it.key].name}</b>
      <span>${fmtTarget(it.key, it.target)} × ${it.sets}세트 · 휴식 ${it.rest}초</span></span><span class="chev">▾</span></button>
      ${open ? `<ul class="cues">${EX[it.key].cues.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}</div>`;
  });
  h += `<p class="note">${MODES[mode].desc} 운동 이름을 누르면 자세 안내가 나와.</p>
    <div style="margin-top:16px"><button class="btn primary big block" data-action="start" data-mode="${mode}">${MODES[mode].label} 시작</button></div>
    <p class="note">목표 횟수·세트·휴식 시간은 설정에서 바꿀 수 있어.</p>`;

  const gyms = state.sessions.filter((s) => s.type === 'gym').sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3);
  h += `<h2 class="section">헬스장</h2><div class="card"><p class="card-title" style="font-size:17px">헬스장 다녀왔어?</p>
    <p class="card-sub">날짜·운동 시간·메모만 간단히 남기면 돼.</p>
    <button class="btn block" style="margin-top:14px" data-action="gym-open">헬스장 기록하기</button>
    ${gyms.length ? `<div style="margin-top:14px">${gyms.map((s) => `<div class="list-row"><div class="grow"><b>${fmtDate(s.date)} · ${s.minutes}분</b>${s.memo ? `<span>${esc(s.memo)}</span>` : ''}</div></div>`).join('')}</div>` : ''}</div>`;
  return h;
}

/* ---------- 통계 ---------- */
function viewStats() {
  const start = addDays(weekStart(), ui.statsWeek * 7);
  const end = addDays(start, 6);
  const ws = weekStats(start);
  const pct = Math.round(ws.rate * 100);
  const thisWeek = ui.statsWeek === 0;
  const sel = ui.selDay || (thisWeek ? dkey() : null);

  let h = head('기록', '통계');
  h += `<div class="week-nav"><button data-action="week-prev" aria-label="이전 주">‹</button>
    <div class="wk"><b>${thisWeek ? '이번 주' : ui.statsWeek === -1 ? '지난주' : `${-ui.statsWeek}주 전`}</b><span>${fmtMD(start)} – ${fmtMD(end)}</span></div>
    <button data-action="week-next" aria-label="다음 주" ${thisWeek ? 'disabled' : ''}>›</button></div>`;

  h += `<div class="tile wide"><div><div class="label">주간 달성률</div><div class="big-rate num">${pct}<small>%</small></div></div>
    <div class="grow">${goalBar(ws).replace('class="goal"', 'class="goal" style="margin-top:0"')}</div></div>
    <div class="tiles">
      <div class="tile"><div class="label">홈트</div><div class="val num">${ws.home}<small>회</small></div></div>
      <div class="tile"><div class="label">헬스장</div><div class="val num">${ws.gym}<small>회</small></div></div>
      <div class="tile"><div class="label">총 운동</div><div class="val num">${ws.total}<small>회</small></div></div>
    </div>
    <p class="note">실천일은 하루에 여러 번 운동해도 1일로 세고, 운동 횟수는 따로 세.</p>`;

  h += `<h2 class="section">날짜별 기록</h2><div class="card">${weekStrip(start, true, sel)}`;
  if (sel) {
    const ss = sessionsOn(sel);
    h += `<div style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px"><div class="date-head">${fmtDate(sel)}</div>
      ${ss.length ? ss.map(recRow).join('') : '<div class="empty" style="padding:14px 0 4px">이날은 기록이 없어.</div>'}</div>`;
  }
  h += '</div>';

  h += `<h2 class="section">운동별 성장</h2><div class="card"><div class="ex-tabs">${ORDER.map((k) => `<button class="${k === ui.chartKey ? 'on' : ''}" data-action="chart-key" data-v="${k}">${EX[k].name}</button>`).join('')}</div>${chartHTML(ui.chartKey)}</div>`;

  const all = state.sessions.slice().sort((a, b) => (a.date === b.date ? b.endedAt - a.endedAt : a.date < b.date ? 1 : -1));
  h += `<h2 class="section">전체 기록<span class="aside">${all.length}개</span></h2><div class="card">`;
  if (!all.length) {
    h += '<div class="empty">아직 기록이 없어.<br>홈에서 컨디션을 고르고 첫 운동을 시작해 봐.</div>';
  } else {
    let lastDate = null;
    for (const s of all.slice(0, ui.recLimit)) {
      if (s.date !== lastDate) { h += `<div class="date-head">${fmtDate(s.date)}</div>`; lastDate = s.date; }
      h += recRow(s);
    }
    if (all.length > ui.recLimit) h += '<button class="btn ghost block small" style="margin-top:10px" data-action="rec-more">더 보기</button>';
  }
  h += '</div>';
  return h;
}

function chartData(key) {
  const map = new Map();
  for (const s of state.sessions) {
    if (s.type !== 'home') continue;
    for (const e of s.exercises) {
      if (e.key !== key) continue;
      let d = map.get(s.date);
      if (!d) { d = { date: s.date, total: 0, left: 0, right: 0, sets: [] }; map.set(s.date, d); }
      for (const st of e.sets) {
        if (!st.done) continue;
        if (e.unit === 'lr') { d.left += st.left; d.right += st.right; d.total += st.left + st.right; }
        else d.total += e.unit === 'sec' ? st.sec : st.reps;
        d.sets.push(st);
      }
    }
  }
  return [...map.values()].filter((d) => d.sets.length).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-14);
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

function chartHTML(key) {
  const e = EX[key];
  const data = chartData(key);
  if (!data.length) return `<div class="empty">아직 ${e.name} 기록이 없어.<br>운동을 마치면 날짜별로 여기 쌓여.</div>`;
  const lr = e.unit === 'lr';
  const u = unitWord(key);
  const vals = lr ? data.flatMap((d) => [d.left, d.right]) : data.map((d) => d.total);
  const max = niceMax(Math.max(...vals));
  const best = Math.max(...data.map((d) => d.total));
  const selDate = data.some((d) => d.date === ui.chartSel) ? ui.chartSel : null;
  const shown = data.find((d) => d.date === selDate) || data[data.length - 1];

  let h = `<div class="chart-head"><b>날짜별 총 ${e.unit === 'sec' ? '수행 시간' : '수행 횟수'}</b><span>최근 ${data.length}일 · 최고 ${lr ? '좌우 합계 ' : ''}${best}${u}</span></div>`;
  if (lr) h += '<div class="legend"><span><i style="background:var(--blue)"></i>왼쪽</span><span><i style="background:var(--teal)"></i>오른쪽</span></div>';
  h += `<div class="chart${selDate ? ' has-sel' : ''}">
    <div class="yax"><span style="top:0">${max}</span><span style="top:50%">${max / 2}</span><span style="top:100%">0</span></div>
    <div class="grid" style="top:0"></div><div class="grid" style="top:50%"></div>`;
  for (const d of data) {
    const bars = lr
      ? `<span class="b" style="height:${(d.left / max) * 100}%"></span><span class="b r" style="height:${(d.right / max) * 100}%"></span>`
      : `<span class="b" style="height:${(d.total / max) * 100}%"></span>`;
    const label = lr ? `왼쪽 ${d.left}회, 오른쪽 ${d.right}회` : `${d.total}${u}`;
    h += `<button class="col${d.date === selDate ? ' sel' : ''}" data-action="chart-sel" data-date="${d.date}" aria-label="${fmtDate(d.date)} ${label}">${bars}</button>`;
  }
  h += `</div><div class="xlabels">${data.map((d) => `<span class="${d.date === selDate ? 'sel' : ''}">${fmtMD(parseKey(d.date))}</span>`).join('')}</div>`;

  const setList = shown.sets.map((st, i) => `${i + 1}세트 ${lr ? `좌 ${st.left} / 우 ${st.right}회` : e.unit === 'sec' ? `${st.sec}초` : `${st.reps}회`}`).join(' · ');
  h += `<div class="chart-detail"><b>${fmtDate(shown.date)}</b> · 총 ${lr ? `좌 ${shown.left} / 우 ${shown.right}회` : `${shown.total}${u}`}<br>${setList}</div>`;
  if (!selDate && data.length > 1) h += '<p class="note">막대를 누르면 그날 세트별 기록이 보여.</p>';
  return h;
}

function recRow(s) {
  const open = ui.openRec === s.id;
  let ico = '홈', icoCls = '', title = '', meta = '', body = '';
  if (s.type === 'home') {
    title = `홈트 · ${esc(modeName(s))}${s.status === 'partial' ? '<span class="badge">부분 완료</span>' : ''}`;
    meta = `${fmtDur(s.durationSec)} · ${s.doneSets}/${s.totalSets}세트${s.feedback ? ` · ${FEEDBACK[s.feedback]}` : ''}`;
    body = s.exercises.map((e) => `<div><b>${EX[e.key].name}</b> ${setsText(e)} <span style="color:var(--muted)">(목표 ${fmtTarget(e.key, e.target)})</span></div>`).join('');
    if (s.pain) body += '<div style="color:var(--warn)">통증 있었음</div>';
  } else if (s.type === 'gym') {
    ico = '헬스'; icoCls = 'gym';
    title = `헬스장 · ${s.minutes}분`;
    meta = s.memo ? esc(s.memo.split('\n')[0]) : '메모 없음';
    body = s.memo ? `<div style="white-space:pre-wrap">${esc(s.memo)}</div>` : '';
  } else {
    ico = '휴식'; icoCls = 'rest';
    title = '휴식';
    meta = s.condition && CONDITIONS[s.condition] ? `컨디션: ${CONDITIONS[s.condition].label}` : '쉬어가는 날';
  }
  return `<div class="rec"><button data-action="rec-toggle" data-id="${s.id}" aria-expanded="${open}">
    <span class="rec-ico ${icoCls}">${ico}</span><span class="grow"><b>${title}</b><span class="meta">${meta}</span></span><span class="chev">${open ? '▴' : '▾'}</span></button>
    ${open ? `<div class="rec-body">${body}<button class="btn danger small" data-action="rec-delete" data-id="${s.id}">이 기록 지우기</button></div>` : ''}</div>`;
}

/* ---------- 설정 ---------- */
function stepper(field, label, aria) {
  return `<div class="stepper" role="group" aria-label="${aria}"><button data-action="step" data-field="${field}" data-dir="-1" aria-label="${aria} 줄이기">−</button>
    <span class="v num">${label}</span><button data-action="step" data-field="${field}" data-dir="1" aria-label="${aria} 늘리기">+</button></div>`;
}

function viewSettings() {
  const s = state.settings;
  let h = head('내 설정', '설정');
  h += `<h2 class="section">주간 목표</h2><div class="card">
    <div class="set-row"><div class="t"><b>주간 운동 목표</b><span>운동한 날 기준 · 홈트+헬스장</span></div>${stepper('goal', `${s.weeklyGoal}일`, '주간 목표')}</div>
    <div class="set-row" style="display:block"><div class="t" style="margin-bottom:10px"><b>홈트 요일</b><span>홈 화면에서 '홈트 데이'로 알려줘</span></div>
    <div class="daychips">${DAY_NAMES.map((d, i) => `<button class="${s.homeDays.includes(i) ? 'on' : ''}" data-action="homeday" data-i="${i}" aria-pressed="${s.homeDays.includes(i)}">${d}</button>`).join('')}</div></div></div>`;

  h += '<h2 class="section">운동별 목표<span class="aside">기본 루틴 기준</span></h2>';
  for (const k of ORDER) {
    const e = s.exercises[k];
    h += `<div class="card"><p class="ex-set-title">${EX[k].name}</p>
      <div class="set-row"><div class="t"><b>${EX[k].unit === 'sec' ? '목표 시간' : EX[k].unit === 'lr' ? '목표 (좌우 각각)' : '목표 횟수'}</b></div>${stepper(`target:${k}`, `${e.target}${unitWord(k)}`, `${EX[k].name} 목표`)}</div>
      <div class="set-row"><div class="t"><b>세트</b></div>${stepper(`sets:${k}`, `${e.sets}세트`, `${EX[k].name} 세트`)}</div>
      <div class="set-row"><div class="t"><b>세트 간 휴식</b></div>${stepper(`rest:${k}`, `${e.rest}초`, `${EX[k].name} 휴식`)}</div></div>`;
  }

  h += `<h2 class="section">운동 중 안내</h2><div class="card">
    <div class="set-row"><div class="t"><b>효과음</b><span>카운트다운 · 휴식 끝 알림음</span></div><button class="switch${s.sound ? ' on' : ''}" data-action="toggle-setting" data-field="sound" role="switch" aria-checked="${s.sound}" aria-label="효과음"></button></div>
    <div class="set-row"><div class="t"><b>음성 안내</b><span>다음 운동과 세트를 말로 알려줘</span></div><button class="switch${s.voice ? ' on' : ''}" data-action="toggle-setting" data-field="voice" role="switch" aria-checked="${s.voice}" aria-label="음성 안내"></button></div></div>
    <p class="note">아이폰 무음 모드에서는 효과음이 안 들릴 수 있어.</p>`;

  h += `<h2 class="section">잔소리 문구<span class="aside">홈 화면에 매일 하나씩</span></h2><div class="card">
    ${s.nags.length ? s.nags.map((n, i) => `<div class="nag-item"><p>${esc(n)}</p><button data-action="nag-del" data-i="${i}" aria-label="문구 삭제">✕</button></div>`).join('') : '<div class="empty" style="padding:6px 0 12px">문구가 없어. 하나 추가해 봐.</div>'}
    <div class="row" style="margin-top:12px"><input id="nag-input" class="field grow" maxlength="80" placeholder="새 잔소리 문구" enterkeyhint="done"><button class="btn primary" data-action="nag-add">추가</button></div></div>`;

  h += `<h2 class="section">데이터</h2><div class="card stack">
    <button class="btn block" data-action="export">백업 파일 내보내기</button>
    <button class="btn block" data-action="import">백업 파일 가져오기</button>
    <button class="btn danger block" data-action="reset">모든 기록 지우기</button></div>
    <p class="note">기록은 서버 없이 이 휴대폰 안에만 저장돼. 휴대폰을 바꾸거나 혹시 모를 때를 위해 가끔 백업 파일을 iCloud Drive에 저장해 둬.</p>`;

  h += `<h2 class="section">아이폰 홈 화면에 추가</h2><div class="card"><ol class="install-steps">
    <li>사파리로 이 페이지 열기</li><li>아래쪽 <b>공유 버튼</b>(네모에 화살표) 누르기</li><li><b>홈 화면에 추가</b> 선택</li><li>홈 화면의 V10 아이콘으로 실행</li></ol>
    <p class="note">홈 화면 앱과 사파리는 기록이 따로 저장돼. 꼭 홈 화면 아이콘으로 사용해.</p></div>`;

  h += `<div class="about"><b>Live like V10</b><br>루틴은 작은 것부터<br>버전 ${APP_VERSION}</div>`;
  return h;
}

/* ============================================================
 * 6. 운동 실행 (세트 진행 · 휴식 타이머)
 * ============================================================ */

let ticker = null;
let beepMark = '';
const R = 108, CIRC = 2 * Math.PI * R;

function cur() { const a = state.active; return a.plan[a.ex]; }
function timeLeft(a) { return a.pausedLeft != null ? a.pausedLeft : a.endsAt - Date.now(); }
function isTimed(a) { return a.phase === 'prep' || a.phase === 'hold' || a.phase === 'rest'; }

function spokenTarget(it) {
  const u = EX[it.key].unit;
  return u === 'sec' ? `${it.target}초` : u === 'lr' ? `좌우 각각 ${it.target}회` : `${it.target}회`;
}

function startWorkout(mode, key, condition) {
  unlockAudio();
  if (state.active) {
    toast('하던 운동이 있어서 그걸 이어갈게');
    openPlayer();
    return;
  }
  const plan = buildPlan(mode, key);
  state.active = {
    id: uid(), date: dkey(), mode, condition: condition || null, startedAt: Date.now(),
    plan, ex: 0, set: 0, phase: 'work', endsAt: null, pausedLeft: null, phaseTotal: 0, draft: null, next: null,
    results: plan.map((p) => ({ key: p.key, sets: [] })),
  };
  enterWork();
  save();
  openPlayer();
  const it = cur();
  say(`${mode === 'single' ? '' : MODES[mode].label + ' 시작. '}${EX[it.key].name} 1세트. ${spokenTarget(it)}`);
}

function enterWork() {
  const a = state.active, it = cur(), u = EX[it.key].unit;
  a.phase = 'work'; a.endsAt = null; a.pausedLeft = null; a.phaseTotal = 0;
  a.draft = u === 'lr' ? { left: it.target, right: it.target } : u === 'reps' ? { reps: it.target } : null;
}

function nextPos(a) {
  const it = a.plan[a.ex];
  if (a.set < it.sets - 1) return { ex: a.ex, set: a.set + 1 };
  if (a.ex < a.plan.length - 1) return { ex: a.ex + 1, set: 0 };
  return null;
}

function recordSet(data, baseTime) {
  const a = state.active;
  a.results[a.ex].sets[a.set] = data ? Object.assign({ done: true }, data) : { done: false };
  const np = nextPos(a);
  if (!np) { finishWorkout(); return; }
  a.next = np;
  const r = restAfter(a.plan, a.mode, a.ex, a.set);
  if (r <= 0) { goNext(); return; }
  a.phase = 'rest'; a.phaseTotal = r * 1000; a.endsAt = (baseTime || Date.now()) + r * 1000; a.pausedLeft = null;
  save();
  renderPlayer();
  const nit = a.plan[np.ex];
  say(np.ex !== a.ex ? `휴식. 다음은 ${EX[nit.key].name}` : `휴식 ${r}초`);
}

function goNext() {
  const a = state.active;
  a.ex = a.next.ex; a.set = a.next.set; a.next = null;
  enterWork();
  save();
  renderPlayer();
  const it = cur();
  say(`${EX[it.key].name} ${a.set + 1}세트. ${spokenTarget(it)}`);
}

function tick() {
  const a = state.active;
  if (!a || !ui.player || ui.summary) return;
  if (isTimed(a) && a.pausedLeft == null) {
    const left = a.endsAt - Date.now();
    if (left <= 0) { onTimerEnd(); return; }
    const sec = Math.ceil(left / 1000);
    const mark = `${a.endsAt}:${sec}`;
    if (sec <= 3 && beepMark !== mark) {
      beepMark = mark;
      if (left > (sec - 1) * 1000 + 500) beep(660, 0.09); // 백그라운드에서 돌아올 때 몰아서 울리지 않게
    }
  }
  updateTimerUI();
}

function onTimerEnd() {
  const a = state.active;
  const endedAt = a.endsAt;
  if (a.phase === 'prep') {
    beep(1046, 0.22);
    a.phase = 'hold'; a.phaseTotal = cur().target * 1000; a.endsAt = endedAt + a.phaseTotal;
    save(); renderPlayer(); say('시작');
  } else if (a.phase === 'hold') {
    beep(1046, 0.35);
    recordSet({ sec: cur().target }, endedAt);
  } else if (a.phase === 'rest') {
    beep(1046, 0.3);
    goNext();
  }
}

function togglePause() {
  const a = state.active;
  if (a.pausedLeft != null) { a.endsAt = Date.now() + a.pausedLeft; a.pausedLeft = null; }
  else a.pausedLeft = Math.max(0, a.endsAt - Date.now());
  save(); renderPlayer();
}

function finishWorkout() {
  const a = state.active;
  const now = Date.now();
  const exercises = a.plan.map((it, i) => ({
    key: it.key, unit: EX[it.key].unit, target: it.target,
    sets: Array.from({ length: it.sets }, (_, j) => a.results[i].sets[j] || { done: false }),
  }));
  const totalSets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const doneSets = exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
  state.active = null;
  stopTicker();
  keepAwake(false);
  if (!doneSets) {
    save();
    closePlayer();
    toast('완료한 세트가 없어서 기록하지 않았어');
    return;
  }
  const s = {
    id: a.id, type: 'home', date: a.date, startedAt: a.startedAt, endedAt: now,
    mode: a.mode, condition: a.condition, status: doneSets === totalSets ? 'completed' : 'partial',
    feedback: null, pain: false, exercises, durationSec: Math.round((now - a.startedAt) / 1000), doneSets, totalSets,
  };
  state.sessions.push(s);
  save();
  ui.summary = { id: s.id };
  showPlayerShell();
  renderPlayer();
  beep(784, 0.15); setTimeout(() => beep(1046, 0.3), 160);
  say(s.status === 'completed' ? '운동 완료. 수고했어' : '여기까지 기록했어');
}

function confirmQuit() {
  const a = state.active;
  if (!a) return;
  const done = a.results.reduce((n, r) => n + r.sets.filter((x) => x && x.done).length, 0);
  const actions = [{ label: '계속하기', kind: 'primary', fn: () => { closeModal(); if (!ui.player) openPlayer(); } }];
  if (done) actions.push({ label: '여기까지 기록하고 끝내기', fn: () => { closeModal(); finishWorkout(); } });
  actions.push({
    label: done ? '기록 없이 버리기' : '끝내기', kind: 'danger',
    fn: () => { state.active = null; save(); closeModal(); closePlayer(); },
  });
  showModal({
    title: '운동을 여기서 끝낼까?',
    text: done ? `지금까지 ${done}세트 했어. 기록하면 '부분 완료'로 남고, 오늘 실천일로도 쳐.` : '아직 완료한 세트가 없어. 지금 끝내면 기록이 남지 않아.',
    actions,
  });
}

function showPlayerShell() {
  ui.player = true;
  $('#player').hidden = false;
  document.body.style.overflow = 'hidden';
}
function openPlayer() {
  if (!state.active) return;
  ui.summary = null;
  showPlayerShell();
  keepAwake(true);
  renderPlayer();
  stopTicker();
  ticker = setInterval(tick, 200);
  tick();
}
function closePlayer() {
  ui.player = false; ui.summary = null;
  $('#player').hidden = true;
  document.body.style.overflow = '';
  stopTicker();
  keepAwake(false);
  render();
}
function stopTicker() { if (ticker) { clearInterval(ticker); ticker = null; } }

function ring(kind, label) {
  const paused = state.active && state.active.pausedLeft != null;
  return `<div class="ring ${kind}${paused ? ' paused' : ''}"><svg viewBox="0 0 240 240" aria-hidden="true">
    <circle class="track" cx="120" cy="120" r="${R}"/><circle class="prog" id="ring-prog" cx="120" cy="120" r="${R}" stroke-dasharray="${CIRC}" stroke-dashoffset="0"/></svg>
    <div class="center"><b class="num" id="ring-num"></b><span id="ring-label">${label || ''}</span></div></div>`;
}

function bigStepper(field, v) {
  return `<div class="big-stepper"><button data-action="p-adj" data-field="${field}" data-dir="-1" aria-label="하나 줄이기">−</button>
    <span class="v num">${v}</span><button data-action="p-adj" data-field="${field}" data-dir="1" aria-label="하나 늘리기">+</button></div>`;
}

function renderPlayer() {
  const p = $('#player');
  if (ui.summary) { p.innerHTML = summaryHTML(); return; }
  const a = state.active;
  if (!a) { closePlayer(); return; }
  const it = cur(), e = EX[it.key];
  const totalSets = a.plan.reduce((n, x) => n + x.sets, 0);
  const passed = a.results.reduce((n, r) => n + r.sets.filter(Boolean).length, 0);
  const paused = a.pausedLeft != null;

  const top = `<div class="p-top"><button class="p-close" data-action="p-close" aria-label="운동 끝내기">✕</button>
    <div class="grow"><b>${esc(modeName(a))}</b><span>${passed}/${totalSets}세트</span></div>
    <div class="p-time num" id="p-elapsed"></div></div>
    <div class="p-progress"><i style="width:${(passed / totalSets) * 100}%"></i></div>`;
  const kicker = `<div class="p-kicker">${a.plan.length > 1 ? `${a.ex + 1} / ${a.plan.length} 종목` : '단독 운동'}</div>`;
  let body = '', foot = '';

  if (a.phase === 'rest') {
    const np = a.next, nit = a.plan[np.ex];
    body = `<div class="p-kicker">${np.ex !== a.ex ? '다음 운동 준비' : '세트 간 휴식'}</div>${ring('rest')}
      <div><div class="next-up">다음: <b>${EX[nit.key].name} ${np.set + 1}세트</b> · ${fmtTarget(nit.key, nit.target)}</div></div>`;
    foot = `<div class="row"><button class="btn ghost big" data-action="p-pause">${paused ? '계속' : '일시정지'}</button>
      <button class="btn ghost big" data-action="p-rest-add">+30초</button></div>
      <button class="btn primary big block" data-action="p-rest-skip">휴식 건너뛰고 바로 시작</button>`;
  } else if (a.phase === 'prep') {
    body = `${kicker}<div class="p-name">${e.name}</div><div class="p-set">세트 ${a.set + 1} / ${it.sets}</div>${ring('prep', '자세 잡고 준비')}`;
    foot = '<button class="btn ghost big block" data-action="p-prep-cancel">취소</button>';
  } else if (a.phase === 'hold') {
    body = `${kicker}<div class="p-name">${e.name}</div><div class="p-set">세트 ${a.set + 1} / ${it.sets} · 목표 ${it.target}초</div>${ring('hold')}`;
    foot = `<div class="row"><button class="btn ghost big" data-action="p-pause">${paused ? '계속' : '일시정지'}</button>
      <button class="btn ghost big" data-action="p-stop-hold">여기까지</button></div>`;
  } else {
    body = `${kicker}<div class="p-name">${e.name}</div><div class="p-set">세트 ${a.set + 1} / ${it.sets}</div>
      <div class="p-target num">${it.target}<small>${unitWord(it.key)}</small></div>${e.unit === 'lr' ? '<div class="p-set">좌우 각각</div>' : ''}
      <ul class="p-cues">${e.cues.map((c) => `<li>${c}</li>`).join('')}</ul>`;
    if (e.unit === 'reps') body += `<div class="p-actual"><span class="label">실제로 한 횟수</span>${bigStepper('reps', a.draft.reps)}</div>`;
    if (e.unit === 'lr') {
      body += `<div class="p-actual"><span class="label">실제로 한 횟수</span><div class="pair">
        <div>${bigStepper('left', a.draft.left)}<span class="label">왼쪽</span></div>
        <div>${bigStepper('right', a.draft.right)}<span class="label">오른쪽</span></div></div></div>`;
    }
    foot = e.unit === 'sec'
      ? `<button class="btn primary big block" data-action="p-hold-start">${it.target}초 시작</button>`
      : '<button class="btn primary big block" data-action="p-done">세트 완료</button>';
    foot += '<button class="link" data-action="p-skip-set">이 세트 건너뛰기</button>';
  }
  p.innerHTML = `${top}<div class="p-body">${body}</div><div class="p-foot">${foot}</div>`;
  p.querySelectorAll('.p-foot .row .btn').forEach((b) => b.classList.add('grow'));
  updateTimerUI();
}

function updateTimerUI() {
  const a = state.active;
  if (!a) return;
  const el = $('#p-elapsed');
  if (el) el.textContent = fmtClock((Date.now() - a.startedAt) / 1000);
  if (!isTimed(a)) return;
  const left = Math.max(0, timeLeft(a));
  const frac = a.phaseTotal ? left / a.phaseTotal : 0;
  const n = $('#ring-num'), pr = $('#ring-prog'), lb = $('#ring-label');
  const secs = Math.ceil(left / 1000);
  if (n) n.textContent = a.phase === 'rest' ? fmtClock(secs) : String(secs);
  if (pr) pr.setAttribute('stroke-dashoffset', String(CIRC * (1 - frac)));
  if (lb && a.phase !== 'prep') lb.textContent = a.pausedLeft != null ? '일시정지' : a.phase === 'rest' ? '휴식' : '초 남음';
}

function summaryHTML() {
  const s = state.sessions.find((x) => x.id === ui.summary.id);
  if (!s) return '';
  const ok = s.status === 'completed';
  const ws = weekStats(weekStart(parseKey(s.date)));
  const lines = s.exercises.filter((e) => e.sets.some((x) => x.done)).map((e) => `<div><b>${EX[e.key].name}</b> ${setsText(e)}</div>`).join('');
  return `<div class="p-body summary">
    <div class="p-kicker">${ok ? 'WORKOUT COMPLETE' : '부분 완료'}</div>
    <h2>${ok ? '오늘 운동 끝!' : '여기까지도 충분해'}</h2>
    <p class="card-sub">${ok ? '루틴은 작은 것부터. 오늘도 V10에 한 걸음 더.' : '중간에 멈춰도 괜찮아. 했다는 게 중요해.'}</p>
    <div class="sum-tiles">
      <div class="tile"><div class="label">운동 시간</div><div class="val num">${fmtClock(s.durationSec)}</div></div>
      <div class="tile"><div class="label">완료 세트</div><div class="val num">${s.doneSets}<small>/${s.totalSets}</small></div></div>
    </div>
    <div class="sum-lines">${lines}</div>
    <div class="label" style="text-align:left">오늘 운동 어땠어?</div>
    <div class="fb-grid">${[1, 2, 3, 4].map((v) => `<button class="${s.feedback === v ? 'on' : ''}" data-action="fb" data-v="${v}" aria-pressed="${s.feedback === v}">${FEEDBACK[v]}</button>`).join('')}</div>
    <button class="pain-row" data-action="pain" role="switch" aria-checked="${s.pain}"><span>운동 중 통증이 있었어</span><span class="switch${s.pain ? ' on' : ''}"></span></button>
    ${s.pain ? '<p class="pain-note">통증이 계속되면 다음엔 쉬거나 최소 루틴으로 가자. 무리 안 하는 것도 루틴이야.</p>' : ''}
    <p class="note" style="text-align:center;margin-top:0">이번 주 ${ws.days}/${ws.goal}일 실천${ws.bonus ? ` · +${ws.bonus}일 보너스` : ''}</p>
  </div>
  <div class="p-foot"><button class="btn primary big block" data-action="p-finish">${s.feedback ? '확인' : '건너뛰고 닫기'}</button></div>`;
}

/* ---------- 소리 · 음성 · 화면 켜짐 ---------- */
let actx = null;
function unlockAudio() {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) { /* 소리 없이 진행 */ }
}
function beep(freq = 880, dur = 0.12, vol = 0.28) {
  if (!state.settings.sound || !actx) return;
  try {
    const t = actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  } catch (e) { /* ignore */ }
}
function say(text) {
  if (!state.settings.voice || !('speechSynthesis' in window) || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR'; u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch (e) { /* ignore */ }
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release(); wakeLock = null;
    }
  } catch (e) { wakeLock = null; }
}

/* ============================================================
 * 7. 팝업 · 토스트
 * ============================================================ */

let modalActions = [];
function showModal({ title, text, html, actions }) {
  modalActions = actions || [];
  $('#modal .modal-sheet').innerHTML = `<h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${html || ''}
    <div class="modal-actions">${modalActions.map((a, i) => `<button class="btn block ${a.kind || ''}" data-action="modal-act" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>`;
  $('#modal').hidden = false;
}
function closeModal() { $('#modal').hidden = true; modalActions = []; }

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}

function openGymModal() {
  const today = dkey();
  showModal({
    title: '헬스장 기록',
    html: `<label class="form-label" for="gym-date">날짜</label><input id="gym-date" class="field" type="date" value="${today}" max="${today}">
      <label class="form-label" for="gym-min">운동 시간 (분)</label><input id="gym-min" class="field" type="number" inputmode="numeric" min="1" max="600" value="60">
      <label class="form-label" for="gym-memo">메모</label><textarea id="gym-memo" class="field" maxlength="500" placeholder="예: 가슴·삼두, 벤치 60kg"></textarea>`,
    actions: [
      { label: '저장', kind: 'primary', fn: saveGym },
      { label: '취소', kind: 'ghost', fn: closeModal },
    ],
  });
}
function saveGym() {
  const date = $('#gym-date').value;
  const minutes = parseInt($('#gym-min').value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > dkey()) { toast('날짜를 확인해 줘'); return; }
  if (!minutes || minutes < 1 || minutes > 600) { toast('운동 시간을 분 단위로 적어 줘'); return; }
  const now = Date.now();
  state.sessions.push({ id: uid(), type: 'gym', date, startedAt: now, endedAt: now, minutes, memo: $('#gym-memo').value.trim(), status: 'completed' });
  save(); closeModal(); render();
  toast('헬스장 기록 완료!');
}

/* ============================================================
 * 8. 백업
 * ============================================================ */

async function exportData() {
  const payload = { app: 'live-like-v10', version: APP_VERSION, exportedAt: new Date().toISOString(),
    data: { settings: state.settings, sessions: state.sessions, dismissed: state.dismissed } };
  const name = `v10-backup-${dkey()}.json`;
  const file = new File([JSON.stringify(payload, null, 2)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Live like V10 백업' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('백업 파일을 만들었어');
}

function importData(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { toast('백업 파일을 읽을 수 없어'); return; }
  const d = parsed && parsed.app === 'live-like-v10' ? parsed.data : null;
  if (!d || !Array.isArray(d.sessions)) { toast('V10 백업 파일이 아니야'); return; }
  showModal({
    title: '백업으로 바꿀까?',
    text: `백업에 기록 ${d.sessions.length}개가 있어. 지금 이 기기의 기록과 설정은 백업 내용으로 바뀌어.`,
    actions: [
      { label: '백업으로 바꾸기', kind: 'primary', fn: () => {
        state = normalize({ settings: d.settings, sessions: d.sessions, dismissed: d.dismissed, prefs: state.prefs });
        save(); closeModal(); render(); toast('백업을 불러왔어');
      } },
      { label: '취소', kind: 'ghost', fn: closeModal },
    ],
  });
}

/* ============================================================
 * 9. 이벤트
 * ============================================================ */

const actions = {
  tab: (el) => { ui.tab = el.dataset.tab; ui.openRec = null; render(); window.scrollTo(0, 0); },
  'install-hide': () => { state.prefs.installTipHidden = true; save(); render(); },
  cond: (el) => { state.condition = { date: dkey(), value: el.dataset.v }; save(); render(); },
  start: (el) => {
    const cond = state.condition && state.condition.date === dkey() ? state.condition.value : null;
    startWorkout(el.dataset.mode, el.dataset.key, el.dataset.mode === 'single' ? null : cond);
  },
  rest: (el) => {
    const today = dkey();
    if (!sessionsOn(today).some((s) => s.type === 'rest')) {
      state.sessions.push({ id: uid(), type: 'rest', date: today, startedAt: Date.now(), endedAt: Date.now(), condition: el.dataset.v });
      save();
    }
    render();
    toast('오늘은 휴식으로 기록했어. 푹 쉬어!');
  },
  'undo-rest': () => { const t = dkey(); state.sessions = state.sessions.filter((s) => !(s.type === 'rest' && s.date === t)); save(); render(); },
  resume: () => { unlockAudio(); openPlayer(); },
  'quit-active': () => confirmQuit(),
  'nag-next': () => { ui.nagShift++; render(); },
  'sugg-apply': (el) => {
    const s = getSuggestions().find((x) => x.id === el.dataset.id);
    if (!s) return;
    state.settings.exercises[s.key].target = s.next;
    state.dismissed[s.id] = true;
    save(); render(); toast(`${EX[s.key].name} 목표를 ${fmtTarget(s.key, s.next)}로 바꿨어`);
  },
  'sugg-dismiss': (el) => { state.dismissed[el.dataset.id] = true; save(); render(); },

  mode: (el) => { ui.workoutMode = el.dataset.v; render(); },
  'toggle-ex': (el) => { const k = el.dataset.key; ui.openEx[k] = !ui.openEx[k]; render(); },
  'gym-open': () => openGymModal(),

  'week-prev': () => { ui.statsWeek--; ui.selDay = null; render(); },
  'week-next': () => { if (ui.statsWeek < 0) { ui.statsWeek++; ui.selDay = null; render(); } },
  'sel-day': (el) => { ui.selDay = el.dataset.key; render(); },
  'chart-key': (el) => { ui.chartKey = el.dataset.v; ui.chartSel = null; render(); },
  'chart-sel': (el) => { ui.chartSel = ui.chartSel === el.dataset.date ? null : el.dataset.date; render(); },
  'rec-toggle': (el) => { ui.openRec = ui.openRec === el.dataset.id ? null : el.dataset.id; render(); },
  'rec-more': () => { ui.recLimit += 20; render(); },
  'rec-delete': (el) => {
    const id = el.dataset.id;
    showModal({
      title: '이 기록을 지울까?', text: '지운 기록은 되돌릴 수 없어.',
      actions: [
        { label: '지우기', kind: 'danger', fn: () => { state.sessions = state.sessions.filter((s) => s.id !== id); ui.openRec = null; save(); closeModal(); render(); toast('기록을 지웠어'); } },
        { label: '취소', kind: 'ghost', fn: closeModal },
      ],
    });
  },

  step: (el) => {
    const [kind, key] = el.dataset.field.split(':');
    const dir = Number(el.dataset.dir);
    const s = state.settings;
    if (kind === 'goal') s.weeklyGoal = clamp(s.weeklyGoal + dir, 1, 7);
    else {
      const e = s.exercises[key];
      if (kind === 'target') e.target = clamp(e.target + dir * SETTING_STEP[key], MIN_TARGET[key], MAX_TARGET[key]);
      if (kind === 'sets') e.sets = clamp(e.sets + dir, 1, 6);
      if (kind === 'rest') e.rest = clamp(e.rest + dir * 15, 15, 300);
    }
    save(); render();
  },
  homeday: (el) => {
    const i = Number(el.dataset.i), d = state.settings.homeDays;
    state.settings.homeDays = d.includes(i) ? d.filter((x) => x !== i) : d.concat(i).sort();
    save(); render();
  },
  'toggle-setting': (el) => { const f = el.dataset.field; state.settings[f] = !state.settings[f]; save(); render(); if (f === 'sound' && state.settings.sound) { unlockAudio(); beep(880, 0.12); } },
  'nag-add': () => {
    const input = $('#nag-input');
    const v = input.value.trim();
    if (!v) { input.focus(); return; }
    state.settings.nags.push(v); save(); render(); toast('잔소리 추가 완료');
  },
  'nag-del': (el) => { state.settings.nags.splice(Number(el.dataset.i), 1); ui.nagShift = 0; save(); render(); },
  export: () => exportData(),
  import: () => $('#import-file').click(),
  reset: () => {
    showModal({
      title: '모든 기록을 지울까?',
      text: '운동 기록과 설정이 전부 지워지고 되돌릴 수 없어. 필요하면 먼저 백업 파일을 내보내 둬.',
      actions: [
        { label: '전부 지우기', kind: 'danger', fn: () => { const prefs = state.prefs; state = freshState(); state.prefs = prefs; save(); closeModal(); render(); toast('모든 기록을 지웠어'); } },
        { label: '취소', kind: 'ghost', fn: closeModal },
      ],
    });
  },

  // 운동 실행 화면
  'p-close': () => confirmQuit(),
  'p-adj': (el) => {
    const a = state.active, f = el.dataset.field;
    a.draft[f] = clamp(a.draft[f] + Number(el.dataset.dir), 0, 999);
    save(); renderPlayer();
  },
  'p-done': () => { const a = state.active; unlockAudio(); beep(880, 0.1); recordSet(Object.assign({}, a.draft)); },
  'p-skip-set': () => { recordSet(null); toast('세트를 건너뛰었어 (완료로 치지 않아)'); },
  'p-hold-start': () => {
    const a = state.active;
    unlockAudio();
    a.phase = 'prep'; a.phaseTotal = 3000; a.endsAt = Date.now() + 3000; a.pausedLeft = null;
    save(); renderPlayer(); say('준비');
  },
  'p-prep-cancel': () => { enterWork(); save(); renderPlayer(); },
  'p-pause': () => togglePause(),
  'p-stop-hold': () => {
    const a = state.active;
    const elapsed = a.phaseTotal - Math.max(0, timeLeft(a));
    recordSet({ sec: Math.max(1, Math.round(elapsed / 1000)) });
  },
  'p-rest-add': () => {
    const a = state.active;
    if (a.pausedLeft != null) a.pausedLeft += 30000; else a.endsAt += 30000;
    a.phaseTotal += 30000;
    save(); updateTimerUI();
  },
  'p-rest-skip': () => goNext(),
  fb: (el) => {
    const s = state.sessions.find((x) => x.id === ui.summary.id);
    s.feedback = Number(el.dataset.v); save(); renderPlayer();
  },
  pain: () => { const s = state.sessions.find((x) => x.id === ui.summary.id); s.pain = !s.pain; save(); renderPlayer(); },
  'p-finish': () => { closePlayer(); ui.tab = 'home'; render(); window.scrollTo(0, 0); },

  'modal-act': (el) => { const a = modalActions[Number(el.dataset.i)]; if (a) a.fn(); },
  'modal-close': () => closeModal(),
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const name = el.dataset.action;
  const fn = actions[name];
  if (!fn) return;
  // 연속 터치 등으로 운동이 이미 끝난 뒤 들어온 실행 화면 버튼은 무시
  if (name.startsWith('p-') && name !== 'p-finish' && !state.active) return;
  fn(el, e);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.id === 'nag-input') actions['nag-add']();
  if (e.key === 'Escape' && !$('#modal').hidden) closeModal();
});

$('#import-file').addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => importData(String(reader.result));
  reader.readAsText(f);
  e.target.value = '';
});

// 백그라운드에서 돌아오면 타이머를 실제 시간 기준으로 다시 맞춘다
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (ui.player && state.active) { keepAwake(true); tick(); }
  else if (!ui.player) render(); // 날짜가 바뀌었을 수 있음
});

/* ============================================================
 * 10. 시작
 * ============================================================ */

render();

// 3시간 안에 하던 운동이 있으면 바로 이어서 보여 준다
if (state.active && Date.now() - state.active.startedAt < 3 * 3600 * 1000) openPlayer();

// 내 PC에서 개발할 때(localhost)는 캐시 때문에 수정이 안 보이는 일이 없도록 ?sw=1일 때만 등록
const devHost = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]sw=1/.test(location.search);
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !devHost) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
