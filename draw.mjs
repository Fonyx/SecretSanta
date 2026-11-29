#!/usr/bin/env node
// Secret Santa 2026 — draw generator.
//
//   node draw.mjs            make a new random draw and write it (obfuscated) into index.html
//   node draw.mjs --check    decode the draw in index.html and check the rules
//   --file <path>            use a different HTML file
//
// It only ever prints PASS or FAIL. Nobody, including whoever runs it, sees who drew whom.

import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PEOPLE = ['Nicholas', 'Naghmeh', 'Jeni', 'Ian', 'Neda', 'Khesha', 'Nick'];
export const PARTNERS = [['Nicholas', 'Naghmeh'], ['Jeni', 'Ian'], ['Neda', 'Khesha']];
export const BEGIN = '/*DRAW:BEGIN*/', END = '/*DRAW:END*/';

const partnerOf = (name, partners) => {
  for (const [a, b] of partners) { if (a === name) return b; if (b === name) return a; }
  return null;
};

// Every person gives exactly once and receives exactly once; nobody draws themselves or their partner.
export function isValid(map, people = PEOPLE, partners = PARTNERS) {
  if (!map || typeof map !== 'object') return false;
  const givers = Object.keys(map);
  if (givers.length !== people.length || !people.every(p => givers.includes(p))) return false;
  const receivers = givers.map(g => map[g]);
  if (new Set(receivers).size !== people.length || !receivers.every(r => people.includes(r))) return false;
  return givers.every(g => map[g] !== g && map[g] !== partnerOf(g, partners));
}

export function randomDraw(people = PEOPLE, partners = PARTNERS) {
  for (let tries = 0; tries < 100000; tries++) {
    const r = [...people];
    for (let i = r.length - 1; i > 0; i--) { const j = randomInt(i + 1); [r[i], r[j]] = [r[j], r[i]]; }  // Fisher–Yates, crypto RNG
    const map = Object.fromEntries(people.map((p, i) => [p, r[i]]));
    if (isValid(map, people, partners)) return map;   // rejection sampling = uniform over valid draws
  }
  throw new Error('no valid draw');
}

// Obfuscation (not encryption): base64( keyLength | key | JSON XOR key ). Decoded by the page at reveal time.
export function encode(map) {
  const key = randomBytes(24);
  const body = Buffer.from(JSON.stringify(map), 'utf8');
  const x = Buffer.alloc(body.length);
  for (let i = 0; i < body.length; i++) x[i] = body[i] ^ key[i % key.length];
  return Buffer.concat([Buffer.from([key.length]), key, x]).toString('base64');
}
export function decode(b64) {
  const all = Buffer.from(b64, 'base64');
  const k = all[0], key = all.subarray(1, 1 + k), body = all.subarray(1 + k);
  const out = Buffer.alloc(body.length);
  for (let i = 0; i < body.length; i++) out[i] = body[i] ^ key[i % k];
  return JSON.parse(out.toString('utf8'));
}

export function readBlock(html) {
  const a = html.indexOf(BEGIN), b = html.indexOf(END);
  if (a < 0 || b < a || html.indexOf(BEGIN, a + 1) >= 0) throw new Error('markers');
  const m = html.slice(a + BEGIN.length, b).match(/^const DRAW = "([A-Za-z0-9+/=]*)";$/);
  if (!m) throw new Error('block');
  return m[1];
}
export function writeBlock(html, b64) {
  const a = html.indexOf(BEGIN), b = html.indexOf(END);
  if (a < 0 || b < a) throw new Error('markers');
  return html.slice(0, a + BEGIN.length) + `const DRAW = "${b64}";` + html.slice(b);
}
export function checkFile(file, people = PEOPLE, partners = PARTNERS) {
  try { const b64 = readBlock(readFileSync(file, 'utf8')); return !!b64 && isValid(decode(b64), people, partners); }
  catch { return false; }
}

function main() {
  const args = process.argv.slice(2);
  const fi = args.indexOf('--file');
  const file = fi >= 0 ? resolve(args[fi + 1] || '') : join(dirname(fileURLToPath(import.meta.url)), 'index.html');
  let ok = false;
  try {
    if (!args.includes('--check')) {
      const html = readFileSync(file, 'utf8');
      writeFileSync(file, writeBlock(html, encode(randomDraw())));
    }
    ok = checkFile(file);
  } catch { ok = false; }
  console.log(ok ? 'PASS' : 'FAIL');
  process.exitCode = ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
