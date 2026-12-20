#!/usr/bin/env python3
"""Start Review Helper:  python run.py   (then your browser opens on http://127.0.0.1:8765)"""
import argparse, sys, threading, time, webbrowser

try:
    from review_helper.server import app
except ImportError as e:  # friendly message instead of a stack trace
    sys.exit(f"Missing a package ({e}).\nInstall everything with:  pip install -r requirements.txt")


def main():
    ap = argparse.ArgumentParser(description="Review Helper – anime review tables with graphs")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true", help="do not open the browser automatically")
    args = ap.parse_args()
    url = f"http://127.0.0.1:{args.port}/"
    if not args.no_browser:
        threading.Thread(target=lambda: (time.sleep(1.0), webbrowser.open(url)), daemon=True).start()
    print(f"Review Helper running at {url}   (Ctrl+C to stop)")
    app.run(host="127.0.0.1", port=args.port, debug=False, threaded=True)


if __name__ == "__main__":
    main()
