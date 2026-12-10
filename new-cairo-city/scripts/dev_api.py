"""Local stand-in for the Vercel functions (npm run dev uses it through the Vite proxy)."""
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "api"))
from _common import serve  # noqa: E402


class H(BaseHTTPRequestHandler):
    def _go(self):
        route = self.path.split("?")[0].replace("/api/", "", 1).strip("/")
        serve(self, route)

    do_GET = do_POST = do_OPTIONS = _go

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print("dev api on http://127.0.0.1:8787")
    ThreadingHTTPServer(("127.0.0.1", 8787), H).serve_forever()
