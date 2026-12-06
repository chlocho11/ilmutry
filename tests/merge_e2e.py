"""Merge a new relative into Ah Kong from an actual v2 family tree."""
import os
from pathlib import Path
import subprocess
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright


def run():
    root = Path(__file__).resolve().parents[1]
    port = os.environ.get("ROOTED_MERGE_PORT", "5701")
    url = f"http://127.0.0.1:{port}"
    env = {**os.environ, "PORT": port, "AI_API_KEY": "", "OPENAI_API_KEY": "",
           "ELEVENLABS_API_KEY": "", "SUPABASE_URL": "", "SUPABASE_ANON_KEY": ""}
    server = subprocess.Popen(["node", "server.js"], cwd=root, env=env, stdout=subprocess.DEVNULL)
    try:
        for _ in range(100):
            if server.poll() is not None:
                raise RuntimeError("Rooted could not start its test server")
            try:
                with urlopen(url + "/api/config", timeout=1):
                    break
            except OSError:
                time.sleep(0.1)
        else:
            raise RuntimeError("Rooted test server did not become ready")

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.getenv("BROWSER_EXECUTABLE") or None)
            try:
                pg = browser.new_context(viewport={"width": 1280, "height": 860}).new_page()
                pg.route("https://**/*", lambda route: route.abort())
                errors = []
                pg.on("pageerror", lambda error: errors.append(str(error)))
                pg.goto(url)
                pg.get_by_role("button", name="See a sample family", exact=True).click()
                pg.locator("[data-book=b_lim]").click()
                pg.locator("#addp").click()
                pg.locator("#c").fill("Kong Kong")
                pg.locator("#save").click()
                pg.get_by_role("button", name="Edit Kong Kong", exact=True).click()
                pg.locator("#advancedKin").click()
                db = lambda: pg.evaluate("JSON.parse(localStorage.rooted_sample_v2)")
                before = db()
                people = {p["call_name"]: p["id"] for p in before["people"]}
                duplicate, keep = people["Kong Kong"], people["Ah Kong"]
                child = people["Papa"]
                pg.locator("#k").select_option("parent")
                pg.locator("#w").select_option(child)
                pg.locator("#con").click()
                pg.wait_for_function("""([parent, child]) => JSON.parse(localStorage.rooted_sample_v2).relations.some(
                    r => r.kind === 'parent' && r.a === parent && r.b === child)""", arg=[duplicate, child])
                pg.locator("#mg").select_option(keep)
                pg.locator("#merge").click()
                assert len(db()["people"]) == 16
                pg.locator("#merge").click()
                pg.wait_for_function("id => !JSON.parse(localStorage.rooted_sample_v2).people.some(p => p.id === id)", arg=duplicate)
                after = db()
                assert len(after["people"]) == 15
                retained = next(p for p in after["people"] if p["id"] == keep)
                assert "Kong Kong" in retained["aliases"]
                assert not any(duplicate in (r["a"], r["b"]) for r in after["relations"])
                assert any(r["a"] == keep and r["b"] == child and r["kind"] == "parent" for r in after["relations"])
                assert before["stories"] == after["stories"]
                assert before["family_members"] == after["family_members"]
                assert before["conversations"] == after["conversations"]
                pg.locator("#x").click()
                pg.reload()
                pg.locator("[data-p=sample]").wait_for()
                assert pg.locator(".tree-person").count() == 15
                assert not errors, errors
                print("Merge preserved the existing page, alias, chapters, membership and conversations.")
            finally:
                browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)


if __name__ == "__main__":
    run()
