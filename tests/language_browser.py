"""Exercise the actual HTTP-served language pages, no local model required."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
thread = Thread(target=server.serve_forever, daemon=True)
thread.start()
url = f'http://127.0.0.1:{server.server_port}/'
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, headless=True, args=['--no-sandbox'])
        page = browser.new_page()
        page.goto(url)
        page.locator('#statusText').wait_for()
        assert page.locator('html').get_attribute('dir') == 'ltr'
        page.locator('#language').select_option('ar')
        page.locator('[data-ui-lang="fa"]').click()
        page.wait_for_url('**/fa.html?ui=fa')
        assert page.locator('html').get_attribute('dir') == 'rtl'
        assert page.locator('#language').input_value() == 'ar'
        page.goto(url)
        page.wait_for_url('**/fa.html?ui=fa')
        assert page.locator('html').get_attribute('lang') == 'fa'
        page.locator('#topic').fill('موضوع آزمایشی')
        page.once('dialog', lambda d: d.dismiss())
        page.locator('[data-ui-lang="en"]').click()
        assert page.locator('#topic').input_value() == 'موضوع آزمایشی'
        page.once('dialog', lambda d: d.accept())
        page.locator('[data-ui-lang="en"]').click()
        page.wait_for_url('**/index.html?ui=en')
        assert page.locator('html').get_attribute('dir') == 'ltr'
        assert page.locator('#language').input_value() == 'ar'
        page.goto(url)
        assert page.locator('html').get_attribute('lang') == 'en'
        assert page.evaluate('localStorage.getItem("bookGeneratorInterfaceLanguage")') == 'en'
        assert page.locator('#topic').input_value() == ''
        print('PASS: actual page navigation, saved language, independent output language, confirmation, and no draft persistence')
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    thread.join()
