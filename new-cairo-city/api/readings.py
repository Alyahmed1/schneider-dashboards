import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from _common import serve


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        serve(self, "readings")

    def do_POST(self):
        serve(self, "readings")

    def do_OPTIONS(self):
        serve(self, "readings")

    def log_message(self, fmt, *args):
        pass
