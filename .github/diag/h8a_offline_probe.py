# Diagnostic only (rehearsal repository). Reuses tests/repair_h8a_check.py's own page setup (loopback only, other hosts
# aborted, blank config, service workers blocked) and replays its functional sequence, then compares:
#   A  go offline and submit nothing (watch 4 s)
#   B  go offline, wait until no request has started for 1.5 s (max 8 s), then submit the synthetic questions
#   C  go offline and submit at once (what the test does today)
# Every request is logged with: ms since going offline, trigger (CDP initiator: type + script/line, resource type),
# local vs other host, outcome (finished / failed + reason / aborted), and whether it carried a synthetic question.
# Query values, fragments and bodies are redacted: only key names and body length are kept.
import asyncio, json, sys, time
from urllib.parse import urlsplit, parse_qsl
src = open('tests/repair_h8a_check.py', encoding='utf-8').read().replace('asyncio.run(main())', '')
H = {'__name__': 'h8a_probe'}; exec(compile(src, 'tests/repair_h8a_check.py', 'exec'), H)
OUT = sys.argv[1] if len(sys.argv) > 1 else 'h8a-probe'
Q_OFF = ['Is the metro open?', 'hello']          # the test's own offline questions (synthetic)
PRE = ['hi, is Karnak open now?', 'My passport was stolen on the train', 'HOTEL near Luxor???']

def redact(u):
    x = urlsplit(u)
    q = '&'.join(f'{k}=<redacted>' for k, _ in parse_qsl(x.query, keep_blank_values=True))
    return f'{x.scheme}://{x.netloc}{x.path}' + (f'?{q}' if q else '') + ('#<redacted>' if x.fragment else '')

def short(u):
    x = urlsplit(u or ''); return x.path.rsplit('/', 1)[-1] or x.path or (u or '')

async def run(b, scenario, attempt):
    ctx, pg, reqs = await H['new_page'](b, 'en', 390)
    cdp = await ctx.new_cdp_session(pg); await cdp.send('Network.enable')
    log, byid, t0 = [], {}, [None]
    typed = list(PRE)
    def now(): return None if t0[0] is None else round((time.monotonic() - t0[0]) * 1000)
    def will(e):
        r, ini = e['request'], e.get('initiator', {})
        top = (ini.get('stack') or {}).get('callFrames') or []
        f = top[0] if top else None
        trig = ini.get('type', '?') + (f" {short(f['url'])}:{f['lineNumber']+1}:{f['columnNumber']+1} {f.get('functionName') or '(anon)'}" if f else (f" {short(ini.get('url'))}" if ini.get('url') else ''))
        ent = {'id': e['requestId'], 'abs': time.monotonic(), 'ms': now(), 'phase': 'before-offline' if t0[0] is None else 'offline',
               'method': r['method'], 'url': redact(r['url']), 'host': 'localhost' if urlsplit(r['url']).netloc == H['HOST'] else 'OTHER: ' + urlsplit(r['url']).netloc,
               'type': e.get('type', '?'), 'trigger': trig, 'body_len': len(r.get('postData') or ''),
               'carries_question': H['carries'](r['url'], r.get('postData') or '', typed), 'outcome': 'pending'}
        byid[e['requestId']] = ent; log.append(ent)
    cdp.on('Network.requestWillBeSent', will)
    cdp.on('Network.loadingFinished', lambda e: byid.get(e['requestId'], {}).update(outcome='finished'))
    cdp.on('Network.loadingFailed', lambda e: byid.get(e['requestId'], {}).update(outcome='failed: ' + (e.get('blockedReason') or e.get('errorText', '?'))))
    cdp.on('Network.requestServedFromCache', lambda e: byid.get(e['requestId'], {}).update(cache='memory/disk'))
    await H['open_ask'](pg)
    for q in PRE: await H['send'](pg, q)
    print(f'  [{scenario}{attempt}] pre-questions answered', flush=True)
    marks = []
    await ctx.set_offline(True); t0[0] = time.monotonic(); start_pw = len(reqs)
    marks.append({'ms': 0, 'event': 'offline on'})
    if scenario == 'A':
        await pg.wait_for_timeout(4000)
    else:
        if scenario == 'B':
            quiet_since = time.monotonic()
            while time.monotonic() - t0[0] < 8:
                last = max([t0[0]] + [t0[0] + l['ms'] / 1000 for l in log if l['phase'] == 'offline'])
                if time.monotonic() - last >= 1.5: break
                await pg.wait_for_timeout(100)
            marks.append({'ms': now(), 'event': 'settled (no new request for 1.5 s)'})
        sub_from = len(reqs)
        typed.extend(Q_OFF)
        for q in Q_OFF:
            marks.append({'ms': now(), 'event': f'submit synthetic question #{Q_OFF.index(q)+1}'})
            try:
                await H['send'](pg, q)
            except Exception as e:
                marks.append({'ms': now(), 'event': f'NO ANSWER to #{Q_OFF.index(q)+1} within 8 s ({type(e).__name__})'}); break
            marks.append({'ms': now(), 'event': f'answer #{Q_OFF.index(q)+1} shown'})
        marks.append({'ms': now(), 'event': 'test-style count taken here', 'playwright_requests_since_offline': len(reqs) - start_pw, 'since_first_submit': len(reqs) - sub_from})
        await pg.wait_for_timeout(1500)
    # recompute carries with all typed questions (incl. ones submitted later)
    for l in log: pass
    await ctx.close()
    for l in log: l['ms'] = round((l.pop('abs') - t0[0]) * 1000)
    off = [l for l in log if l['phase'] == 'offline']
    pre = [l for l in log if l['phase'] == 'before-offline']
    return {'scenario': scenario, 'attempt': attempt, 'marks': marks, 'offline_requests': off,
            'before_offline_count': len(pre), 'before_offline_last': pre[-8:], 'playwright_requests_since_offline': len(reqs) - start_pw}

async def main():
    import os; os.makedirs(OUT, exist_ok=True)
    res = []
    async with H['async_playwright']() as p:
        b = await p.chromium.launch()
        for attempt in (1, 2, 3):
            for sc in ('A', 'B', 'C'):
                res.append(await run(b, sc, attempt))
        await b.close()
    json.dump(res, open(f'{OUT}/report.json', 'w'), indent=1)
    names = {'A': 'offline, nothing submitted', 'B': 'offline, settle, then submit', 'C': 'offline, submit at once (as the test)'}
    for r in res:
        print(f"\n== {r['scenario']} ({names[r['scenario']]}) attempt {r['attempt']}: {len(r['offline_requests'])} request(s) after going offline")
        for m in r['marks']: print(f"   [{m['ms']:>5} ms] -- {m['event']}" + (f"  (playwright since offline={m['playwright_requests_since_offline']}, since first submit={m['since_first_submit']})" if 'since_first_submit' in m else ''))
        print(f"   before going offline: {r['before_offline_count']} requests; the last ones:")
        for l in r['before_offline_last']:
            print(f"   [{l['ms']:>6} ms] {l['type']:<10} {l['host']:<10} {l['outcome']:<24} {short(l['url'])}  trigger: {l['trigger']}")
        for l in r['offline_requests']:
            print(f"   [{l['ms']:>5} ms] {l['method']} {l['type']:<10} {l['host']:<10} {l['outcome']:<32} carries_q={l['carries_question']} body={l['body_len']}B\n            {l['url']}\n            trigger: {l['trigger']}")
asyncio.run(main())
