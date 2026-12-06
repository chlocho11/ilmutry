"""Verify the full demo against a running Node server. Usage: python tests/e2e.py 390 844."""
import os
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright, expect

width, height = map(int, sys.argv[1:3] or (1440, 900))
with socket.socket() as available:
    available.bind(("127.0.0.1", 0))
    port = available.getsockname()[1]

origin = f"http://127.0.0.1:{port}"
env = dict(os.environ, PORT=str(port), AI_API_KEY="", OPENAI_API_KEY="", ELEVENLABS_API_KEY="", SUPABASE_URL="", SUPABASE_ANON_KEY="")
app = subprocess.Popen(["node", "server.js"], env=env, stdout=subprocess.DEVNULL)
try:
    for attempt in range(80):
        try:
            with urllib.request.urlopen(origin + "/api/health", timeout=1) as response:
                assert response.status == 200
            break
        except OSError:
            if app.poll() is not None:
                raise RuntimeError("Rooted exited during startup")
            time.sleep(0.1)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("BROWSER_EXECUTABLE") or None)
        page = browser.new_page(viewport={"width": width, "height": height}, has_touch=width < 700)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.set_default_timeout(10000)
        # All app assets and data use the actual server. External fonts may be unavailable offline.
        page.route("https://fonts.**", lambda route: route.abort())
        page.goto(origin, wait_until="domcontentloaded")
        page.click("#lSample")
        expect(page.locator("#books")).to_contain_text("Jia Hui")
        page.click("[data-book=b_lim]")
        expect(page.locator("#home .tree-person")).to_have_count(15)
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.click("[data-p=sample]")
        expect(page.locator("#phead")).to_contain_text("Ah Ma")
        page.click("#seg [data-v=film]")
        expect(page.locator("#track button")).to_have_count(9)
        page.click("#bAdd")
        expect(page.locator(".call-choice.primary")).to_contain_text("Back to the market")
        page.click(".call-choice.primary")
        if not page.locator("#txt").is_visible():
            page.click("#typeMode")
        page.fill("#txt", "My neighbour held a red umbrella over the kuih.")
        page.click("#send")
        page.locator(".room-more summary").click()
        page.click("#keepLater")
        expect(page.locator("#ov")).not_to_have_class("on")
        page.reload(wait_until="domcontentloaded")
        page.click("#bAdd")
        page.click(".call-choice.primary")
        expect(page.locator("#chat")).to_contain_text("red umbrella")
        page.click("#finish")
        page.click("#noChanges")
        page.click("#saveChoice")
        page.click("#place")
        page.wait_for_function("""() => {
            const data=JSON.parse(localStorage.getItem('rooted_sample_v2'));
            return data?.conversations.find(c=>c.id==='conv_am7')?.status==='saved';
        }""")
        data = page.evaluate("JSON.parse(localStorage.rooted_sample_v2)")
        assert len(data["stories"]) == 23
        assert "red umbrella" in next(s["original"] for s in data["stories"] if s["id"] == "am7")
        assert not errors, errors
        browser.close()
    print(f"{width}x{height}: landing, bookshelf, tree, film, save for later, reload and continued chapter passed")
finally:
    app.terminate()
    app.wait(timeout=10)

