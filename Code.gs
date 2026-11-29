/**
 * Secret Santa 2026 — letters backend (Google Apps Script web app).
 *
 * Paste this into Extensions → Apps Script of your Google Sheet, then
 * Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 *
 * Sheet tab "Wishes", columns: name | wish1 | wish2 | updated | meal | movie   (created automatically).
 * meal/movie were added later, AFTER `updated`, so columns A–D never move.
 *
 *   GET  <url>            → { ok:true, max:200, letters:[{name, wish1, wish2, meal, movie}] }
 *   GET  <url>?callback=f → same, as JSONP:  f({...});
 *   POST <url>  body = JSON text {name, wish1, wish2[, meal, movie]}  (Content-Type: text/plain)
 *                         → { ok:true, extras:true, max:200 }  (insert or update by name)
 *                         meal/movie are optional and only written when present in the body,
 *                         so a page that doesn't send them can never blank them.
 *
 * Wishes are not secret. The draw is NOT stored here — it lives (obfuscated) in index.html.
 */

var PEOPLE = ['Nicholas', 'Naghmeh', 'Jeni', 'Ian', 'Neda', 'Khesha'];
var SHEET_NAME = 'Wishes';
var MAX_LEN = 200;   // the page reads this from GET (`max`) and never allows longer wishes than the sheet stores

function doGet(e) {
  var out;
  try {
    out = { ok: true, max: MAX_LEN, letters: readLetters_() };
  } catch (err) {
    out = { ok: false, error: 'read failed' };
  }
  var cb = e && e.parameter && e.parameter.callback;
  return respond_(out, cb);
}

function doPost(e) {
  var data;
  try {
    data = JSON.parse((e && e.postData && e.postData.contents) || '');
  } catch (err) {
    return respond_({ ok: false, error: 'bad json' });
  }
  if (!data || typeof data !== 'object') return respond_({ ok: false, error: 'bad json' });

  var name = canonicalName_(data.name);
  if (!name) return respond_({ ok: false, error: 'unknown name' });
  var wish1 = clean_(data.wish1), wish2 = clean_(data.wish2);
  if (!wish1 || !wish2) return respond_({ ok: false, error: 'two wishes please' });
  var hasExtras = data.hasOwnProperty('meal') || data.hasOwnProperty('movie');

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (err) {
    return respond_({ ok: false, error: 'busy, try again' });
  }
  try {
    var sheet = sheet_();
    var last = sheet.getLastRow();
    var row = -1;
    if (last >= 2) {
      var names = sheet.getRange(2, 1, last - 1, 1).getValues();
      for (var i = 0; i < names.length; i++) {
        if (String(names[i][0]).trim().toLowerCase() === name.toLowerCase()) { row = i + 2; break; }
      }
    }
    if (row < 0) row = last + 1;
    // Columns A–C are plain text so a wish like "=SUM(1)" or "+1 jumper" is stored as typed, never as a formula.
    sheet.getRange(row, 1, 1, 3).setNumberFormat('@').setValues([[name, wish1, wish2]]);
    sheet.getRange(row, 4).setValue(new Date());
    if (hasExtras) sheet.getRange(row, 5, 1, 2).setNumberFormat('@').setValues([[clean_(data.meal), clean_(data.movie)]]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return respond_({ ok: true, extras: true, max: MAX_LEN });
}

/* ---------- helpers ---------- */

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, 4).setValues([['name', 'wish1', 'wish2', 'updated']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  // headers for the later meal/movie columns (only touches row 1, E–F)
  if (!sh.getRange(1, 5).getValue()) sh.getRange(1, 5, 1, 2).setValues([['meal', 'movie']]).setFontWeight('bold');
  return sh;
}

function readLetters_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, 6).getValues();
  var seen = {}, out = [];
  for (var i = 0; i < rows.length; i++) {
    var name = canonicalName_(rows[i][0]);
    if (!name || seen[name]) continue;
    var w1 = clean_(rows[i][1]), w2 = clean_(rows[i][2]);
    if (!w1 && !w2) continue;
    seen[name] = true;
    out.push({ name: name, wish1: w1, wish2: w2, meal: clean_(rows[i][4]), movie: clean_(rows[i][5]) });
  }
  return out;
}

function canonicalName_(n) {
  var s = String(n == null ? '' : n).trim().toLowerCase();
  for (var i = 0; i < PEOPLE.length; i++) if (PEOPLE[i].toLowerCase() === s) return PEOPLE[i];
  return null;
}

function clean_(s) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LEN);
}

function respond_(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback && /^[A-Za-z_$][\w$]{0,63}(\.[A-Za-z_$][\w$]{0,63}){0,3}$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
