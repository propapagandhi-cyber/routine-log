/* Core — pure logic of the routine tracker: dates, judging, the automatic piano item, summaries,
 * sync merge and import checks. No DOM, no network, no storage; everything comes in as arguments.
 * Works in the browser (global Core, needs JPCal) and in Node (module.exports).
 *
 * Shapes (see spec/software.md):
 *   person  { id, name, color, pianoId, items: [item] }
 *   item    { id, name, type: 'time' | 'choice' | 'piano', note, limitW, limitH, options, optionNotes, goalMin }
 *   entry   { id, date, person, item, result: 'done' | 'fail' | '', value, updatedAt }
 *   ctx     { entries: Map(id → entry), piano: Map('date|pianoId' → sec), since, today }
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./calendar.js'));
  else root.Core = factory(root.JPCal);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (JPCal) {
  'use strict';
  const DONE = 'done', FAIL = 'fail';
  const pad2 = (n) => String(n).padStart(2, '0');

  // ---------- dates (local time, 'YYYY-MM-DD') ----------
  const dkey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dkey(d); };
  const isOff = (k) => JPCal.isOff(fromKey(k));
  const daysInMonth = (y, m) => new Date(y, m, 0).getDate();
  const monthKey = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;
  const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
  const weekday = (k) => WEEK[fromKey(k).getDay()];

  /** '6:5' → '06:05'; anything that is not a time → '' */
  function normTime(s) {
    const m = /^\s*(\d{1,2})[:：](\d{1,2})\s*$/.exec(String(s || ''));
    if (!m || +m[1] > 23 || +m[2] > 59) return '';
    return `${pad2(+m[1])}:${pad2(+m[2])}`;
  }
  const showTime = (hhmm) => (hhmm ? hhmm.replace(/^0/, '') : '');

  /** 754 → '12分34秒', 600 → '10分', 0 → '0分' */
  function fmtDur(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(s / 60), r = s % 60;
    return r ? `${m}分${r}秒` : `${m}分`;
  }

  const entryId = (date, person, item) => `${date}_${person}_${item}`;

  // ---------- judging ----------
  /** The latest time that still counts on that day ('' = no limit). */
  function limitFor(item, date) {
    return normTime(isOff(date) ? item.limitH : item.limitW);
  }
  /** done when the time is at or before the day's limit. */
  function judgeTime(item, date, hhmm) {
    const t = normTime(hhmm);
    if (!t) return '';
    const lim = limitFor(item, date);
    return !lim || t <= lim ? DONE : FAIL;
  }

  // ---------- piano (records of piano-log) ----------
  /** Seconds practiced per day and piano person; a duet counts for everyone in it. */
  function pianoIndex(records) {
    const m = new Map();
    for (const r of records || []) {
      const sec = Number(r.sec) || (Number(r.min) || 0) * 60;
      for (const id of r.people || []) {
        const k = `${r.date}|${id}`;
        m.set(k, (m.get(k) || 0) + sec);
      }
    }
    return m;
  }
  /** The first day the piano app was in use: its setting, else its earliest record, else ''. */
  function pianoSince(settings, records) {
    if (settings && /^\d{4}-\d{2}-\d{2}$/.test(settings.since || '')) return settings.since;
    let first = '';
    for (const r of records || []) if (r.date && (!first || r.date < first)) first = r.date;
    return first;
  }

  // ---------- drill (records of home-drill) ----------
  const FALLBACK_SUBJECTS = [
    { id: 'kanji', name: '漢字', short: '漢' },
    { id: 'math', name: '算数', short: '算' },
    { id: 'japanese', name: '国語', short: '国' },
    { id: 'science', name: '理科', short: '理' },
    { id: 'social', name: '社会', short: '社' },
    { id: 'english', name: '英語', short: '英' },
  ];
  function subjectMeta(id, list) {
    const src = (Array.isArray(list) && list.length) ? list : FALLBACK_SUBJECTS;
    return src.find((s) => s.id === id) || null;
  }
  const subjectName = (id, list) => { const s = subjectMeta(id, list); return s ? s.name : String(id || ''); };
  const subjectShort = (id, list) => { const s = subjectMeta(id, list); return s ? (s.short || s.name.slice(0, 1)) : String(id || '').slice(0, 1); };

  /** Counts sheets (sheets || 1), subjects done, and best score per day and childId (overall and per subject). */
  function drillIndex(records) {
    const m = new Map();
    const bump = (key, sheets, subject, hasScore, score) => {
      const cur = m.get(key) || { count: 0, bestScore: 0, hasScore: false, subjects: [] };
      cur.count += sheets;
      if (subject && !cur.subjects.includes(subject)) cur.subjects.push(subject);
      if (hasScore) {
        if (!cur.hasScore || score > cur.bestScore) cur.bestScore = score;
        cur.hasScore = true;
      }
      m.set(key, cur);
    };
    for (const r of records || []) {
      if (!r || r.deleted || !r.date || !r.childId) continue;
      const sheets = Math.max(1, Math.round(Number(r.sheets) || 1));
      const hasScore = r.score !== null && r.score !== undefined && r.score !== '';
      const sc = hasScore ? (Number(r.score) || 0) : 0;
      const subj = String(r.subject || '').trim();
      bump(`${r.date}|${r.childId}`, sheets, subj, hasScore, sc);
      if (subj) bump(`${r.date}|${r.childId}|${subj}`, sheets, subj, hasScore, sc);
    }
    return m;
  }
  /** The first day the drill app was in use: its setting, else its earliest record, else ''. */
  function drillSince(settings, records) {
    if (settings && /^\d{4}-\d{2}-\d{2}$/.test(settings.since || '')) return settings.since;
    let first = '';
    for (const r of records || []) if (r && !r.deleted && r.date && (!first || r.date < first)) first = r.date;
    return first;
  }

  // ---------- read-only allowance summary (piano/allowance.json & drill/allowance.json) ----------
  function oneAllowance(allow, personId) {
    if (!allow || !personId) return null;
    const rules = allow.rules || null;
    const weeks = allow.weeks || {};
    const pay = Array.isArray(allow.pay) ? allow.pay : [];
    const inKids = !!(rules && Array.isArray(rules.kids) && rules.kids.includes(personId));
    const weekKeys = Object.keys(weeks).sort();
    let earned = 0, lastWeek = null, hasWeek = false;
    for (const k of weekKeys) {
      const e = weeks[k] && weeks[k][personId];
      if (!e) continue;
      hasWeek = true;
      earned += Number(e.yen) || 0;
      lastWeek = Object.assign({ mon: k }, e);
    }
    const myPay = pay.filter((x) => x && x.person === personId);
    const paid = myPay.reduce((a, x) => a + (Number(x.yen) || 0), 0);
    if (!inKids && !hasWeek && !myPay.length) return null;
    return {
      earned,
      paid,
      left: earned - paid,
      n: lastWeek ? (Number(lastWeek.n) || 0) : 0,
      lastWeek,
    };
  }
  function allowanceSummary(person, pianoAllow, drillAllow) {
    if (!person) return { hasAny: false, totalLeft: 0, totalEarned: 0, totalPaid: 0, piano: null, drill: null };
    const piano = oneAllowance(pianoAllow, person.pianoId);
    const drill = oneAllowance(drillAllow, person.drillId);
    const hasAny = !!(piano || drill);
    return {
      hasAny,
      totalLeft: (piano ? piano.left : 0) + (drill ? drill.left : 0),
      totalEarned: (piano ? piano.earned : 0) + (drill ? drill.earned : 0),
      totalPaid: (piano ? piano.paid : 0) + (drill ? drill.paid : 0),
      piano,
      drill,
    };
  }

  /** Daily piano goal from piano/settings.json (weekday / holiday / lesson / sick), else fallback item.goalMin. */
  function pianoGoalFor(ctx, pianoId, date, fallbackMin) {
    const fb = Math.max(0, Number(fallbackMin) || 0);
    const ps = ctx && ctx.pianoSettings;
    const people = ps && Array.isArray(ps.people) ? ps.people : [];
    const idx = people.findIndex((p) => p && p.id === pianoId);
    if (idx < 0) return { goalMin: fb, sick: false, lesson: false };
    const p = people[idx];
    const sickIds = (ps.sick && ps.sick[date]) || [];
    if (Array.isArray(sickIds) && sickIds.includes(p.id)) {
      return { goalMin: 0, sick: true, lesson: false };
    }
    const lessons = Array.isArray(ps.lessons) ? ps.lessons : [];
    if (lessons.includes(date)) {
      const gl = p.goalL !== undefined && p.goalL !== '' ? Number(p.goalL) : (idx > 0 ? 30 : Number(p.goalH));
      return { goalMin: Math.max(0, Number.isFinite(gl) ? gl : fb), sick: false, lesson: true };
    }
    if (p.goalW !== undefined || p.goalH !== undefined) {
      const raw = isOff(date) ? (p.goalH !== undefined ? p.goalH : fb) : (p.goalW !== undefined ? p.goalW : fb);
      return { goalMin: Math.max(0, Number(raw) || 0), sick: false, lesson: false };
    }
    return { goalMin: fb, sick: false, lesson: false };
  }

  /** Daily drill goal from drill/settings.json (weekday / holiday / sick + piano sick), else fallback item.goalCount. */
  function drillGoalFor(ctx, drillId, date, fallbackCount) {
    const fb = Math.max(1, Number(fallbackCount) || 1);
    const ds = ctx && ctx.drillSettings;
    const children = ds && Array.isArray(ds.children) ? ds.children : [];
    const ch = children.find((c) => c && c.id === drillId);
    if (!ch) return { goalCount: fb, sick: false };
    const drillSick = (ds.sick && ds.sick[date]) || [];
    const ps = ctx && ctx.pianoSettings;
    const pianoSick = (ctx && ctx.usePianoSick !== false && ps && ps.sick && ps.sick[date]) || [];
    const rid = ch.routineId || ch.id;
    const isSick = (Array.isArray(drillSick) && drillSick.includes(ch.id))
      || (Array.isArray(pianoSick) && (pianoSick.includes(rid) || pianoSick.includes(ch.id)));
    if (isSick) return { goalCount: 0, sick: true };
    if (ch.goalW !== undefined || ch.goalH !== undefined) {
      const raw = isOff(date) ? (ch.goalH !== undefined ? ch.goalH : fb) : (ch.goalW !== undefined ? ch.goalW : fb);
      return { goalCount: Math.max(0, Math.round(Number(raw))), sick: false };
    }
    return { goalCount: fb, sick: false };
  }

  /** What to show for one item on one day. `auto` is true when piano-log or home-drill decides it. */
  function itemState(ctx, person, item, date) {
    const e = ctx.entries.get(entryId(date, person.id, item.id));
    if (item.type === 'piano' && person.pianoId) {
      const sec = ctx.piano.get(`${date}|${person.pianoId}`) || 0;
      // a stored result (an imported day) stands as long as the piano app has nothing for that day
      if (sec > 0 || (ctx.since && date >= ctx.since && !(e && e.result))) {
        const g = pianoGoalFor(ctx, person.pianoId, date, item.goalMin);
        if (g.sick && sec === 0) {
          return { result: '', value: 'お休み（体調不良）', auto: true, sec: 0, goalSec: 0, sick: true };
        }
        const goalSec = g.goalMin * 60;
        let result = '';
        if (sec > 0 && sec >= goalSec) result = DONE;
        else if (date < ctx.today && goalSec > 0) result = FAIL;
        const out = { result, value: sec > 0 || date <= ctx.today ? fmtDur(sec) : '', auto: true, sec, goalSec };
        if (g.lesson) out.lesson = true;
        return out;
      }
    }
    if (item.type === 'drill' && person.drillId && ctx.drill) {
      const key = item.subject ? `${date}|${person.drillId}|${item.subject}` : `${date}|${person.drillId}`;
      const info = ctx.drill.get(key) || { count: 0, bestScore: 0, hasScore: false, subjects: [] };
      const count = info.count;
      const dSince = ctx.drillSince || '';
      if (count > 0 || (((dSince && date >= dSince) || (!dSince && date === ctx.today)) && !(e && e.result))) {
        const dg = drillGoalFor(ctx, person.drillId, date, item.goalCount);
        if (dg.sick && count === 0) {
          return {
            result: '', value: 'お休み（体調不良）', auto: true, sec: 0, goalSec: 0,
            count: 0, goalCount: 0, bestScore: 0, hasScore: false,
            subjects: [], subjectNames: [], subjectShorts: [], sick: true,
          };
        }
        const goalCount = dg.goalCount;
        let result = '';
        if (goalCount > 0 ? count >= goalCount : count > 0) result = DONE;
        else if (date < ctx.today && goalCount > 0) result = FAIL;
        const subjectNames = info.subjects.map((id) => subjectName(id, ctx.drillSubjects)).filter(Boolean);
        const subjectShorts = info.subjects.map((id) => subjectShort(id, ctx.drillSubjects)).filter(Boolean);
        let val = '';
        if (count > 0) {
          const detail = [subjectNames.join('・'), info.hasScore ? `${info.bestScore}点` : ''].filter(Boolean).join('・');
          val = detail ? `${count}枚（${detail}）` : `${count}枚`;
        } else if (date <= ctx.today) {
          val = '0枚';
        }
        return {
          result, value: val, auto: true, sec: 0, goalSec: 0,
          count, goalCount, bestScore: info.bestScore, hasScore: info.hasScore,
          subjects: info.subjects.slice(), subjectNames, subjectShorts,
        };
      }
    }
    return { result: (e && e.result) || '', value: (e && e.value) || '', auto: false, sec: 0, goalSec: 0 };
  }
  const memoOf = (ctx, person, date, memoItem) => {
    const e = ctx.entries.get(entryId(date, person.id, memoItem));
    return (e && e.value) || '';
  };

  // ---------- summaries ----------
  const rate = (done, fail) => (done + fail ? Math.round((done / (done + fail)) * 100) : null);

  /** Per item: done / fail / blank counts and the rate for one month (days after today are left out). */
  function monthSummary(ctx, person, y, m) {
    const out = {};
    for (const it of person.items) out[it.id] = { done: 0, fail: 0, blank: 0, rate: null };
    const n = daysInMonth(y, m);
    for (let d = 1; d <= n; d++) {
      const date = monthKey(y, m, d);
      if (date > ctx.today) break;
      for (const it of person.items) {
        const r = itemState(ctx, person, it, date).result;
        out[it.id][r === DONE ? 'done' : r === FAIL ? 'fail' : 'blank']++;
      }
    }
    for (const it of person.items) out[it.id].rate = rate(out[it.id].done, out[it.id].fail);
    return out;
  }
  /** months[0..11] of monthSummary for one year. */
  function yearSummary(ctx, person, y) {
    const months = [];
    for (let m = 1; m <= 12; m++) months.push(monthSummary(ctx, person, y, m));
    return months;
  }
  /** Days in a row with `done`, counted back from today (or from yesterday while today is still open).
   *  Sick days neither count nor break the streak (matches piano-log and HomeDrill). */
  function streak(ctx, person, item, max) {
    let date = ctx.today, n = 0;
    const lim = max || 3660;
    if (itemState(ctx, person, item, date).result !== DONE) date = addDays(date, -1);
    for (let i = 0; i < lim; i++) {
      const st = itemState(ctx, person, item, date);
      if (st.result === DONE) { n++; date = addDays(date, -1); }
      else if (st.sick) { date = addDays(date, -1); }
      else break;
    }
    return n;
  }
  /** done / items for one day, e.g. for the ring around a person. */
  function dayProgress(ctx, person, date) {
    let done = 0;
    for (const it of person.items) if (itemState(ctx, person, it, date).result === DONE) done++;
    return { done, total: person.items.length };
  }

  /** The times a person entered most often lately, for one-tap input. */
  function quickTimes(ctx, person, item, days, n) {
    const count = new Map();
    for (let i = 1; i <= days; i++) {
      const e = ctx.entries.get(entryId(addDays(ctx.today, -i), person.id, item.id));
      const t = e && normTime(e.value);
      if (t) count.set(t, (count.get(t) || 0) + 1);
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map((x) => x[0]).sort();
  }

  // ---------- entries ----------
  function makeEntry(person, item, date, result, value, now) {
    return {
      id: entryId(date, person.id, item.id), date, person: person.id, item: item.id,
      result: result || '', value: value || '', updatedAt: (now || new Date()).toISOString(),
    };
  }
  /** Everything from the cloud, with what is still waiting to be sent laid on top (by id). */
  function mergeEntries(cloud, pending) {
    const m = new Map();
    for (const e of cloud || []) m.set(e.id, e);
    for (const e of pending || []) m.set(e.id, e);
    return m;
  }

  // ---------- config ----------
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function cleanItem(it) {
    const o = { id: String(it.id), name: String(it.name || ''), type: ['time', 'choice', 'piano', 'drill'].includes(it.type) ? it.type : 'choice', note: String(it.note || '') };
    if (o.type === 'time') { o.limitW = normTime(it.limitW); o.limitH = normTime(it.limitH); }
    if (o.type === 'choice') {
      o.options = [...new Set((it.options || []).map((s) => String(s).trim()).filter(Boolean))];
      // what an option stands for (e.g. which exercises, how many times); only for options that exist
      o.optionNotes = {};
      for (const k of o.options) {
        const n = String((it.optionNotes || {})[k] || '').trim();
        if (n) o.optionNotes[k] = n;
      }
    }
    if (o.type === 'piano') o.goalMin = Math.max(0, Number(it.goalMin) || 0);
    if (o.type === 'drill') {
      o.goalCount = Math.max(1, Number(it.goalCount) || 1);
      o.subject = String(it.subject || '').trim();
    }
    return o;
  }
  /** The first config: people from the piano app when it has any, else the defaults.
   *  First person gets the adult preset; subsequent people (children) get the child preset (excluding adult-only items). */
  function seedConfig(pianoSettings, defaults) {
    const presets = (defaults && defaults.itemPresets) || {};
    const itemsFor = (preset) => (presets[preset] || defaults.defaultItems).map(cleanItem);
    const from = pianoSettings && Array.isArray(pianoSettings.people) && pianoSettings.people.length
      ? pianoSettings.people.map((p, i) => ({
        id: p.id, name: p.name, color: p.color || 0, pianoId: p.id,
        drillId: i > 0 ? p.id : '',
        preset: i > 0 ? 'child' : 'adult',
      }))
      : defaults.defaultPeople;
    return {
      updatedAt: 0,
      people: from.map((p) => ({
        id: p.id, name: p.name, color: p.color || 0,
        pianoId: p.pianoId || '', drillId: p.drillId || '',
        items: itemsFor(p.preset || 'adult'),
      })),
    };
  }
  function normalizeConfig(c) {
    return {
      updatedAt: Number(c.updatedAt) || 0,
      people: (c.people || []).filter((p) => p && p.id).map((p) => ({
        id: String(p.id), name: String(p.name || ''), color: Number(p.color) || 0, pianoId: String(p.pianoId || ''), drillId: String(p.drillId || ''),
        items: (p.items || []).filter((it) => it && it.id).map(cleanItem),
      })),
    };
  }
  function newId(prefix, taken) {
    let n = 1;
    while (taken.includes(prefix + n)) n++;
    return prefix + n;
  }

  // ---------- import ----------
  /** Checks an import file and returns its entries bound to `person`. */
  function readImport(obj, person, now) {
    if (!obj || obj.format !== 'routine-import' || !Array.isArray(obj.entries)) return { ok: false, error: '習慣きろくの取り込みファイルではありません' };
    const stamp = (now || new Date()).toISOString();
    const items = (obj.items || []).filter((it) => it && it.id).map(cleanItem);
    // result 'auto' on a time item: judged here, by the file's limits (else the person's)
    const defs = new Map(person.items.concat(items).map((it) => [it.id, it]));
    const entries = [];
    for (const e of obj.entries) {
      if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.date || '') || !/^[\w-]+$/.test(e.item || '')) return { ok: false, error: `記録の形がちがいます（${JSON.stringify(e).slice(0, 60)}）` };
      let result = e.result === DONE || e.result === FAIL ? e.result : '';
      const def = defs.get(e.item);
      if (e.result === 'auto' && def && def.type === 'time') result = judgeTime(def, e.date, e.value);
      entries.push({ id: entryId(e.date, person.id, e.item), date: e.date, person: person.id, item: e.item, result, value: String(e.value || ''), updatedAt: stamp });
    }
    const dates = entries.map((e) => e.date).sort();
    return { ok: true, entries, items, from: dates[0] || '', to: dates[dates.length - 1] || '' };
  }

  return {
    DONE, FAIL, pad2, dkey, fromKey, addDays, isOff, daysInMonth, monthKey, weekday, normTime, showTime, fmtDur,
    entryId, limitFor, judgeTime, pianoIndex, pianoSince, pianoGoalFor, drillIndex, drillSince, drillGoalFor, subjectName, subjectShort, allowanceSummary, itemState, memoOf, rate, monthSummary, yearSummary, streak,
    dayProgress, quickTimes, makeEntry, mergeEntries, clone, cleanItem, seedConfig, normalizeConfig, newId, readImport,
  };
});
