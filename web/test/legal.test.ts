// Phase 7 step 1: the privacy page and the terms must match what the app really does (docs/LEGAL_REVIEW.md).
// These tests tie the texts to the code, so a new outside service or a changed cancel rule fails here
// until the texts are updated too.
import { beforeAll, describe, expect, test } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { boot, LANGS, type App } from './boot';

const ROOT = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');
const SOURCES = [
  'index.html', 'src/legacy/app.js', '../js/cloud.js',
  ...readdirSync(resolve(ROOT, 'src/views')).map(f => 'src/views/' + f),
].map(read).join('\n');

// Every outside host the visitor app names. "auto" hosts are contacted without a tap and must be named on the
// privacy page (by the name given here); "tap" hosts are only links the visitor opens; "own" is Yalla itself.
const HOSTS: Record<string, ['auto' | 'tap' | 'own', string?]> = {
  'tamerrrabee-sketch.github.io': ['own'],
  'mvpwzobxuijvntcgvdru.supabase.co': ['own', 'Supabase'],
  'fonts.googleapis.com': ['auto', 'Google Fonts'],
  'fonts.gstatic.com': ['auto', 'Google Fonts'],
  'unpkg.com': ['auto', 'unpkg'],
  'esm.sh': ['auto', 'esm.sh'],
  'challenges.cloudflare.com': ['auto', 'Cloudflare Turnstile'],
  'api.open-meteo.com': ['auto', 'Open-Meteo'],
  'air-quality-api.open-meteo.com': ['auto', 'Open-Meteo'],
  'date.nager.at': ['auto', 'Nager.Date'],
  'api.aladhan.com': ['auto', 'AlAdhan'],
  'open.er-api.com': ['auto', 'open.er-api.com'],
  'overpass-api.de': ['auto', 'Overpass'],
  'tile.openstreetmap.org': ['auto', 'OpenStreetMap'],
  'api.qrserver.com': ['auto', 'QR Server'],
  'www.openstreetmap.org': ['tap'], 'maps.google.com': ['tap'], 'www.google.com': ['tap'], 'maps.apple.com': ['tap'],
  'translate.google.com': ['tap'], 'wa.me': ['tap'], 'www.mota.gov.eg': ['tap'], 'visa2egypt.gov.eg': ['tap'],
  'www.egypttoday.com': ['tap'],
};

const apps: Record<string, App> = {};
beforeAll(async () => {
  for (const l of LANGS) apps[l] = await boot({ lang: l });
});
const priv = (l: string) => [...apps[l].api.t('privBody'), apps[l].api.t('privJb'), apps[l].api.t('privTip'), apps[l].api.t('privPts')].join('\n');

describe('privacy page names every outside service the app contacts', () => {
  const found = [...new Set([...SOURCES.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)].map(m => m[1].toLowerCase()))];
  test('every host in the app code is classified in this test', () => {
    expect(found.filter(h => !(h in HOSTS))).toEqual([]);
  });
  for (const l of LANGS) {
    test(`${l}: every automatically contacted service is named`, () => {
      const text = priv(l);
      const missing = [...new Set(found.filter(h => HOSTS[h] && HOSTS[h][1]).map(h => HOSTS[h][1]!))].filter(n => !text.includes(n));
      expect(missing).toEqual([]);
    });
  }
  test('the GitHub Pages host is named too', () => {
    for (const l of LANGS) expect(priv(l), l).toContain('GitHub Pages');
  });
});

describe('privacy page matches what is sent', () => {
  test('error reports carry no user id, location or bookings (the text says so)', () => {
    const insert = (read('../js/cloud.js').match(/client_errors'\)\.insert\(\{[^}]*\}/) || [''])[0];
    expect(insert).toContain('msg');
    expect(insert).not.toMatch(/user_id|\blat\b|\blng\b|booking|email/);
  });
  test('error reports are trimmed after 30 days by the database (the text says so in every language)', () => {
    expect(read('../supabase/migrations/20261214_02_sos_escalation_ratelimit.sql')).toContain("delete from public.client_errors where created_at < now() - interval '30 days'");
    for (const l of LANGS) expect(priv(l), l).toMatch(/30|٣٠/);
  });
  test('the medical card is never sent to the database (the text says it stays on the phone)', () => {
    const cloud = read('../js/cloud.js');
    expect(cloud).not.toMatch(/\bmed\b|blood|allerg/i);
  });
  test('the trip plan itself is not saved to the database, only the preferences (the text no longer says otherwise)', () => {
    const cloud = read('../js/cloud.js');
    expect(cloud).not.toMatch(/itin/);
    expect(priv('en')).not.toMatch(/trip, bookings and settings/);
  });
  test('the privacy page names the in-app database deletion (Phase 7 step 2b) and what it keeps, in every language', () => {
    for (const l of LANGS) {
      expect(apps[l].api.t('privBody').length, l).toBe(9);
      expect(apps[l].api.t('privBody')[8], l).toContain(apps[l].api.t('ddT'));
    }
    expect(priv('en')).not.toContain('not available yet');
    expect(priv('en')).toMatch(/sign-in account itself is not deleted/);
    // the screen really calls the server function with the confirmation word, and the server keeps auth.users
    const cloud = read('../js/cloud.js');
    expect(cloud).toMatch(/rpc\('delete_my_data', \{ p_confirm: word \}\)/);
    expect(read('../supabase/migrations/20261214_14_delete_my_data.sql')).not.toMatch(/delete from auth\.users/);
  });
});

describe('terms match the cancel rule and the booking flow', () => {
  test('the app does not treat a local estimate as cancellable', () => {
    expect(apps.en.m.canCancel({ status: 'confirmed' })).toBe(false);
    expect(apps.en.m.canCancel({ cloudId: 'server1', status: 'confirmed' })).toBe(true);
  });
  for (const l of LANGS) {
    test(`${l}: the terms avoid an unenforced cutoff and explain the 6-digit start code`, () => {
      const s = String(apps[l].api.t('termsL'));
      expect(s).not.toMatch(/24|٢٤/);
      expect(s).toMatch(/6|٦/);
      expect(s.split('|').length).toBe(9);
    });
  }
  test('English terms: guide-set price, free times only, no online payment', () => {
    const s = apps.en.api.t('termsL');
    expect(s).toContain("guide's own price");
    expect(s).toContain('free time the guide has opened');
    expect(s).not.toContain('any time before the service starts');
  });
});
