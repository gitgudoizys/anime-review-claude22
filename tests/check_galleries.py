"""Optional browser regression check. Requires Playwright with Chromium installed."""
from pathlib import Path
from threading import Thread
from unittest.mock import patch
import os
import sys

from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from review_helper.server import app


def check(page, url):
    calls = []
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: calls.append(req.url) if req.url.endswith("/api/vesperglass") else None)
    card = page.locator(".stat").first
    glass = page.locator('iframe[title="Vesperglass"]')
    garden = page.locator('iframe[title="Rating Garden"]')
    view = glass.content_frame

    def discover():
        expect(card).to_be_visible()
        expect(page.locator('#nav a[href="#/vesperglass"], #nav a[href="#/rating-garden"]')).to_have_count(0)
        card.locator("b").click(click_count=4)
        expect(glass).not_to_be_visible()
        card.locator("span").click()
        expect(glass).to_be_visible()
        expect(view.locator("#count")).not_to_be_empty()

    page.goto(url)
    discover()
    assert not calls
    view.locator("#refresh").click()
    expect(view.locator(".pane")).to_have_count(28)
    view.locator(".pane").first.click()
    view.locator("#windowName").fill("Saved edit")
    view.locator("#save").click()
    view.locator("#order").select_option("glow")
    view.locator("#next").click()
    page.reload()
    discover()
    expect(view.locator("#range")).to_have_text("2 / 2")
    expect(view.locator("#order")).to_have_value("glow")
    view.locator("#batch").click()
    assert "Saved edit" in view.locator("#rows").input_value()
    view.locator("#cancelAll").click()
    assert len(calls) == 1

    # The statue sits midway between the inside pair of windows on floor two.
    view.locator("#previous").click()
    left, right = [view.locator(".pane").nth(i).bounding_box() for i in (13, 14)]
    scene = view.locator("#scene").bounding_box()
    x = (left["x"] + left["width"] + right["x"]) / 2
    page.mouse.click(x, scene["y"] + scene["height"] * 234 / 480)
    expect(garden).to_be_visible()
    expect(glass).not_to_be_visible()
    page.go_back()
    expect(glass).to_be_visible()
    page.go_back()
    expect(card).to_be_visible()
    discover()
    assert len(calls) == 1
    assert not errors, errors


if __name__ == "__main__":
    data = {"windows": [[f"Show {i}", "Season 1", "1,2,3,4,5,6,7,8,9,10,8,9"] for i in range(31)], "skipped": 0}
    with make_server("127.0.0.1", 0, app, threaded=True) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with patch("review_helper.analysis.vesperglass_windows", return_value=data):
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
                check(browser.new_page(reduced_motion="reduce"), f"http://127.0.0.1:{server.server_port}/")
                browser.close()
                print("Gallery checks passed")
        finally:
            server.shutdown()
