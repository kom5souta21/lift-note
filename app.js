'use strict';
/* ストレングス：記録はすべてこの端末の中（localStorage）に保存する。外部には送らない。 */

const KEY = 'lift-note-v1';
const VERSION = 14; // sw.js の VERSION と同じ数字にする
const PARTS = ['胸', '背中', '脚', '肩', '腕', '体幹', '有酸素'];
const PART_SHORT = { 胸: '胸', 背中: '背', 脚: '脚', 肩: '肩', 腕: '腕', 体幹: '幹', 有酸素: '有' };
const PART_COLOR = { 胸: '#f28b82', 背中: '#6fb1fc', 脚: '#6fd08c', 肩: '#f5a04c', 腕: '#c39bf5', 体幹: '#4fd0c9', 有酸素: '#d3d6da' };
const TYPES = { weight: '重量×回数', bw: '自重（加重もできる）', cardio: '有酸素（分）' };
// 器具：[名前, バーの重さ]。プレートの図は PLATED の器具だけに出す
const GEARS = { bar: ['シャフト', 20], ez: ['EZバー', 10], cable: ['ケーブル', 0], smith: ['スミスマシン', 0], db: ['ダンベル', 0], other: ['マシン・その他', 0] };
const PLATED = ['bar', 'ez', 'smith'];
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const PLATE_LOOK = { // 色・高さ・厚み
  25: ['#d8392f', 76, 20], 20: ['#2f6fd0', 76, 17], 15: ['#f6c624', 76, 14], 10: ['#2e9d57', 76, 11],
  5: ['#f4f1ea', 50, 9], 2.5: ['#d8392f', 40, 7], 1.25: ['#a9abad', 32, 6],
};

// 間食（SNACKS）は、必要な日だけ欄を足す。s は欄が1つだった頃（バージョン9まで）の間食
const MEALS = { m: '朝食', s1: '間食', l: '昼食', s2: '間食', d: '夕食', s: '間食' };
const SNACKS = { s1: '朝食と昼食の間', s2: '昼食と夕食の間', s: '夕食の後' };

/* ---------- 小さな道具 ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmt = n => String(Math.round(n * 100) / 100);
const fmt1 = n => (Math.round(n * 10) / 10).toFixed(1);
const big = n => Math.round(n).toLocaleString('ja-JP');
const num = (v, min, max) => {
  const t = String(v ?? '').normalize('NFKC').replace(',', '.').trim();
  const n = t === '' ? NaN : Number(t);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(toDate(s)) === s;
const today = () => iso(new Date());
const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const dayNo = s => { const d = toDate(s); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
const DOW = '日月火水木金土';
const md = s => { const d = toDate(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const mdw = s => `${md(s)}（${DOW[toDate(s).getDay()]}）`;
const ymd = s => s.replace(/-0?/g, '/');
const ago = (s, from) => { const n = dayNo(from) - dayNo(s); return n === 1 ? '昨日' : n < 0 ? ymd(s) : `${n}日前`; };
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const icon = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ICON = {
  left: icon('<path d="M15 5l-7 7 7 7"/>'), right: icon('<path d="M9 5l7 7-7 7"/>'),
  up: icon('<path d="M5 15l7-7 7 7"/>'), down: icon('<path d="M5 9l7 7 7-7"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'), edit: icon('<path d="M4 20l1-4L16 5l3 3L8 19z"/>'),
};

/* ---------- データ ---------- */
// 器具の設定がなかった頃（バージョン4まで）のデータに、器具を割り当てる
const OLD_GEAR = { dbpress: 'db', bulgarian: 'db', side: 'db', curl: 'db', lat: 'cable', pushdown: 'cable' };
const gearOf = e => (e.type !== 'weight' ? '' : Object.hasOwn(GEARS, e.gear ?? '') ? e.gear : e.bar === 10 ? 'ez' : e.bar ? 'bar' : Object.hasOwn(OLD_GEAR, e.id) ? OLD_GEAR[e.id] : 'other');
// 「よく使う」の種目をいつも先頭にまとめる（それぞれの中の並び順は変えない）
const homeFirst = l => [...l.filter(e => e.home), ...l.filter(e => !e.home)];
function setHome(ex, on) { // 入れた種目は一番上へ。外した種目は「よく使う」のすぐ下へ
  if (ex.home === on) return;
  ex.home = on;
  if (on) filter = 'home'; // 別の部位で絞り込んだままだと、入れた種目が記録画面に出ないため
  const rest = state.exercises.filter(e => e !== ex);
  state.exercises = homeFirst([ex, ...rest]);
}
function defaults() {
  const ex = (id, name, part, o = {}) => { const e = { id, name, part, type: 'weight', bar: 0, step: 2.5, home: false, ...o }; return { ...e, gear: gearOf(e) }; };
  return {
    v: 1,
    exercises: homeFirst([
      ex('bench', 'ベンチプレス', '胸', { bar: 20, home: true }),
      ex('incline', 'インクラインベンチプレス', '胸', { bar: 20 }),
      ex('dbpress', 'ダンベルプレス', '胸', { step: 2, home: true }),
      ex('chest', 'チェストプレス', '胸'),
      ex('deadlift', 'デッドリフト', '背中', { bar: 20, home: true }),
      ex('row', 'ベントオーバーロウ', '背中', { bar: 20 }),
      ex('lat', 'ラットプルダウン', '背中', { home: true }),
      ex('pullup', '懸垂', '背中', { type: 'bw', home: true }),
      ex('squat', 'スクワット', '脚', { bar: 20, home: true }),
      ex('rdl', 'ルーマニアンデッドリフト', '脚', { bar: 20 }),
      ex('bulgarian', 'ブルガリアンスクワット', '脚', { step: 2, home: true }),
      ex('legpress', 'レッグプレス', '脚', { step: 5 }),
      ex('legcurl', 'レッグカール', '脚'),
      ex('calf', 'カーフレイズ', '脚'),
      ex('ohp', 'ショルダープレス', '肩', { bar: 20, home: true }),
      ex('side', 'サイドレイズ', '肩', { step: 1 }),
      ex('curl', 'アームカール', '腕', { step: 1 }),
      ex('pushdown', 'トライセプスプレスダウン', '腕'),
      ex('roller', 'アブローラー', '体幹', { type: 'bw' }),
      ex('run', 'ランニング', '有酸素', { type: 'cardio', home: true }),
      ex('walk', 'ウォーキング', '有酸素', { type: 'cardio' }),
      ex('bike', 'バイク', '有酸素', { type: 'cardio' }),
    ]),
    logs: [], body: [], life: [],
    settings: { rest: 120, autoRest: true, sound: true, plates: [20, 15, 10, 5, 2.5, 1.25], backup: null },
    timer: null,
  };
}

const lived = x => !!(x.bed || x.wake || x.protein.length || Object.values(x.food).some(t => t.trim()));

// 読み込んだデータの形をそろえる（バックアップの復元でも使う）。形が違えばエラーにする
function normalize(raw) {
  if (!raw || raw.v !== 1 || !Array.isArray(raw.exercises) || !Array.isArray(raw.logs)) throw new Error('形式が違います');
  const d = defaults();
  const exercises = raw.exercises.filter(e => e && e.id && e.name).map(e => ({
    id: String(e.id).replace(/[^\w-]/g, ''), name: String(e.name).slice(0, 60),
    part: PARTS.includes(e.part) ? e.part : '体幹', type: Object.hasOwn(TYPES, e.type) ? e.type : 'weight',
    bar: num(e.bar, 0, 100) ?? 0, step: num(e.step, 0.1, 50) ?? 2.5, home: !!e.home, gear: e.gear,
  })).map(e => ({ ...e, gear: gearOf(e) }));
  const ids = new Set(exercises.map(e => e.id));
  const seen = new Map();
  for (const l of raw.logs) {
    if (!l || !ids.has(l.ex) || !isDay(String(l.date))) continue;
    const sets = (Array.isArray(l.sets) ? l.sets : []).map(s => ({
      w: num(s?.w, 0, 1000) ?? 0, r: Math.round(num(s?.r, 1, 999) ?? 0), rpe: num(s?.rpe, 1, 10),
    })).filter(s => s.r > 0);
    const log = { id: String(l.id || uid()), ex: l.ex, date: l.date, sets, min: num(l.min, 0, 1440) || 0, km: num(l.km, 0, 1000) || 0, memo: String(l.memo || '').slice(0, 2000) };
    seen.set(log.ex + log.date, log);
  }
  const body = new Map();
  for (const b of Array.isArray(raw.body) ? raw.body : []) {
    const kg = num(b?.kg, 20, 400);
    if (kg && isDay(String(b.date))) body.set(b.date, { date: b.date, kg });
  }
  const life = new Map();
  for (const x of Array.isArray(raw.life) ? raw.life : []) {
    if (!x || !isDay(String(x.date))) continue;
    const food = {};
    for (const k in MEALS) food[k] = String(x.food?.[k] || '').slice(0, 1000);
    const v = { date: x.date, bed: isTime(x.bed) ? x.bed : '', wake: isTime(x.wake) ? x.wake : '', protein: Array.isArray(x.protein) ? x.protein.filter(isTime).slice(0, 20).sort() : [], food };
    if (lived(v)) life.set(v.date, v);
  }
  const s = raw.settings || {}, t = raw.timer;
  return {
    v: 1, exercises: homeFirst(exercises), logs: [...seen.values()].sort(byDate), body: [...body.values()].sort(byDate), life: [...life.values()].sort(byDate),
    settings: {
      rest: num(s.rest, 10, 900) ?? 120, autoRest: s.autoRest !== false, sound: s.sound !== false,
      plates: Array.isArray(s.plates) ? PLATES.filter(p => s.plates.includes(p)) : d.settings.plates,
      backup: isDay(String(s.backup)) ? s.backup : null,
    },
    timer: t && Number.isFinite(t.end) && t.total > 0 ? { end: t.end, total: t.total, rang: !!t.rang } : null,
  };
}

function load() {
  const text = localStorage.getItem(KEY);
  if (!text) return defaults();
  try { return normalize(JSON.parse(text)); } catch {
    localStorage.setItem(KEY + '-broken', text); // 読めないデータも消さずに残す
    setTimeout(() => ask({ title: '記録を読み込めませんでした', body: '元のデータは端末内に残してあります。バックアップがあれば、設定から復元してください。', ok: '閉じる', cancel: null }));
    return defaults();
  }
}
let state = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch {
    ask({ title: '保存できませんでした', body: '端末の空き容量が足りない可能性があります。設定からバックアップを書き出してください。', ok: '閉じる', cancel: null });
    return false;
  }
}

/* ---------- 計算 ---------- */
const exOf = id => state.exercises.find(e => e.id === id);
const filled = l => l.sets.length > 0 || l.min > 0;
const logOf = (ex, date) => state.logs.find(l => l.ex === ex && l.date === date);
const logsOf = ex => state.logs.filter(l => l.ex === ex && filled(l));
const logsOn = date => state.logs.filter(l => l.date === date && (filled(l) || l.memo));
const prevOf = (ex, date) => logsOf(ex).filter(l => l.date < date).at(-1);
// 推定1RM（オコナー式：重量 ×（1 + 0.025 × 回数））。1回のときは挙げた重量そのもの。回数が多いとずれが大きいので12回までに限る
const e1rm = s => (s.w > 0 && s.r >= 1 && s.r <= 12 ? (s.r === 1 ? s.w : s.w * (1 + 0.025 * s.r)) : 0);
const volume = l => l.sets.reduce((a, s) => a + s.w * s.r, 0);
const topSet = l => l.sets.reduce((a, s) => (!a || s.w > a.w || (s.w === a.w && s.r > a.r) ? s : a), null);
const maxBy = (arr, f) => arr.reduce((a, x) => Math.max(a, f(x)), 0);
const weightOn = date => state.body.filter(b => b.date <= date).at(-1)?.kg;
const gearText = ex => (ex.gear ? GEARS[ex.gear][0] + (ex.bar ? ` ${fmt(ex.bar)}kg` : '') : '');
const partTag = ex => `<span class="part" style="background:${PART_COLOR[ex.part]}">${ex.part}</span>`;
const fullName = ex => ex.name + (ex.gear && ex.gear !== 'other' ? `（${GEARS[ex.gear][0]}）` : '');
const setText = (ex, s) => (ex.type === 'bw' ? (s.w ? `+${fmt(s.w)}kg×${s.r}` : `${s.r}回`) : `${fmt(s.w)}kg×${s.r}`);
const logText = (ex, l) => (ex.type === 'cardio' ? `${fmt(l.min)}分${l.km ? ` ${fmt(l.km)}km` : ''}` : l.sets.length ? setText(ex, topSet(l)) : 'メモ');

function touchLog(ex, date) {
  let l = logOf(ex, date);
  if (!l) { l = { id: uid(), ex, date, sets: [], min: 0, km: 0, memo: '' }; state.logs.push(l); state.logs.sort(byDate); }
  return l;
}
const sweep = () => { state.logs = state.logs.filter(l => filled(l) || l.memo.trim()); };

// 生活の記録。就寝は「その日の朝までの眠り」として、起きた日の記録に入れる
const lifeOn = date => state.life.find(x => x.date === date);
function setLife(date, change) {
  let x = lifeOn(date);
  if (!x) { x = { date, bed: '', wake: '', protein: [], food: Object.fromEntries(Object.keys(MEALS).map(k => [k, ''])) }; state.life.push(x); state.life.sort(byDate); }
  change(x); state.life = state.life.filter(lived);
}
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
const sleepMin = x => (x?.bed && x.wake ? (mins(x.wake) - mins(x.bed) + 1440) % 1440 : 0);
const hm = n => `${Math.floor(n / 60)}時間${Math.round(n) % 60 ? `${Math.round(n) % 60}分` : ''}`;
const sleepText = x => { return x?.bed && x.wake ? hm(sleepMin(x)) : '就寝と起床を入れると出ます'; };

// 新しいセットが、それまでの自己ベストを超えたか
function newBest(ex, set, others) {
  if (!others.length) return '';
  if (ex.type === 'bw') return others.some(s => s.w >= set.w && s.r >= set.r) ? '' : '自己ベスト';
  if (set.w > maxBy(others, s => s.w)) return '最大重量を更新';
  const base = maxBy(others, e1rm);
  return base && e1rm(set) > base + 1e-9 ? '推定1RMを更新' : '';
}

// 片側に付けるプレート。ぴったり作れないときは足りない分を rest で返す
function plateSide(total, bar) {
  const side = (total - bar) / 2, have = state.settings.plates;
  let best = { list: [], rest: side };
  have.forEach((_, i) => {
    let rest = side; const list = [];
    for (const p of have.slice(i)) while (rest >= p - 1e-9) { list.push(p); rest -= p; }
    if (rest < best.rest - 1e-9) best = { list, rest };
  });
  return best;
}
function plateView(ex, w) {
  if (!PLATED.includes(ex.gear) || w == null) return '';
  if (w < ex.bar) return `<p class="sub">バー（${fmt(ex.bar)}kg）より軽い重量です</p>`;
  const { list, rest } = plateSide(w, ex.bar);
  const width = Math.max(260, 110 + list.reduce((a, p) => a + PLATE_LOOK[p][2] + 2, 0));
  let x = 62, s = `<rect x="0" y="39" width="52" height="6" fill="#8b8f94"/><rect x="52" y="30" width="8" height="24" rx="2" fill="#c9ccd0"/><rect x="60" y="36" width="${width - 62}" height="12" rx="2" fill="#8b8f94"/>`;
  for (const p of list) {
    const [c, h, t] = PLATE_LOOK[p];
    s += `<rect x="${x}" y="${42 - h / 2}" width="${t}" height="${h}" rx="3" fill="${c}"/>`; x += t + 2;
  }
  const text = (list.length ? `片側 ${list.map(fmt).join(' + ')}` : ex.bar ? 'バーのみ' : 'プレートなし') + (rest > 0.01 ? `（片側あと${fmt(rest)}kgは作れません）` : '');
  return `<svg viewBox="0 0 ${width} 84" aria-hidden="true">${s}</svg><p class="sub">${text}</p>`;
}

/* ---------- 画面の状態 ---------- */
let day = today(), filter = 'home', month = today().slice(0, 7), picked = today();
let grow = { ex: null, metric: null, span: 90 }, bodySpan = 90, bodyDate = today(), lifeDay = today(), lifeSpan = 90, snackOpen = ''; // snackOpen：「＋ 間食」で開いた欄（日付と場所）
let draft = null, route = [], chart = null, lastToday = today(), hiddenAt = 0;
const go = h => { if (location.hash === h) render(); else location.hash = h; };

/* ---------- 各画面 ---------- */
function viewToday() {
  const logs = logsOn(day), isToday = day === today();
  const sets = logs.reduce((a, l) => a + l.sets.length, 0), vol = logs.reduce((a, l) => a + volume(l), 0), mins = logs.reduce((a, l) => a + l.min, 0);
  const shown = state.exercises.filter(e => (filter === 'home' ? e.home : e.part === filter && !logs.some(l => l.ex === e.id))); // よく使う種目は、記録した後も隠さない
  const old = state.logs.length >= 20 && (!state.settings.backup || dayNo(today()) - dayNo(state.settings.backup) > 30);
  return `
  <div class="head">
    <div class="grow"><p class="sub">${isToday ? '今日' : day < today() ? ago(day, today()) : 'これからの日付'}</p>
      <h1 class="date-big num">${md(day)} ${DOW[toDate(day).getDay()]}</h1></div>
    ${isToday ? '' : '<button class="chip" data-act="day" data-n="0">今日へ</button>'}
    <button class="icon-btn" data-act="day" data-n="-1" aria-label="前の日">${ICON.left}</button>
    <button class="icon-btn" data-act="day" data-n="1" aria-label="次の日" ${isToday ? 'disabled' : ''}>${ICON.right}</button>
  </div>
  ${old ? '<div class="panel" style="margin-bottom:14px"><p>しばらくバックアップをしていません。</p><a href="#/settings" style="color:var(--accent)">設定で書き出す</a></div>' : ''}
  ${logs.length ? `
    <div class="totals"><span><b class="num">${sets}</b>セット</span>${vol ? `<span><b class="num">${big(vol)}</b>kg</span>` : ''}${mins ? `<span><b class="num">${fmt(mins)}</b>分</span>` : ''}</div>
    <div class="list" style="margin-bottom:24px">${logs.map(l => logRow(l, day)).join('')}</div>` : ''}
  <div class="chips" role="group" aria-label="種目の絞り込み">${['home', ...PARTS].map(p => `<button class="chip" data-act="filter" data-p="${p}" aria-pressed="${filter === p}">${p === 'home' ? 'よく使う' : p}</button>`).join('')}</div>
  ${shown.length ? `<div class="list">${shown.map(e => {
    const p = prevOf(e.id, day), done = logs.find(l => l.ex === e.id && filled(l));
    return `<button class="item ${done ? 'done' : ''}" data-act="open" data-ex="${e.id}" data-date="${day}">${partTag(e)}<span class="grow"><span class="name">${esc(e.name)}</span>${e.gear ? `<br><span class="sub">${GEARS[e.gear][0]}</span>` : ''}</span>
      <span class="val num">${done ? `${logText(e, done)}<small>記録済み</small>` : p ? `${logText(e, p)}<small>${ago(p.date, day)}</small>` : '<small>記録なし</small>'}</span></button>`;
  }).join('')}</div>` : `<p class="empty">${filter === 'home' ? '「よく使う」の種目はありません。設定の「種目の編集と並べ替え」でチェックすると出ます。' : 'この部位の残りの種目はありません。'}</p>`}
  <button class="btn wide" style="margin-top:14px" data-act="edit-ex" data-ex="new">種目を追加</button>`;
}
function logRow(l, date) {
  const ex = exOf(l.ex);
  const note = ex.type === 'cardio' ? '' : l.sets.length ? `${l.sets.length}セット` : '';
  return `<button class="item done" data-act="open" data-ex="${ex.id}" data-date="${date}">${partTag(ex)}<span class="grow"><span class="name">${esc(ex.name)}</span>${ex.gear ? `<br><span class="sub">${GEARS[ex.gear][0]}</span>` : ''}${l.memo.trim() ? `<br><span class="sub">${esc(l.memo.trim().slice(0, 60))}</span>` : ''}</span>
    <span class="val num">${logText(ex, l)}${note ? `<small>${note}</small>` : ''}</span></button>`;
}

function startDraft(ex, date) {
  const log = logOf(ex.id, date), prev = prevOf(ex.id, date);
  if (ex.type === 'cardio') { draft = { key: ex.id + date, min: log?.min ? fmt(log.min) : '', km: log?.km ? fmt(log.km) : '' }; return; }
  const s = log?.sets.at(-1) || prev?.sets[0];
  draft = { key: ex.id + date, w: s ? fmt(s.w) : ex.type === 'bw' ? '0' : ex.bar ? fmt(ex.bar) : '', r: s ? String(s.r) : '', rpe: null, edit: null };
}
const stepper = (k, label, unit, mode, ph = '') => `
  <div class="step-row"><button data-act="step" data-k="${k}" data-n="-1" aria-label="${label}を減らす">−</button>
  <label class="field"><input data-in="${k}" inputmode="${mode}" enterkeyhint="done" autocomplete="off" maxlength="7" value="${esc(draft[k])}" placeholder="${ph}" aria-label="${label}"><span>${unit}</span></label>
  <button data-act="step" data-k="${k}" data-n="1" aria-label="${label}を増やす">＋</button></div>`;

function viewExercise(id, date) {
  const ex = exOf(id);
  if (!ex || !isDay(date || '')) return '<p class="empty">種目が見つかりません。</p><a href="#/" class="btn">記録へ戻る</a>';
  if (!draft || draft.key !== id + date) startDraft(ex, date);
  const log = logOf(id, date), prev = prevOf(id, date), all = logsOf(id), sets = all.flatMap(l => l.sets);
  const head = `<div class="head sub-page"><button class="icon-btn" data-act="back" aria-label="戻る">${ICON.left}</button>
    <div class="grow"><h1>${esc(ex.name)}</h1><p class="sub" ${date === today() ? '' : 'style="color:var(--accent)"'}>${mdw(date)}${date === today() ? '' : ' の記録を編集中'}${ex.gear ? `　${gearText(ex)}` : ''}</p></div>
    <button class="icon-btn" data-act="edit-ex" data-ex="${id}" aria-label="種目を編集">${ICON.edit}</button></div>`;
  const memo = `<h2>メモ</h2><textarea data-in="memo" aria-label="メモ" maxlength="2000" placeholder="フォームの気づき、体の調子など">${esc(log?.memo)}</textarea>`;

  if (ex.type === 'cardio') return `${head}
    <div class="facts"><div class="panel"><p class="sub">前回${prev ? `・${ago(prev.date, date)}` : ''}</p><p class="big num">${prev ? logText(ex, prev) : 'なし'}</p></div>
    <div class="panel"><p class="sub">最長</p><p class="big num">${all.length ? fmt(maxBy(all, l => l.min)) + '分' : 'なし'}</p></div></div>
    <div class="panel entry">${stepper('min', '時間', '分', 'decimal', '0')}${stepper('km', '距離', 'km', 'decimal', '任意')}
      <button class="btn main wide" style="margin-top:16px" data-act="save-cardio">${log?.min ? '更新する' : '記録する'}</button></div>
    ${log?.min ? '<button class="btn danger wide" style="margin-top:10px" data-act="del-cardio">この記録を削除</button>' : ''}${memo}`;

  const bw = ex.type === 'bw', editing = draft.edit != null, maxW = maxBy(sets, s => s.w), rm = maxBy(sets, e1rm);
  const best = !sets.length ? 'なし' : bw ? (maxW ? `+${fmt(maxW)}kg` : `${maxBy(sets, s => s.r)}回`) : `${fmt(maxW)}kg`;
  return `${head}
  <div class="facts">
    <div class="panel"><p class="sub">ベスト</p><p class="big num">${best}</p>${bw && maxW ? `<p class="sub">最大 ${maxBy(sets, s => s.r)}回</p>` : ''}</div>
    <div class="panel"><p class="sub">${bw ? '前回の合計' : '推定1RM'}</p><p class="big num">${bw ? (prev ? `${prev.sets.reduce((a, s) => a + s.r, 0)}回` : 'なし') : rm ? `${fmt1(rm)}kg` : 'なし'}</p></div>
  </div>
  ${prev ? `<p class="sub" style="margin-top:14px">前回 ${mdw(prev.date)}　押すと下に入ります</p>
    <div class="copy">${prev.sets.map((s, i) => `<button class="num" data-act="copy" data-i="${i}">${setText(ex, s)}</button>`).join('')}</div>
    ${prev.memo.trim() ? `<p class="sub" style="margin-top:8px">前回のメモ：${esc(prev.memo.trim())}</p>` : ''}` : ''}
  <div class="panel entry">
    <div class="plates" id="plates">${plateView(ex, num(draft.w, 0, 1000))}</div>
    ${stepper('w', bw ? '加重' : '重量', 'kg', 'decimal', '0')}${stepper('r', '回数', '回', 'numeric', '0')}
    <div class="rpe" role="group" aria-label="RPE（きつさ）"><span class="sub">RPE</span>${[6, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(n => `<button class="num" data-act="rpe" data-n="${n}" aria-pressed="${draft.rpe === n}">${n}</button>`).join('')}</div>
    <button class="btn main wide" data-act="save-set">${editing ? `セット${draft.edit + 1}を更新` : `セット${(log?.sets.length || 0) + 1}を記録`}</button>
    ${editing ? '<div class="row" style="margin-top:10px"><button class="btn grow" data-act="cancel-edit">やめる</button><button class="btn danger grow" data-act="del-set">このセットを削除</button></div>' : ''}
  </div>
  ${log?.sets.length ? `<h2>この日のセット（合計 ${log.sets.reduce((a, s) => a + s.r, 0)}回${volume(log) ? `・${big(volume(log))}kg` : ''}）</h2>
  <div class="list">${log.sets.map((s, i) => `<button class="item set ${draft.edit === i ? 'editing' : ''}" data-act="edit-set" data-i="${i}" aria-label="セット${i + 1}を編集 ${setText(ex, s)}">
    <span class="no num">${i + 1}</span><span class="w num grow">${setText(ex, s)}</span>${s.rpe ? `<span class="sub">RPE ${s.rpe}</span>` : ''}${!bw && e1rm(s) && e1rm(s) === rm && all.length > 1 && log.sets.findIndex(t => e1rm(t) === rm) === i ? '<span class="tag">ベスト</span>' : ''}</button>`).join('')}</div>` : ''}
  <button class="btn wide" style="margin-top:14px" data-act="rest">休憩タイマーを始める</button>${memo}`;
}

function viewHistory() {
  const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1), count = new Date(y, m, 0).getDate();
  const logs = logsOn(picked), days = new Set(state.logs.filter(l => l.date.startsWith(month) && filled(l)).map(l => l.date));
  let cells = [...DOW].map(d => `<span class="dow">${d}</span>`).join('') + '<span></span>'.repeat(first.getDay());
  for (let i = 1; i <= count; i++) {
    const d = `${month}-${String(i).padStart(2, '0')}`;
    const ps = PARTS.filter(p => logsOn(d).some(l => exOf(l.ex).part === p));
    cells += `<button class="num ${days.has(d) ? 'has' : ''} ${d === today() ? 'today' : ''}" data-act="pick" data-d="${d}" aria-pressed="${d === picked}" aria-label="${m}月${i}日 ${ps.join('・') || '記録なし'}">${i}<small>${ps.slice(0, 3).map(p => PART_SHORT[p]).join('')}</small></button>`;
  }
  return `<div class="head cal-head"><h1>${y}年${m}月 <span class="sub">${days.size}日トレーニング</span></h1>
    <button class="icon-btn" data-act="month" data-n="-1" aria-label="前の月">${ICON.left}</button><button class="icon-btn" data-act="month" data-n="1" aria-label="次の月">${ICON.right}</button></div>
  <div class="cal">${cells}</div>
  <h2 class="cal-day">${mdw(picked)}</h2>
  ${logs.length ? `<div class="list">${logs.map(l => logRow(l, picked)).join('')}</div>` : '<p class="empty" style="padding:4px 0 12px">記録はありません。</p>'}
  ${picked <= today() ? '<button class="btn wide" style="margin-top:12px" data-act="add-on">トレーニングを追加</button>' : ''}
  ${lifeCard(picked)}`;
}

const METRICS = {
  weight: { max: ['最大重量', 'kg', l => maxBy(l.sets, s => s.w)], rm: ['推定1RM', 'kg', l => maxBy(l.sets, e1rm)], vol: ['総挙上量', 'kg', volume] },
  bw: { reps: ['最大回数', '回', l => maxBy(l.sets, s => s.r)], total: ['合計回数', '回', l => l.sets.reduce((a, s) => a + s.r, 0)], max: ['最大加重', 'kg', l => maxBy(l.sets, s => s.w)] },
  cardio: { min: ['時間', '分', l => l.min], km: ['距離', 'km', l => l.km] },
};
const segs = (act, list, cur) => `<div class="seg" role="group">${list.map(([v, t]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
const SPANS = [[30, '1か月'], [90, '3か月'], [365, '1年'], [0, '全期間']];
const inSpan = (pts, span) => (span ? pts.filter(p => p.date > addDays(today(), -span)) : pts);
const show = (v, unit) => `${unit === 'kg' && v >= 1000 ? big(v) : fmt(Math.round(v * 10) / 10)}`;

function viewGrowth() {
  const used = state.exercises.filter(e => logsOf(e.id).length);
  if (!used.length) return '<div class="head"><h1>成長</h1></div><p class="empty">記録がたまると、種目ごとの伸びがここに出ます。</p><a href="#/" style="color:var(--accent)">記録をつける</a>';
  if (!used.some(e => e.id === grow.ex)) grow.ex = state.logs.filter(filled).at(-1).ex;
  const ex = exOf(grow.ex), ms = METRICS[ex.type];
  if (!Object.hasOwn(ms, grow.metric)) grow.metric = Object.keys(ms)[0];
  const [label, unit, f] = ms[grow.metric], logs = logsOf(ex.id);
  const pts = logs.map(l => ({ date: l.date, v: f(l) })).filter(p => p.v > 0), sel = inSpan(pts, grow.span);
  const best = pts.reduce((a, p) => (!a || p.v > a.v ? p : a), null);
  const ratio = best && ex.type === 'weight' && grow.metric !== 'vol' && weightOn(best.date);
  return `<div class="head"><h1>成長</h1></div>
  <select data-in="grow-ex" aria-label="種目">${PARTS.map(p => { const l = used.filter(e => e.part === p); return l.length ? `<optgroup label="${p}">${l.map(e => `<option value="${e.id}" ${e.id === ex.id ? 'selected' : ''}>${esc(fullName(e))}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>
  ${segs('metric', Object.entries(ms).map(([k, v]) => [k, v[0]]), grow.metric)}
  ${chartView(sel, label, unit)}
  ${segs('span', SPANS, grow.span)}
  ${best ? `<div class="facts"><div class="panel"><p class="sub">${label}のベスト</p><p class="big num">${show(best.v, unit)}${unit}</p><p class="sub">${ymd(best.date)}</p></div>
  <div class="panel"><p class="sub">${ratio ? '体重比' : '記録した日数'}</p><p class="big num">${ratio ? `${(best.v / ratio).toFixed(2)}倍` : `${logs.length}日`}</p>${ratio ? `<p class="sub">体重 ${fmt(ratio)}kg</p>` : ''}</div></div>` : ''}
  ${grow.metric === 'rm' ? '<p class="sub fine">推定1RMは、12回以下のセットからオコナー式で計算した目安です。</p>' : ''}
  <h2>記録の一覧</h2><div class="list">${logs.slice(-30).reverse().map(l => `<button class="item" data-act="open" data-ex="${ex.id}" data-date="${l.date}"><span class="grow">${ymd(l.date)}</span><span class="num val">${f(l) ? show(f(l), unit) + unit : '－'}</span></button>`).join('')}</div>`;
}

function viewBody() {
  const sel = inSpan(state.body.map(b => ({ date: b.date, v: b.kg })), bodySpan), cur = state.body.find(b => b.date === bodyDate);
  return `<div class="head"><h1>体重</h1></div>
  <div class="panel"><div class="row"><input class="text grow" type="date" data-in="body-date" max="${today()}" value="${bodyDate}" aria-label="日付" style="background:var(--raise)">
    <input class="text num" id="body-kg" inputmode="decimal" autocomplete="off" maxlength="6" placeholder="${state.body.length ? fmt(state.body.at(-1).kg) : '60.0'}" value="${cur ? fmt(cur.kg) : ''}" aria-label="体重kg" style="width:96px;background:var(--raise);text-align:right;font-size:20px"><span>kg</span></div>
    <button class="btn main wide" style="margin-top:12px" data-act="save-body">${cur ? '更新する' : '記録する'}</button></div>
  ${state.body.length ? `<div style="height:14px"></div>${chartView(sel, '体重', 'kg')}${segs('body-span', SPANS, bodySpan)}
  <h2>記録の一覧</h2><div class="list">${state.body.slice(-60).reverse().map(b => `<div class="item"><span class="grow">${ymd(b.date)}</span><span class="val num">${fmt(b.kg)}kg</span><button class="icon-btn" data-act="del-body" data-d="${b.date}" aria-label="${ymd(b.date)}の体重を削除">${ICON.close}</button></div>`).join('')}</div>`
    : '<p class="empty">体重を記録すると、成長の画面で体重比も見られます。</p>'}`;
}

function lifeCard(date) {
  const x = lifeOn(date), edit = date <= today() ? `<button class="btn wide" style="margin-top:12px" data-act="life-on">睡眠・食事を${x ? '編集' : '記録'}</button>` : '';
  if (!x) return edit;
  const rows = [x.bed || x.wake ? ['睡眠', `${x.bed || '－'} → ${x.wake || '－'}${sleepMin(x) ? `（${sleepText(x)}）` : ''}`] : null, x.protein.length ? ['プロテイン', x.protein.join('、')] : null, ...Object.entries(MEALS).map(([k, t]) => (x.food[k].trim() ? [t, x.food[k].trim()] : null))].filter(Boolean);
  return `<h2>睡眠・食事</h2><dl class="panel life">${rows.map(([t, v]) => `<dt>${t}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${edit}`;
}

function viewLife() {
  const x = lifeOn(lifeDay), isToday = lifeDay === today();
  const pts = state.life.map(l => ({ date: l.date, v: sleepMin(l) / 60 })).filter(p => p.v > 0), sel = inSpan(pts, lifeSpan);
  const time = (k, t) => `<label><span class="sub">${t}</span><input class="text num" type="time" data-in="life-time" data-k="${k}" value="${x?.[k] || ''}"></label>`;
  return `<div class="head"><div class="grow"><p class="sub">${isToday ? '今日の生活' : ago(lifeDay, today())}</p><h1 class="date-big num">${md(lifeDay)} ${DOW[toDate(lifeDay).getDay()]}</h1></div>
    ${isToday ? '' : '<button class="chip" data-act="life-day" data-n="0">今日へ</button>'}
    <button class="icon-btn" data-act="life-day" data-n="-1" aria-label="前の日">${ICON.left}</button><button class="icon-btn" data-act="life-day" data-n="1" aria-label="次の日" ${isToday ? 'disabled' : ''}>${ICON.right}</button></div>
  <h2 style="margin-top:0">睡眠</h2><div class="panel">
    <div class="times">${time('bed', '就寝（前の晩）')}${time('wake', '起床')}</div>
    <p style="margin-top:12px"><span class="sub">睡眠時間</span> <b class="num" id="sleep">${sleepText(x)}</b></p></div>
  <h2>プロテインを飲んだ時刻</h2><div class="panel protein">${[...(x?.protein || []), ...(x?.protein.length && !snackOpen.includes(lifeDay + 'p ') ? [] : [''])].map((t, i) => `<div class="row"><input class="text num" type="time" data-in="protein" value="${t}" aria-label="プロテイン ${i + 1}回目の時刻"><button class="icon-btn" data-act="del-protein" data-i="${i}" aria-label="${i + 1}回目を削除" ${t ? '' : 'hidden'}>${ICON.close}</button></div>`).join('')}
    <button class="add-snack" data-act="add-protein">＋ 時刻を追加</button></div>
  <h2>食べたもの</h2><div class="panel meals">${Object.entries(MEALS).map(([k, t]) => SNACKS[k] && !x?.food[k] && !snackOpen.includes(lifeDay + k + ' ') ? `<button class="add-snack" data-act="snack" data-k="${k}" aria-label="${SNACKS[k]}に間食の欄を追加">＋ 間食</button>` : `<label class="meal"><span class="sub">${t}</span><textarea rows="1" maxlength="1000" data-in="food" data-k="${k}"${SNACKS[k] ? ` aria-label="間食（${SNACKS[k]}）"` : ''}>${esc(x?.food[k])}</textarea></label>`).join('')}</div>
  <button class="btn main wide" style="margin-top:14px" data-act="save-life">登録する</button>
  <h2>睡眠時間の推移</h2>${chartView(sel, '睡眠時間', '時間')}${segs('life-span', SPANS, lifeSpan)}
  ${sel.length ? `<p class="sub">この期間の平均 ${hm(Math.round(sel.reduce((a, p) => a + p.v, 0) / sel.length * 60))}（${sel.length}日分）</p>` : ''}`;
}
const proteinTimes = skip => [...document.querySelectorAll('[data-in=protein]')].filter((_, i) => i !== skip).map(e => e.value).filter(isTime).sort(); // 画面に出ている時刻
const fitText = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; }; // 書いた量に合わせて欄を伸ばす

function viewSettings() {
  const s = state.settings;
  return `<div class="head"><h1>設定</h1></div>
  <button class="btn wide" data-act="go" data-h="#/exercises">種目の編集と並べ替え</button>
  <h2>休憩タイマー</h2><div class="list">
    <label class="setting"><span class="grow">休憩の長さ</span><select data-in="rest">${[30, 45, 60, 90, 120, 150, 180, 240, 300].map(n => `<option value="${n}" ${n === s.rest ? 'selected' : ''}>${Math.floor(n / 60) ? Math.floor(n / 60) + '分' : ''}${n % 60 ? (n % 60) + '秒' : ''}</option>`).join('')}</select></label>
    <label class="setting"><span class="grow">セットを記録したら自動で始める</span><input type="checkbox" class="check" data-in="autoRest" ${s.autoRest ? 'checked' : ''}></label>
    <label class="setting"><span class="grow">終わったら音を鳴らす</span><input type="checkbox" class="check" data-in="sound" ${s.sound ? 'checked' : ''}></label></div>
  <p class="sub" style="margin-top:8px">音が鳴るのは、アプリを開いている間だけです。iPhoneの消音モードでは鳴りません。</p>
  <h2>ジムにあるプレート（kg）</h2><div class="plate-set">${PLATES.map(p => `<button class="chip num" data-act="plate" data-p="${p}" aria-pressed="${s.plates.includes(p)}">${p}</button>`).join('')}</div>
  <h2>データ</h2><div class="stack">
    <button class="btn" data-act="backup">バックアップを書き出す</button><button class="btn" data-act="restore">バックアップから復元する</button>
    <button class="btn" data-act="csv">トレーニングをCSVで書き出す</button><button class="btn" data-act="csv-body">体重をCSVで書き出す</button><button class="btn" data-act="csv-life">睡眠・食事をCSVで書き出す</button></div>
  <p class="sub" style="margin-top:10px">最後のバックアップ：${s.backup ? ymd(s.backup) : 'まだありません'}<br>記録はこの端末の中だけにあります。アプリを消すと記録も消えるため、月1回ほど書き出しておくと安心です。</p>
  <button class="btn danger wide" style="margin-top:24px" data-act="wipe">すべての記録を消す</button>
  <p class="sub" style="margin-top:20px;text-align:center">バージョン ${VERSION}</p>`;
}

function viewExercises() {
  return `<div class="head sub-page"><button class="icon-btn" data-act="back" aria-label="戻る">${ICON.left}</button><h1>種目の編集</h1></div>
  <p class="sub" style="margin-bottom:12px">チェックした種目は「よく使う」に入り、一番上に移ります。</p>
  <div class="list">${state.exercises.map((e, i) => `<div class="item" style="padding-right:4px;gap:4px"><input type="checkbox" class="check" data-in="home" data-ex="${e.id}" ${e.home ? 'checked' : ''} aria-label="${esc(e.name)}をよく使うに出す">
    <button class="grow" style="text-align:left;padding:8px" data-act="edit-ex" data-ex="${e.id}"><span class="name">${esc(e.name)}</span><br><span class="sub">${e.part}${e.gear ? `・${gearText(e)}` : ''}</span></button>
    <button class="icon-btn" data-act="move" data-ex="${e.id}" data-n="-1" aria-label="${esc(e.name)}を上へ" ${state.exercises[i - 1]?.home === e.home ? '' : 'disabled'}>${ICON.up}</button>
    <button class="icon-btn" data-act="move" data-ex="${e.id}" data-n="1" aria-label="${esc(e.name)}を下へ" ${state.exercises[i + 1]?.home === e.home ? '' : 'disabled'}>${ICON.down}</button></div>`).join('')}</div>
  <button class="btn wide" style="margin-top:14px" data-act="edit-ex" data-ex="new">種目を追加</button>`;
}

function viewEdit(id) {
  const ex = id === 'new' ? { name: '', part: PARTS.includes(filter) ? filter : '胸', type: filter === '有酸素' ? 'cardio' : 'weight', gear: 'bar', bar: 20, step: 2.5, home: true } : exOf(id);
  if (!ex) return '<p class="empty">種目が見つかりません。</p>';
  const locked = id !== 'new' && logsOf(id).length > 0;
  const opt = (v, t, cur) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`;
  const cur = ex.gear || 'bar', curBar = ex.gear ? ex.bar : 20;
  const gears = Object.entries(GEARS).map(([k, [t, b]]) => [`${k}:${b}`, t + (b ? `（${b}kg）` : '')]);
  // 前に別の重さのバーを設定していた種目は、その重さも選べるように残す
  if (['bar', 'ez'].includes(cur) && curBar !== GEARS[cur][1]) gears.unshift([`${cur}:${curBar}`, `${GEARS[cur][0]}（${fmt(curBar)}kg）`]);
  const smith = cur === 'smith' ? curBar : 0, smiths = [...new Set([0, 5, 7.5, 10, 12.5, 15, 20, smith])].sort((a, b) => a - b), steps = [...new Set([0.5, 1, 2, 2.5, 5, 10, ex.step])].sort((a, b) => a - b);
  return `<div class="head sub-page"><button class="icon-btn" data-act="back" aria-label="戻る">${ICON.left}</button><h1>${id === 'new' ? '種目を追加' : '種目を編集'}</h1></div>
  <label class="lab"><span>名前</span><input class="text" id="f-name" maxlength="60" value="${esc(ex.name)}" placeholder="例：ヒップスラスト"></label>
  <label class="lab"><span>部位</span><select id="f-part">${PARTS.map(p => opt(p, p, ex.part)).join('')}</select></label>
  <label class="lab"><span>記録のしかた${locked ? '（記録があるため変更できません）' : ''}</span><select id="f-type" data-in="f-type" ${locked ? 'disabled' : ''}>${Object.entries(TYPES).map(([k, t]) => opt(k, t, ex.type)).join('')}</select></label>
  <label class="lab" data-for="weight" ${ex.type === 'weight' ? '' : 'hidden'}><span>器具</span><select id="f-gear" data-in="f-gear">${gears.map(([v, t]) => opt(v, t, cur === 'smith' ? 'smith:0' : `${cur}:${curBar}`)).join('')}</select></label>
  <label class="lab" id="f-smith-row" ${ex.type === 'weight' && cur === 'smith' ? '' : 'hidden'}><span>スミスマシンのバーの重さ（記録する重量に含める分）</span><select id="f-smith">${smiths.map(b => opt(b, b ? `${fmt(b)}kg` : '含めない（プレートの重さだけ記録）', smith)).join('')}</select></label>
  <label class="lab" data-for="weight bw" ${ex.type === 'cardio' ? 'hidden' : ''}><span>＋と−で増減する重さ</span><select id="f-step">${steps.map(b => opt(b, `${fmt(b)}kg`, ex.step)).join('')}</select></label>
  <label class="row" style="margin-bottom:24px;min-height:44px"><input type="checkbox" class="check" id="f-home" ${ex.home ? 'checked' : ''}><span>「よく使う」に出す</span></label>
  <button class="btn main wide" data-act="save-ex" data-ex="${id}">保存する</button>
  ${id === 'new' ? '' : `<button class="btn danger wide" style="margin-top:10px" data-act="del-ex" data-ex="${id}">この種目を削除</button>`}`;
}

/* ---------- グラフ ---------- */
function chartView(pts, label, unit) {
  chart = null;
  if (!pts.length) return '<div class="panel empty" style="padding:28px 16px">この期間の記録はありません。</div>';
  const W = Math.min(innerWidth, 560) - 56, H = 190, L = 40, R = 14, T = 10, B = 24;
  let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
  const raw = Math.max((hi - lo) / 3, hi * 0.01, 0.1), mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * mag).find(k => k >= raw);
  lo = Math.max(0, Math.floor(lo / step - 0.001) * step); hi = Math.ceil(hi / step + 0.001) * step;
  const a = dayNo(pts[0].date), b = dayNo(pts.at(-1).date);
  const x = d => (a === b ? (L + W - R) / 2 : L + ((dayNo(d) - a) / (b - a)) * (W - L - R)), y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const P = pts.map(p => ({ ...p, x: x(p.date), y: y(p.v) }));
  let g = '';
  for (let i = 0; i <= Math.round((hi - lo) / step); i++) { const v = lo + i * step; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#373b41"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v >= 10000 ? fmt(v / 1000) + 'k' : fmt(v)}</text>`; }
  const long = b - a > 300, dl = d => (long ? ymd(d).slice(2) : md(d));
  g += a === b ? `<text x="${P[0].x}" y="${H - 5}" text-anchor="middle">${dl(pts[0].date)}</text>` : `<text x="${L}" y="${H - 5}">${dl(pts[0].date)}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${dl(pts.at(-1).date)}</text>`;
  const dots = P.length <= 30 ? P.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#f6c624" stroke="#1b1d20" stroke-width="2"/>`).join('') : '';
  chart = { P, unit, W };
  const z = P.at(-1);
  return `<div class="panel chart" id="chart"><div class="read"><span class="sub">${label}</span><span><b class="num" id="c-val">${show(z.v, unit)}</b> ${unit} <span class="sub" id="c-date">${ymd(z.date)}</span></span></div>
  <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}の推移。${ymd(P[0].date)}の${show(P[0].v, unit)}${unit}から、${ymd(z.date)}の${show(z.v, unit)}${unit}まで">${g}
  <path d="M${P.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}" fill="none" stroke="#f6c624" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}
  <line id="c-line" x1="${z.x}" x2="${z.x}" y1="${T}" y2="${H - B}" stroke="#a9abad" stroke-dasharray="2 3"/><circle id="c-dot" cx="${z.x}" cy="${z.y}" r="6" fill="#f4f1ea" stroke="#1b1d20" stroke-width="2"/></svg></div>`;
}
function readChart(e) {
  const svg = e.target.closest?.('#chart svg');
  if (!svg || !chart) return;
  const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * chart.W;
  const p = chart.P.reduce((a, q) => (Math.abs(q.x - px) < Math.abs(a.x - px) ? q : a));
  $('#c-val').textContent = show(p.v, chart.unit); $('#c-date').textContent = ymd(p.date);
  $('#c-line').setAttribute('x1', p.x); $('#c-line').setAttribute('x2', p.x);
  $('#c-dot').setAttribute('cx', p.x); $('#c-dot').setAttribute('cy', p.y);
}
document.addEventListener('pointerdown', readChart);
document.addEventListener('pointermove', readChart);

/* ---------- 描画 ---------- */
const TABS = [
  ['', '記録', '<path d="M3 12h18M6 7v10M18 7v10M9 9v6M15 9v6"/>'],
  ['history', '履歴', '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'],
  ['growth', '成長', '<path d="M4 18l5-6 4 3 7-9"/><path d="M15 6h5v5"/>'],
  ['body', '体重', '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10a5.5 5.5 0 018 0M12 11l1.5-2"/>'],
  ['life', '生活', '<path d="M4 11l8-7 8 7v8a1 1 0 01-1 1H5a1 1 0 01-1-1zM10 20v-6h4v6"/>'],
  ['settings', '設定', '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'],
];
const PARENT = { ex: '', exercises: 'settings', edit: 'settings' };
function render() {
  const [p = '', a, b] = route;
  const views = { '': viewToday, ex: () => viewExercise(a, b), history: viewHistory, growth: viewGrowth, body: viewBody, life: viewLife, settings: viewSettings, exercises: viewExercises, edit: () => viewEdit(a) };
  const y = $('#app').scrollTop;
  $('#app').innerHTML = (Object.hasOwn(views, p) ? views[p] : viewToday)();
  document.querySelectorAll('.meal textarea').forEach(fitText);
  $('#app').scrollTop = y;
  const cur = PARENT[p] ?? p;
  $('#tabs').innerHTML = TABS.map(([h, t, i]) => `<a href="#/${h}" ${h === cur ? 'aria-current="page"' : ''}>${icon(i)}${t}</a>`).join('');
}
let depth = 0; // 画面をいくつ進んだか（ブラウザの履歴ごとに覚えておく）
// 新しい版が届いたら読み込み直す。入力中の画面では待ち、ほかの画面に移ったときに切り替える
let updated = false;
const busy = () => ['ex', 'edit'].includes(route[0]) || $('#dialog').open || !!document.activeElement?.matches('input, textarea, select');
let booted = false;
function navigate() {
  if (!history.state) history.replaceState({ n: booted ? depth + 1 : 0 }, '');
  depth = history.state.n || 0; booted = true;
  route = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (updated && !busy()) return location.reload();
  draft = null; snackOpen = ''; render(); $('#app').scrollTop = 0; fit();
}
addEventListener('hashchange', navigate);
function back(fallback) { if (depth > 0) history.back(); else go(fallback); }

/* ---------- 知らせ ---------- */
let toastT;
function toast(text, label, fn) {
  clearTimeout(toastT);
  const d = document.createElement('div'); d.textContent = text;
  if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { $('#toast').replaceChildren(); fn(); }; d.append(b); }
  $('#toast').replaceChildren(d);
  toastT = setTimeout(() => $('#toast').replaceChildren(), label ? 6000 : 2500);
}
function ask({ title, body, ok = 'OK', cancel = 'やめる', danger = false }) {
  return new Promise(res => {
    const d = $('#dialog');
    if (d.open) d.close();
    d.innerHTML = `<h3>${esc(title)}</h3><p>${esc(body)}</p><div class="stack"><button class="btn ${danger ? 'danger' : 'main'}" value="ok">${esc(ok)}</button>${cancel ? `<button class="btn" value="">${esc(cancel)}</button>` : ''}</div>`;
    d.returnValue = '';
    d.onclick = e => { const b = e.target.closest('button'); if (b) { res(b.value === 'ok'); d.close(b.value); } };
    d.onclose = () => res(false); // Escなどで閉じたとき（ボタンで決めた後なら何も起きない）
    d.showModal();
  });
}
// 直前の状態を覚えておき、「元に戻す」で戻す
function undoable(text, change) {
  const logs = JSON.stringify(state.logs), body = JSON.stringify(state.body), life = JSON.stringify(state.life);
  change(); save(); render();
  toast(text, '元に戻す', () => { state.logs = JSON.parse(logs); state.body = JSON.parse(body); state.life = JSON.parse(life); save(); draft = null; render(); });
}

/* ---------- 休憩タイマー ---------- */
let audio, lock = null;
function unlockAudio() {
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  audio ??= new A();
  if (audio.state !== 'running') audio.resume().catch(() => {});
}
function beep() {
  navigator.vibrate?.([200, 100, 200]);
  if (!state.settings.sound || !audio) return;
  [0, 0.25, 0.5].forEach(t => {
    const o = audio.createOscillator(), g = audio.createGain(), s = audio.currentTime + t;
    o.frequency.value = 880; g.gain.setValueAtTime(0.35, s); g.gain.exponentialRampToValueAtTime(0.001, s + 0.2);
    o.connect(g).connect(audio.destination); o.start(s); o.stop(s + 0.2);
  });
}
async function keepAwake() { // 休憩中は画面を消さない（対応している端末だけ）
  const want = state.timer && !state.timer.rang && document.visibilityState === 'visible';
  try {
    if (want && !lock) { lock = await navigator.wakeLock?.request('screen') ?? null; lock?.addEventListener('release', () => { lock = null; }); if (!state.timer || state.timer.rang) keepAwake(); }
    else if (!want && lock) { const l = lock; lock = null; await l.release(); }
  } catch { lock = null; }
}
function startRest() { state.timer = { end: Date.now() + state.settings.rest * 1000, total: state.settings.rest, rang: false }; save(); drawTimer(); tick(); keepAwake(); }
function stopRest() { state.timer = null; save(); drawTimer(); keepAwake(); }
function drawTimer() {
  const el = $('#timer'), app = $('#app'), h = el.offsetHeight; el.hidden = !state.timer;
  el.innerHTML = state.timer ? `<div class="left"></div><div class="row"><span class="grow"><span class="sub" id="t-label" style="color:inherit"></span> <span class="time num" id="t-time"></span></span>
    <button class="icon-btn num" data-act="rest-add" data-n="-30" aria-label="30秒短く">−30</button><button class="icon-btn num" data-act="rest-add" data-n="30" aria-label="30秒長く">+30</button><button class="icon-btn" data-act="rest-stop" aria-label="タイマーを止める">${ICON.close}</button></div>` : '';
  if (app.scrollTop > 0) app.scrollTop += el.offsetHeight - h; // 上の欄が出入りしても、見ている位置を動かさない
}
function tick() {
  const t = state.timer;
  if (!t || !$('#t-time')) return;
  const left = (t.end - Date.now()) / 1000, over = left <= 0, s = over ? Math.floor(-left) : Math.ceil(left);
  if (over && s > 1800) return stopRest(); // 30分以上たったら片づける
  if (over && !t.rang) { t.rang = true; save(); if (s < 5) beep(); keepAwake(); }
  $('#timer').classList.toggle('over', over);
  $('#t-label').textContent = over ? '休憩おわり　+' : '休憩';
  $('#t-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('#timer .left').style.width = `${Math.max(0, Math.min(1, left / t.total)) * 100}%`;
}
setInterval(tick, 250);

/* ---------- 書き出し ---------- */
async function saveFile(name, text, type) {
  const file = new File([text], name, { type });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
const csv = rows => '\ufeff' + rows.map(r => r.map(c => (/[",\n\r]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
function trainingCsv() {
  const rows = [['日付', '部位', '種目', '器具', 'セット', '重量(kg)', '回数', 'RPE', '推定1RM(kg)', '時間(分)', '距離(km)', 'メモ']];
  for (const l of state.logs) {
    const e = exOf(l.ex), base = [l.date, e.part, e.name, e.gear ? GEARS[e.gear][0] : ''];
    if (!l.sets.length) rows.push([...base, '', '', '', '', '', l.min || '', l.km || '', l.memo]);
    l.sets.forEach((s, i) => rows.push([...base, i + 1, s.w, s.r, s.rpe ?? '', e.type === 'weight' && e1rm(s) ? fmt1(e1rm(s)) : '', '', '', i ? '' : l.memo]));
  }
  return csv(rows);
}

/* ---------- 操作 ---------- */
const here = () => ({ ex: exOf(route[1]), date: route[2] });
const setInput = (k, v) => { draft[k] = v; const i = $(`[data-in="${k}"]`); if (i) i.value = v; if (k === 'w') drawPlates(); };
const drawPlates = () => { const p = $('#plates'); if (p) p.innerHTML = plateView(here().ex, num(draft.w, 0, 1000)); };

const ACT = {
  go: d => go(d.h),
  back: () => back(route[0] === 'ex' ? '#/' : '#/settings'),
  day: d => { day = +d.n ? addDays(day, +d.n) : today(); if (day > today()) day = today(); render(); },
  filter: d => { filter = d.p; const x = $('.chips').scrollLeft; render(); $('.chips').scrollLeft = x; },
  open: d => go(`#/ex/${d.ex}/${d.date}`),
  'edit-ex': d => go(`#/edit/${d.ex}`),
  step: d => {
    const { ex } = here(), k = d.k, by = k === 'w' ? ex.step : k === 'min' ? 5 : k === 'km' ? 0.5 : 1, max = { w: 1000, r: 999, min: 1440, km: 1000 }[k];
    const v = (num(draft[k], 0, max) ?? 0) + by * +d.n;
    setInput(k, fmt(Math.min(max, Math.max(k === 'r' ? 1 : 0, v))));
  },
  rpe: d => { draft.rpe = draft.rpe === +d.n ? null : +d.n; document.querySelectorAll('.rpe button').forEach(b => b.setAttribute('aria-pressed', draft.rpe === +b.dataset.n)); },
  copy: d => { const { ex, date } = here(), s = prevOf(ex.id, date).sets[+d.i]; setInput('w', fmt(s.w)); setInput('r', String(s.r)); },
  'save-set': () => {
    const { ex, date } = here(), w = num(draft.w === '' && ex.type === 'bw' ? '0' : draft.w, 0, 1000), r = num(draft.r, 1, 999);
    if (w == null) return toast('重量を0〜1000の数字で入れてください');
    if (r == null || !Number.isInteger(r)) return toast('回数を1以上の整数で入れてください');
    const set = { w: Math.round(w * 100) / 100, r, rpe: draft.rpe }, log = touchLog(ex.id, date), i = draft.edit;
    const others = logsOf(ex.id).filter(l => l.date <= date).flatMap(l => l.sets.filter((_, n) => !(l === log && n === i)));
    if (i != null) log.sets[i] = set; else log.sets.push(set);
    const ok = save();
    draft.edit = null; draft.rpe = null;
    const pr = newBest(ex, set, others);
    if (i == null && state.settings.autoRest && date === today()) startRest();
    render();
    if (ok) toast(pr ? `${pr}：${setText(ex, set)}` : i != null ? '更新しました' : '記録しました');
  },
  'edit-set': d => {
    const { ex, date } = here(), i = +d.i;
    if (draft.edit === i) return ACT['cancel-edit']();
    const s = logOf(ex.id, date).sets[i];
    draft = { key: draft.key, w: fmt(s.w), r: String(s.r), rpe: s.rpe, edit: i }; render(); $('.entry').scrollIntoView({ block: 'start' });
  },
  'cancel-edit': () => { draft = null; render(); },
  'del-set': () => { const { ex, date } = here(), i = draft.edit; undoable('セットを削除しました', () => { logOf(ex.id, date).sets.splice(i, 1); sweep(); draft = null; }); },
  'save-cardio': () => {
    const { ex, date } = here(), min = num(draft.min, 0.1, 1440), km = draft.km === '' ? 0 : num(draft.km, 0, 1000);
    if (min == null) return toast('時間を分で入れてください');
    if (km == null) return toast('距離は数字で入れてください');
    const l = touchLog(ex.id, date); l.min = min; l.km = km;
    const ok = save(); draft = null; render(); if (ok) toast('記録しました');
  },
  'del-cardio': () => { const { ex, date } = here(); undoable('記録を削除しました', () => { const l = logOf(ex.id, date); l.min = 0; l.km = 0; sweep(); draft = null; }); },
  rest: startRest, 'rest-stop': stopRest,
  'rest-add': d => {
    const t = state.timer, left = Math.max(0, t.end - Date.now()) + d.n * 1000;
    if (left <= 0) return stopRest();
    t.end = Date.now() + left; t.total = Math.max(t.total, left / 1000); t.rang = false; save(); tick(); keepAwake();
  },
  pick: d => { picked = d.d; render(); },
  month: d => { const [y, m] = month.split('-').map(Number); month = iso(new Date(y, m - 1 + +d.n, 1)).slice(0, 7); picked = month === today().slice(0, 7) ? today() : `${month}-01`; render(); },
  'life-day': d => { lifeDay = +d.n ? addDays(lifeDay, +d.n) : today(); if (lifeDay > today()) lifeDay = today(); render(); },
  snack: d => { snackOpen += lifeDay + d.k + ' '; render(); $(`textarea[data-k="${d.k}"]`).focus(); },
  'add-protein': () => { if (!snackOpen.includes(lifeDay + 'p ')) snackOpen += lifeDay + 'p '; render(); [...document.querySelectorAll('[data-in=protein]')].at(-1).focus(); },
  'del-protein': d => { const ts = proteinTimes(+d.i); snackOpen = snackOpen.replace(lifeDay + 'p ', ''); undoable('プロテインの時刻を削除しました', () => setLife(lifeDay, x => { x.protein = ts; })); },
  // 書いた内容は入力のたびに保存している。ここでは保存できたことを確かめて知らせる
  'save-life': () => { document.activeElement?.blur(); if (!lifeOn(lifeDay)) return toast('まだ何も入っていません'); if (save()) toast(`${md(lifeDay)}の生活を登録しました`); },
  'life-span': d => { lifeSpan = +d.v; render(); },
  'life-on': () => { lifeDay = picked; go('#/life'); },
  'add-on': () => { day = picked; go('#/'); },
  metric: d => { grow.metric = d.v; render(); }, span: d => { grow.span = +d.v; render(); }, 'body-span': d => { bodySpan = +d.v; render(); },
  'save-body': () => {
    const kg = num($('#body-kg').value, 20, 400);
    if (kg == null) return toast('体重を20〜400の数字で入れてください');
    state.body = [...state.body.filter(b => b.date !== bodyDate), { date: bodyDate, kg: Math.round(kg * 10) / 10 }].sort(byDate);
    const ok = save(); render(); if (ok) toast('記録しました');
  },
  'del-body': d => undoable('体重を削除しました', () => { state.body = state.body.filter(b => b.date !== d.d); }),
  plate: d => { const s = state.settings, p = +d.p; s.plates = PLATES.filter(x => (x === p ? !s.plates.includes(x) : s.plates.includes(x))); save(); render(); },
  move: d => { const a = state.exercises, i = a.findIndex(e => e.id === d.ex), j = i + +d.n; if (a[j]?.home !== a[i].home) return; [a[i], a[j]] = [a[j], a[i]]; save(); render(); },
  'save-ex': d => {
    const name = $('#f-name').value.trim();
    if (!name) return toast('名前を入れてください');
    const type = $('#f-type').value, [g, b] = $('#f-gear').value.split(':'), gear = type === 'weight' ? g : '';
    // 同じ名前でも、器具が違えば別の種目として登録できる
    if (state.exercises.some(e => e.name === name && e.gear === gear && e.id !== d.ex)) return toast(gear ? '同じ名前と器具の種目があります' : '同じ名前の種目があります');
    const v = { name, part: $('#f-part').value, type, gear, bar: !gear ? 0 : gear === 'smith' ? +$('#f-smith').value : +b, step: +$('#f-step').value }, home = $('#f-home').checked;
    let e = exOf(d.ex);
    if (!e) { e = { id: uid(), home: false }; state.exercises.push(e); }
    Object.assign(e, v); setHome(e, home);
    if (save()) toast('保存しました');
    back('#/exercises');
  },
  'del-ex': async d => {
    const e = exOf(d.ex), n = state.logs.filter(l => l.ex === d.ex).length;
    if (!await ask({ title: `「${fullName(e)}」を削除しますか？`, body: n ? `この種目の記録${n}日分も消えます。元に戻せません。記録を残すなら「よく使う」のチェックを外してください。` : '記録はまだありません。', ok: '削除する', danger: true })) return;
    state.exercises = state.exercises.filter(x => x.id !== d.ex); state.logs = state.logs.filter(l => l.ex !== d.ex);
    save(); location.replace('#/exercises');
  },
  backup: async () => {
    const before = state.settings.backup; state.settings.backup = today();
    const done = await saveFile(`ストレングス_バックアップ_${today()}.json`, JSON.stringify({ ...state, timer: null }), 'application/json');
    if (!done) state.settings.backup = before;
    save(); render();
  },
  restore: () => $('#file').click(),
  csv: () => saveFile(`ストレングス_トレーニング_${today()}.csv`, trainingCsv(), 'text/csv'),
  'csv-body': () => saveFile(`ストレングス_体重_${today()}.csv`, csv([['日付', '体重(kg)'], ...state.body.map(b => [b.date, b.kg])]), 'text/csv'),
  'csv-life': () => saveFile(`ストレングス_睡眠食事_${today()}.csv`, csv([['日付', '就寝', '起床', '睡眠時間(時間)', 'プロテイン', ...Object.entries(MEALS).map(([k, t]) => t + (SNACKS[k] ? `（${SNACKS[k]}）` : ''))], ...state.life.map(x => [x.date, x.bed, x.wake, sleepMin(x) ? fmt(sleepMin(x) / 60) : '', x.protein.join(' '), ...Object.keys(MEALS).map(k => x.food[k])])]), 'text/csv'),
  wipe: async () => {
    if (!await ask({ title: 'すべての記録を消しますか？', body: 'トレーニング・体重・睡眠と食事・追加した種目・設定がすべて消え、元に戻せません。先にバックアップを書き出すことをおすすめします。', ok: 'すべて消す', danger: true })) return;
    state = defaults(); save(); drawTimer(); keepAwake(); render(); toast('すべて消しました');
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  unlockAudio(); ACT[b.dataset.act](b.dataset);
});

const INPUT = {
  memo: el => { const { ex, date } = here(), l = touchLog(ex.id, date); l.memo = el.value; sweep(); save(); },
  'life-time': el => { setLife(lifeDay, x => { x[el.dataset.k] = isTime(el.value) ? el.value : ''; }); save(); $('#sleep').textContent = sleepText(lifeOn(lifeDay)); },
  protein: el => { const ts = proteinTimes(); setLife(lifeDay, x => { x.protein = ts; }); save(); el.nextElementSibling.hidden = !el.value; },
  food: el => { setLife(lifeDay, x => { x.food[el.dataset.k] = el.value; }); save(); fitText(el); },
  home: el => { const e = exOf(el.dataset.ex); setHome(e, el.checked); save(); render(); toast(e.home ? '「よく使う」の一番上に入れました' : '「よく使う」から外しました'); },
  rest: el => { state.settings.rest = +el.value; save(); },
  autoRest: el => { state.settings.autoRest = el.checked; save(); },
  sound: el => { state.settings.sound = el.checked; save(); },
  'grow-ex': el => { grow.ex = el.value; render(); },
  'body-date': el => { if (isDay(el.value) && el.value <= today()) { bodyDate = el.value; const c = state.body.find(b => b.date === bodyDate); $('#body-kg').value = c ? fmt(c.kg) : ''; $('[data-act="save-body"]').textContent = c ? '更新する' : '記録する'; } },
  'f-type': el => { document.querySelectorAll('[data-for]').forEach(x => { x.hidden = !x.dataset.for.split(' ').includes(el.value); }); INPUT['f-gear'](); },
  'f-gear': () => { $('#f-smith-row').hidden = $('#f-type').value !== 'weight' || !$('#f-gear').value.startsWith('smith'); },
};
document.addEventListener('input', e => {
  const k = e.target.dataset?.in;
  if (!k) return;
  if (INPUT[k]) INPUT[k](e.target); else { draft[k] = e.target.value; if (k === 'w') drawPlates(); }
});
document.addEventListener('focusin', e => { if (e.target.matches('.field input')) setTimeout(() => e.target.select()); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.field input, #body-kg')) e.target.blur(); });

$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  let next;
  try { next = normalize(JSON.parse(await f.text())); } catch { return ask({ title: '復元できませんでした', body: 'ストレングスで書き出したバックアップ（.json）を選んでください。', ok: '閉じる', cancel: null }); }
  if (!await ask({ title: 'このバックアップに置き換えますか？', body: `トレーニング${next.logs.length}件と体重${next.body.length}件、睡眠・食事${next.life.length}日分が入っています。今この端末にあるトレーニング${state.logs.length}件と体重${state.body.length}件、睡眠・食事${state.life.length}日分は消えます。`, ok: '置き換える' })) return;
  state = next; if (save()) toast('復元しました'); drawTimer(); render();
});

/* ---------- 画面の高さ ---------- */
// iPhoneのホーム画面から開くと、表示領域の高さが上の時計欄の分だけ短く返ることがあり、
// 下の欄が浮いてしまう。ホーム画面から開いたときは、いつも端末の画面の高さを使う
function fit() {
  const inset = $('#top').offsetHeight, tall = innerHeight > innerWidth;
  const full = tall ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const whole = navigator.standalone === true && inset > 0 && Math.abs(full - innerHeight) <= inset + 1;
  if (whole) document.documentElement.style.setProperty('--app-h', full + 'px');
  else document.documentElement.style.removeProperty('--app-h');
  if (!document.activeElement?.matches('input, textarea, select')) scrollTo(0, 0);
}
for (const t of ['resize', 'pageshow', 'orientationchange']) addEventListener(t, fit);
document.addEventListener('focusout', () => setTimeout(fit, 100)); // キーボードを閉じた後のずれを戻す
setTimeout(fit, 300);

/* ---------- 起動 ---------- */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  fit(); keepAwake(); tick();
  const now = today();
  // 日付が変わり、3時間以上たってから開いたら今日の画面に移る（前日の日付に記録しないため）
  if (now !== lastToday && Date.now() - hiddenAt > 3 * 36e5) { day = picked = bodyDate = lifeDay = now; month = now.slice(0, 7); lastToday = now; go('#/'); }
});
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { state = load(); drawTimer(); render(); } });
let lastW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; if (chart && ['growth', 'body', 'life'].includes(route[0])) render(); } });
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; updated = true; if (!busy()) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}
fit(); drawTimer(); navigate(); tick();
