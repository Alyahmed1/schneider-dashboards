import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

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
