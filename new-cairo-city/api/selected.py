from http.server import BaseHTTPRequestHandler

from _common import serve


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        serve(self, "selected")

    def do_POST(self):
        serve(self, "selected")

    def do_OPTIONS(self):
        serve(self, "selected")

    def log_message(self, fmt, *args):
        pass
