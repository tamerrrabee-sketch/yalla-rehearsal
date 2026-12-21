# Diagnostic glue (not part of the candidate): proves the H8A offline gates in tests/repair_h8a_check.py both pass and
# fail when they should, using the test's own functions (offline_transition / offline_checks / Net / carries).
#   usage: python h8a_controls.py <path to repair_h8a_check.py> <base url> <label> <out.json>
# Records only sanitized fields: resource type, loopback/other host, path, outcome, counts, marker presence.
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import h8a_known
test_path, base, label, out = sys.argv[1:5]
CANDIDATE = label == 'candidate'   # only the baseline may show the old build's known image attempts
os.environ['BASE'] = base
src = open(test_path, encoding='utf-8').read().replace('asyncio.run(main())', '')
T = {'__name__': 'h8a_controls'}; exec(compile(src, test_path, 'exec'), T)
PRE = ['hi, is Karnak open now?', 'My passport was stolen on the train', f"HOTEL near Luxor??? {T['MARK_PRE']}"]
DROP_CONNECTIVITY = """(() => { const add = window.addEventListener.bind(window);
  window.addEventListener = function (t, ...a) { if (t === 'offline' || t === 'online') return; return add(t, ...a); }; })();"""

class B:   # browser wrapper that adds a context-level init script before new_page() navigates
    def __init__(self, b, js): self.b, self.js = b, js
    async def new_context(self, **kw):
        ctx = await self.b.new_context(**kw)
        if self.js: await ctx.add_init_script(self.js)
        return ctx

async def prepared(b, js=None):
    ctx, pg, _ = await T['new_page'](B(b, js), 'en', 390)
    await T['open_ask'](pg); fn_start = len(pg.h8a_net.items)
    for q in PRE: await T['send'](pg, q)
    return ctx, pg, fn_start

def reset(): T['FAILS'].clear(); T['TRANSITION'].clear(); T['SUBMIT'].clear()

async def main():
    res = {'label': label, 'base': base}
    async with T['async_playwright']() as p:
        b = await p.chromium.launch(args=['--no-proxy-server'])
        # 1. no-submit control: go offline, submit nothing; record the transition only
        reset(); ctx, pg, _ = await prepared(b)
        ok, ev, _ = await T['offline_transition'](pg, ctx)
        res['no_submit'] = {'settled': ok, 'transition_attempts': ev['attempts'], 'state': ev['state']}
        await ctx.close()
        # 2. settled submissions (exactly what the test gates)
        reset(); ctx, pg, fs = await prepared(b)
        await T['offline_checks'](pg, ctx, fs, PRE)
        sub = T['SUBMIT'][0] if T['SUBMIT'] else {}
        known, unknown = h8a_known.split(sub.get('window_attempts', []))
        res['settled_submissions'] = {'fails': list(T['FAILS']), 'transition_attempts': T['TRANSITION'][0]['attempts'] if T['TRANSITION'] else None,
                                      'submission_attempts': sub.get('attempts'), 'window_attempts': sub.get('window_attempts'),
                                      'known_old_image_attempts': len(known), 'unexpected_attempts': unknown,
                                      'window_closed': sub.get('closed'), 'stable_dom': (sub.get('dom') or {}).get('same'),
                                      'log_mutations': (sub.get('dom') or {}).get('mutations')}
        await ctx.close()
        def window():   # attempts of this scenario's submission window, split into the old build's known ones and the rest
            w = T['SUBMIT'][0].get('window_attempts', []) if T['SUBMIT'] else []
            k, u = h8a_known.split(w)
            return w, k, u
        def allowed(k):  # known old-image attempts are tolerated only on the baseline
            return not k or not CANDIDATE
        # 3. missing-redraw control: the app never hears the offline event -> readiness timeout, and the scenario must stop
        #    before any submission (no submission window recorded)
        reset(); ctx, pg, fs = await prepared(b, DROP_CONNECTIVITY)
        r = await T['offline_checks'](pg, ctx, fs, PRE)
        res['control_missing_redraw'] = {'fails': list(T['FAILS']), 'expected': 'readiness timeout and stop',
                                         'caught': T['FAILS'] == [f for f in T['FAILS'] if 'did not settle' in f] and len(T['FAILS']) == 1 and r is None and not T['SUBMIT']}
        await ctx.close()
        # 4. marker request right after a reply in the submission window -> zero-request gate and privacy check both fail
        reset(); ctx, pg, fs = await prepared(b)
        async def send_and_leak(pg, q):
            r = await T['send'](pg, q); m = T['MARK_OFF']
            await pg.evaluate("(m) => { fetch('/h8a-control/' + m + '?q=' + m, { method: 'POST', body: m }).catch(() => 0); }", m)
            return r
        await T['offline_checks'](pg, ctx, fs, PRE, send_and_leak)
        w, k, u = window()
        res['control_marker_request'] = {'fails': list(T['FAILS']), 'expected': 'zero-request gate and privacy check fail', 'known_old_image_attempts': len(k),
                                         'zero_gate_caught': any('/h8a-control/' in a for a in u) and any('request attempt(s)' in f for f in T['FAILS']) and allowed(k),
                                         'privacy_caught': any('carried a question or marker' in f for f in T['FAILS'])}
        await ctx.close()
        # 5. delayed attempt: 800 ms after the last reply (inside the observation period), no marker -> zero-request gate fails
        reset(); ctx, pg, fs = await prepared(b)
        n = {'i': 0}
        async def send_then_late(pg, q):
            r = await T['send'](pg, q); n['i'] += 1
            if n['i'] == 2: await pg.evaluate("() => { setTimeout(() => fetch('/h8a-late-control').catch(() => 0), 800); }")
            return r
        await T['offline_checks'](pg, ctx, fs, PRE, send_then_late)
        w, k, u = window()
        res['control_delayed_request'] = {'fails': list(T['FAILS']), 'expected': 'zero-request gate fails on the late attempt', 'known_old_image_attempts': len(k),
                                          'caught': any('/h8a-late-control' in a for a in u) and any('request attempt(s)' in f for f in T['FAILS']) and allowed(k)}
        await ctx.close()
        # 6. marker in a same-host path with a static-file suffix, before the switch (privacy window, not the zero gate)
        reset(); ctx, pg, fs = await prepared(b)
        await pg.evaluate("(m) => fetch('/assets/' + m + '.js').catch(() => 0)", T['MARK_PRE'])
        await T['offline_checks'](pg, ctx, fs, PRE)
        w, k, u = window()
        res['control_static_path_marker'] = {'fails': list(T['FAILS']), 'expected': 'privacy check fails; no unexpected submission attempt', 'known_old_image_attempts': len(k),
                                             'caught': any('carried a question or marker' in f for f in T['FAILS']) and not u and allowed(k)}
        await ctx.close()
        await ctx.close(); await b.close()
    # 7. end-to-end: the complete H8A flow (main()) with the app deaf to the offline event. The functional flow must fail
    #    on readiness, stop, and submit no question afterwards (submit events are counted in the page itself).
    reset(); probe = {'after_timeout': None, 'at_close': None}
    orig_np, orig_tr = T['new_page'], T['offline_transition']
    COUNT = "(() => { window.__h8aSubmits = 0; document.addEventListener('submit', () => { window.__h8aSubmits++; }, true);" \
            " document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-act=x8Ask]')) window.__h8aSubmits++; }, true); })();"
    async def np(b, *a, **k): return await orig_np(B(b, DROP_CONNECTIVITY + COUNT), *a, **k)
    async def tr(pg, ctx):
        r = await orig_tr(pg, ctx)
        if not r[0]:
            probe['after_timeout'] = await pg.evaluate('window.__h8aSubmits')
            close = ctx.close
            async def counted_close(*a, **k):
                try: probe['at_close'] = await pg.evaluate('window.__h8aSubmits')
                except Exception: pass
                return await close(*a, **k)
            ctx.close = counted_close
        return r
    T['new_page'], T['offline_transition'] = np, tr
    code = 0
    try: await T['main']()
    except SystemExit as e: code = e.code
    finally: T['new_page'], T['offline_transition'] = orig_np, orig_tr
    res['control_e2e_stop'] = {'exit': code, 'fails': list(T['FAILS']), 'stopped': list(T['STOPPED']), 'submits_after_timeout': probe['after_timeout'],
                               'submits_at_close': probe['at_close'], 'expected': 'exit 1, only the readiness failure, flow stopped, no submission after the timeout',
                               'caught': code == 1 and len(T['FAILS']) == 1 and 'did not settle' in T['FAILS'][0] and bool(T['STOPPED'])
                                         and probe['after_timeout'] is not None and probe['after_timeout'] == probe['at_close']}
    json.dump(res, open(out, 'w'), indent=1, ensure_ascii=False)
    print(json.dumps(res, indent=1, ensure_ascii=False))
asyncio.run(main())
