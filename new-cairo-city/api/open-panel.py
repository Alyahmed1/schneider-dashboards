from http.server import BaseHTTPRequestHandler

from _common import serve


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        serve(self, "open-panel")

    def do_POST(self):
        serve(self, "open-panel")

    def do_OPTIONS(self):
        serve(self, "open-panel")

    def log_message(self, fmt, *args):
        pass
