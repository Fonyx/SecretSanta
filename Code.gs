/**
 * Secret Santa 2026 — letters backend (Google Apps Script web app).
 *
 * Paste this into Extensions → Apps Script of your Google Sheet, then
 * Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 *
 * Sheet tab "Wishes", columns: name | wish1 | wish2 | updated | meal | movie | link1 | link2 | photo1 | photo2 | games | list
 * (created automatically). Columns E onwards were added later, AFTER `updated`, so columns A–D never move.
 * photo1/photo2 hold a small JPEG as a data URL (data:image/jpeg;base64,…), at most PHOTO_MAX characters.
 *
 *   GET  <url>            → { ok:true, max:200, links:true, photos:true,
 *                              letters:[{name, wish1, wish2, meal, movie, link1, link2, photo1:bool, photo2:bool}] }
 *                           (photo flags only — the pictures are too big to send on every 20-second refresh)
 *   GET  <url>?photos=Name → { ok:true, photo1, photo2 }   that person's photos as data URLs ('' if none)
 *   GET  <url>?callback=f → same, as JSONP:  f({...});
 *   POST <url>  body = JSON text {name, wish1, wish2[, meal, movie][, link1, link2][, photo1][, photo2]}
 *                         (Content-Type: text/plain)
 *                         → { ok:true, extras:true, links:true, photos:true, max:200 }  (insert or update by name)
 *                         meal/movie, link1/link2, photo1 and photo2 are optional, each only written when
 *                         present in the body, so a page that doesn't send them can never blank them.
 *                         photoN: '' removes the photo; an invalid photo rejects the whole save (nothing written).
 *
 * Kids (not in the Secret Santa draw — just a wish list for everyone to see):
 *   GET  <url>            → also includes  kids:[{name, list:[...], meal, movie, games}]
 *   POST <url>  body = JSON text {action:'kid', name, list:[up to 5 wishes], meal, movie, games}
 *                         → { ok:true, kid:true }   (insert or update by name; at least one wish)
 *   A kid's row uses name, updated, meal, movie, games and list (one wish per line); wish1/wish2 stay
 *   empty, so kids never count as Secret Santa letters.
 *
 * Wishes are not secret. The draw is NOT stored here — it lives (obfuscated) in index.html.
 */

var PEOPLE = ['Nicholas', 'Naghmeh', 'Jeni', 'Ian', 'Neda', 'Khasha'];
var KIDS = ['Nick', 'Sasha', 'Lyra'];        // wish list only — not in the draw
var KID_LIST_MAX = 5;
var SHEET_NAME = 'Wishes';
var MAX_LEN = 200;   // the page reads this from GET (`max`) and never allows longer wishes than the sheet stores
var LINK_MAX = 500;  // links only: http(s) web addresses, anything else is stored as blank
var PHOTO_MAX = 49000; // characters; a Sheets cell holds 50,000

function doGet(e) {
  var out;
  var who = e && e.parameter && e.parameter.photos;
  try {
    out = who ? readPhotos_(who) : { ok: true, max: MAX_LEN, links: true, photos: true, letters: readLetters_(), kids: readKids_() };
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
  if (data.action === 'kid') return saveKid_(data);

  var name = canonicalName_(data.name);
  if (!name) return respond_({ ok: false, error: 'unknown name' });
  var wish1 = clean_(data.wish1), wish2 = clean_(data.wish2);
  if (!wish1 || !wish2) return respond_({ ok: false, error: 'two wishes please' });
  var hasExtras = data.hasOwnProperty('meal') || data.hasOwnProperty('movie');
  var hasLinks = data.hasOwnProperty('link1') || data.hasOwnProperty('link2');
  var photos = {};
  for (var p = 1; p <= 2; p++) {
    if (!data.hasOwnProperty('photo' + p)) continue;
    var ph = cleanPhoto_(data['photo' + p]);
    if (ph === null) return respond_({ ok: false, error: 'bad photo' });
    photos[p] = ph;
  }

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
    if (hasLinks) sheet.getRange(row, 7, 1, 2).setNumberFormat('@').setValues([[cleanLink_(data.link1), cleanLink_(data.link2)]]);
    for (var slot in photos) sheet.getRange(row, 8 + Number(slot)).setNumberFormat('@').setValue(photos[slot]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return respond_({ ok: true, extras: true, links: true, photos: true, max: MAX_LEN });
}

/* ---------- kids: a wish list, meal, movie and games (no draw) ---------- */

function saveKid_(data) {
  var name = canonicalKid_(data.name);
  if (!name) return respond_({ ok: false, error: 'unknown name' });
  var raw = Object.prototype.toString.call(data.list) === '[object Array]' ? data.list : [];
  var list = [];
  for (var i = 0; i < raw.length && list.length < KID_LIST_MAX; i++) {
    var w = clean_(raw[i]);
    if (w) list.push(w);
  }
  if (!list.length) return respond_({ ok: false, error: 'one wish please' });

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
      for (var j = 0; j < names.length; j++) {
        if (String(names[j][0]).trim().toLowerCase() === name.toLowerCase()) { row = j + 2; break; }
      }
    }
    if (row < 0) row = last + 1;
    sheet.getRange(row, 1).setNumberFormat('@').setValue(name);
    sheet.getRange(row, 4).setValue(new Date());
    sheet.getRange(row, 5, 1, 2).setNumberFormat('@').setValues([[clean_(data.meal), clean_(data.movie)]]);
    sheet.getRange(row, 11, 1, 2).setNumberFormat('@').setValues([[clean_(data.games), list.join('\n')]]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return respond_({ ok: true, kid: true, max: MAX_LEN });
}

function readKids_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, 12).getValues();
  var seen = {}, out = [];
  for (var i = 0; i < rows.length; i++) {
    var name = canonicalKid_(rows[i][0]);
    if (!name || seen[name]) continue;
    var list = String(rows[i][11] == null ? '' : rows[i][11]).split('\n');
    var clean = [];
    for (var k = 0; k < list.length && clean.length < KID_LIST_MAX; k++) { var w = clean_(list[k]); if (w) clean.push(w); }
    if (!clean.length) continue;
    seen[name] = true;
    out.push({ name: name, list: clean, meal: clean_(rows[i][4]), movie: clean_(rows[i][5]), games: clean_(rows[i][10]) });
  }
  return out;
}

function canonicalKid_(n) {
  var s = String(n == null ? '' : n).trim().toLowerCase();
  for (var i = 0; i < KIDS.length; i++) if (KIDS[i].toLowerCase() === s) return KIDS[i];
  return null;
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
  if (!sh.getRange(1, 7).getValue()) sh.getRange(1, 7, 1, 2).setValues([['link1', 'link2']]).setFontWeight('bold');
  if (!sh.getRange(1, 9).getValue()) sh.getRange(1, 9, 1, 2).setValues([['photo1', 'photo2']]).setFontWeight('bold');
  if (!sh.getRange(1, 11).getValue()) sh.getRange(1, 11, 1, 2).setValues([['games', 'list']]).setFontWeight('bold');
  return sh;
}

function readLetters_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, 10).getValues();
  var seen = {}, out = [];
  for (var i = 0; i < rows.length; i++) {
    var name = canonicalName_(rows[i][0]);
    if (!name || seen[name]) continue;
    var w1 = clean_(rows[i][1]), w2 = clean_(rows[i][2]);
    if (!w1 && !w2) continue;
    seen[name] = true;
    out.push({ name: name, wish1: w1, wish2: w2, meal: clean_(rows[i][4]), movie: clean_(rows[i][5]),
              link1: cleanLink_(rows[i][6]), link2: cleanLink_(rows[i][7]),
              photo1: !!cleanPhoto_(rows[i][8]), photo2: !!cleanPhoto_(rows[i][9]) });
  }
  return out;
}

function readPhotos_(who) {
  var name = canonicalName_(who);
  if (!name) return { ok: false, error: 'unknown name' };
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last >= 2) {
    var names = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < names.length; i++) {
      if (canonicalName_(names[i][0]) === name) {
        var p = sh.getRange(i + 2, 9, 1, 2).getValues()[0];
        return { ok: true, photo1: cleanPhoto_(p[0]) || '', photo2: cleanPhoto_(p[1]) || '' };
      }
    }
  }
  return { ok: true, photo1: '', photo2: '' };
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

function cleanLink_(s) {
  s = String(s == null ? '' : s).trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  if (/\s/.test(s) || s.length > LINK_MAX || !/^https?:\/\/[^\/\s?#]+\.[^\/\s?#]+/i.test(s)) return '';
  return s;
}

// '' for none, the data URL if it is a plausible small JPEG, null if it is anything else
function cleanPhoto_(s) {
  s = String(s == null ? '' : s).trim();
  if (!s) return '';
  if (s.length > PHOTO_MAX || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/]+=*$/.test(s)) return null;
  return s;
}

function respond_(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback && /^[A-Za-z_$][\w$]{0,63}(\.[A-Za-z_$][\w$]{0,63}){0,3}$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
