"""Check the built Vite site in Chromium, with cloud and external calls intercepted."""
import asyncio
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright, expect

BASE = os.environ.get('BASE', 'http://localhost:8765/')
ORIGIN = urlsplit(BASE).netloc


async def local_only(route):
    url = urlsplit(route.request.url)
    if url.netloc != ORIGIN:
        return await route.abort()
    if url.path.endswith('/config.js'):
        return await route.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript')
    await route.continue_()


async def main():
    async with async_playwright() as p:
        kwargs = {'executable_path': '/usr/bin/google-chrome', 'args': ['--no-sandbox']} if Path('/usr/bin/google-chrome').exists() and not os.environ.get('CI') else {}
        browser = await p.chromium.launch(**kwargs)
        for width, lang in ((390, 'en'), (390, 'ar'), (1280, 'en')):
            ctx = await browser.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce', service_workers='block')
            await ctx.route('**/*', local_only)
            await ctx.add_init_script(f"sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1',JSON.stringify({{onboarded:true,lang:'{lang}',langChosen:true}}));")
            pg = await ctx.new_page()
            await pg.goto(BASE)
            await expect(pg.locator('main h1')).to_be_visible()
            await expect(pg.locator('.home-quick')).to_have_count(3)
            assert await pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
            assert await pg.locator('html').get_attribute('dir') == ('rtl' if lang == 'ar' else 'ltr')
            more = pg.locator('[data-home-more]')
            assert not await more.evaluate('el => el.open')
            await more.locator('summary').click()
            await pg.evaluate('YallaApp.render()')
            assert await more.evaluate('el => el.open')
            await pg.locator('.home-quick[data-v="trip"]').click()
            await expect(pg.locator('body')).to_have_attribute('data-view', 'trip')
            await pg.wait_for_function('() => !!window.YC')
            await pg.evaluate('''() => {
                window.sosCalls = 0;
                Object.assign(window.YC, {
                    enabled: true,
                    sendSOS: async () => { window.sosCalls++; return {ok: true, location: false}; }
                });
            }''')
            await pg.locator('#sos').focus()
            await pg.keyboard.press('Enter')
            dialog = pg.locator('#sos-dialog')
            await expect(dialog.locator('a[href="tel:122"]')).to_be_focused()
            await expect(dialog.locator('a[href="tel:123"]')).to_be_visible()
            assert await pg.evaluate('window.sosCalls') == 0
            await pg.keyboard.press('Shift+Tab')
            await expect(dialog.locator('[data-close]')).to_be_focused()
            await dialog.locator('[data-record]').click()
            await expect(dialog.locator('#sos-d')).to_have_text(await pg.evaluate("YallaApp.t('sosRecordedNoLocation')"))
            assert await pg.evaluate('window.sosCalls') == 1
            await pg.keyboard.press('Escape')
            await expect(pg.locator('#sos')).to_be_focused()
            await ctx.close()
        # Real worker control and network loss: key shell and separately emitted chunks must open.
        # As in CI, serve the dist with its cloud configuration blanked before testing the worker.
        ctx = await browser.new_context()
        pg = await ctx.new_page()
        await pg.goto(BASE + 'manifest.webmanifest')
        await pg.evaluate("() => caches.open('not-yalla-cache').then(c => c.put('marker', new Response('keep')))")
        await pg.goto(BASE)
        await pg.evaluate("() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => true)")
        await pg.wait_for_function('() => !!navigator.serviceWorker.controller')
        await ctx.set_offline(True)
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function('() => !!window.YallaApp')
        await pg.evaluate("YallaApp.go('bargain')")
        await expect(pg.locator('main')).to_be_visible()
        await expect(pg.locator('#bg-ask')).to_be_visible()
        assert await pg.evaluate("caches.has('not-yalla-cache')")
        await browser.close()
    print('Journey checks passed: desktop/mobile/RTL, disclosure, SOS explicit recording and focus return, offline shell and lazy route.')


if __name__ == '__main__':
    asyncio.run(main())
