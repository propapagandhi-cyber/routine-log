/* Defaults for the routine tracker. Everything a person or item can vary by lives here or in the
 * cloud config (routine/config.json in the data repository) — never in app.js / core.js.
 * Works in the browser (global RoutineConfig) and in Node (module.exports).
 */
(function (root) {
  'use strict';
  const RoutineConfig = {
    appName: '習慣きろく',
    // the piano practice tracker and home drill app that share the data repository
    pianoAppUrl: 'https://propapagandhi-cyber.github.io/piano-log/',
    drillAppUrl: 'https://propapagandhi-cyber.github.io/home-drill/',
    // subjects shared with HomeDrill (order matches HomeDrill/impl/src/config.js)
    drillSubjects: [
      { id: 'kanji', name: '漢字', short: '漢' },
      { id: 'math', name: '算数', short: '算' },
      { id: 'japanese', name: '国語', short: '国' },
      { id: 'science', name: '理科', short: '理' },
      { id: 'social', name: '社会', short: '社' },
      { id: 'english', name: '英語', short: '英' },
    ],
    // people created when neither the cloud config nor the piano app has any (ids match piano-log's defaults)
    defaultPeople: [
      { id: 'p1', name: 'おとうさん', color: 0, pianoId: 'p1', drillId: '', preset: 'adult' },
      { id: 'p2', name: '長男', color: 1, pianoId: 'p2', drillId: 'p2', preset: 'child' },
      { id: 'p3', name: '次男', color: 2, pianoId: 'p3', drillId: 'p3', preset: 'child' },
    ],
    // preset item sets (adult vs child: children exclude adult-only exercise/stretch/english)
    itemPresets: {
      adult: [
        { id: 'wake', name: '起床', type: 'time', limitW: '06:30', limitH: '07:00', note: '' },
        { id: 'exercise', name: '運動', type: 'choice', options: [], note: '' },
        { id: 'stretch', name: '柔軟', type: 'choice', options: [], note: '' },
        { id: 'english', name: '英語', type: 'choice', options: [], note: '' },
        { id: 'piano', name: 'ピアノ', type: 'piano', goalMin: 10, note: '' },
      ],
      child: [
        { id: 'wake', name: '起床', type: 'time', limitW: '06:30', limitH: '07:00', note: '' },
        { id: 'piano', name: 'ピアノ', type: 'piano', goalMin: 10, note: '' },
        { id: 'drill', name: 'ドリル', type: 'drill', goalCount: 1, subject: '', note: '' },
      ],
    },
    // items every new person starts with by default
    defaultItems: [
      { id: 'wake', name: '起床', type: 'time', limitW: '06:30', limitH: '07:00', note: '' },
      { id: 'exercise', name: '運動', type: 'choice', options: [], note: '' },
      { id: 'stretch', name: '柔軟', type: 'choice', options: [], note: '' },
      { id: 'english', name: '英語', type: 'choice', options: [], note: '' },
      { id: 'piano', name: 'ピアノ', type: 'piano', goalMin: 10, note: '' },
    ],
    itemTypes: [['time', '時刻'], ['choice', 'えらぶ'], ['piano', 'ピアノ（自動）'], ['drill', 'ドリル（自動）']],
    colors: 5,            // --p0 … --p4 in index.html
    maxPeople: 8,
    maxItems: 10,
    memoItem: 'memo',     // item id of the daily note
    quickTimes: 4,        // how many frequently used times to offer for a `time` item
    quickTimeDays: 60,    // …looking back this many days
    dataRepoName: 'Routine-data',   // suggested name of the private data repository
    pushDelayMs: 800,     // send this long after the last tap, so a run of taps is one write
    refreshMs: 20000,     // do not re-read the cloud more often than this
    memoSaveMs: 1200,     // save the note this long after typing stops
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RoutineConfig;
  else root.RoutineConfig = RoutineConfig;
})(typeof globalThis !== 'undefined' ? globalThis : this);
