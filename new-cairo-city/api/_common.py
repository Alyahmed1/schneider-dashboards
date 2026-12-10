"""Stateless street-lighting engine for Vercel.

Re-uses the real server.py logic (copied unchanged as _server.py). The only
state is a small per-visitor cookie holding the last mode pressed for each panel,
so On / Off / Load Shedding / Shutdown behave exactly as on the AVEVA laptop.
"""
from __future__ import annotations

import base64
import copy
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _server as eng  # noqa: E402

eng._dbg = lambda *a, **k: None  # no debug log file on a read-only host

COOKIE = "sl_demo"
BASE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "readings.json")
with open(BASE_PATH, "r", encoding="utf-8") as _f:
    _BASE = json.load(_f)

try:
    from zoneinfo import ZoneInfo

    _TZ = ZoneInfo("Africa/Cairo")
except Exception:  # pragma: no cover
    _TZ = timezone(timedelta(hours=2))


def _stamp(ts: float):
    d = datetime.fromtimestamp(ts, _TZ)
    return d.strftime("%Y-%m-%d"), d.strftime("%H:%M:%S")


def _read_cookie(headers) -> dict:
    raw = headers.get("Cookie") or ""
    for part in raw.split(";"):
        k, _, v = part.strip().partition("=")
        if k == COOKIE and v:
            try:
                pad = "=" * (-len(v) % 4)
                data = json.loads(base64.urlsafe_b64decode(v + pad).decode("utf-8"))
                if isinstance(data, dict):
                    return data
            except Exception:
                pass
    return {}


def _write_cookie(state: dict) -> str:
    raw = base64.urlsafe_b64encode(json.dumps(state, separators=(",", ":")).encode("utf-8")).decode("ascii")
    return "%s=%s; Path=/; Max-Age=86400; SameSite=Lax" % (COOKIE, raw.rstrip("="))


def build(state: dict) -> dict:
    now = time.time()
    t0 = float(state.get("t0") or now)
    modes = state.get("m") or {}
    when = state.get("w") or {}
    elapsed = max(0.0, now - t0)

    data = copy.deepcopy(_BASE)
    data["source"] = "demo"
    data["selectedSite"] = state.get("sel") or ""
    eng.normalize_sites(data)
    for sid, site in data.get("sites", {}).items():
        site["_sid"] = sid
        mode = modes.get(sid) or "On"
        if mode not in eng.MODES:
            mode = "On"
        running = mode in ("On", "LoadShedding")
        if running:
            site["burnTime"] = int(site.get("burnTime") or 400) + int(elapsed * 0.2)
            meter = site.setdefault("meter", {})
            meter["kwh"] = round(float(meter.get("kwh") or 1000) + elapsed * 0.07, 2)
        site["alarmEvents"] = {}
        eng.apply_mode_to_site(site, mode, live=True)
        # alarms raised by a button press get that press time (stable between polls)
        changed = when.get(sid)
        for key, ev in site["alarmEvents"].items():
            if (sid, key) in eng.DEMO_ALARM_WHEN:
                date, clock = eng.DEMO_ALARM_WHEN[(sid, key)]
            else:
                date, clock = _stamp(float(changed or t0))
            ev["date"], ev["time"] = date, clock
    eng.apply_daily_hours(data)
    eng.recount_totals(data)
    data["updated"] = datetime.now(_TZ).strftime("%Y-%m-%dT%H:%M:%S")
    return data


def _body(handler) -> dict:
    length = int(handler.headers.get("Content-Length") or 0)
    raw = handler.rfile.read(length).decode("utf-8") if length else ""
    if not raw:
        return {}
    try:
        value = json.loads(raw)
        return value if isinstance(value, dict) else {}
    except json.JSONDecodeError:
        return {}


def serve(handler, route: str) -> None:
    parsed = urlparse(handler.path)
    qs = parse_qs(parsed.query)
    state = _read_cookie(handler.headers)
    fresh = "t0" not in state
    if fresh:
        state["t0"] = time.time()
    state.setdefault("m", {})
    state.setdefault("w", {})
    code, payload = 200, {}

    if handler.command == "OPTIONS":
        code = 204
    elif route == "readings":
        payload = build(state)
    elif route == "selected":
        payload = {"selectedSite": state.get("sel") or ""}
    elif route == "select":
        body = _body(handler)
        site = ((qs.get("site") or [""])[0] or str(body.get("site") or "")).strip()
        state["sel"] = site if site in eng.VALID_SITES else ""
        payload = {"ok": True, "selectedSite": state["sel"]}
    elif route == "control":
        body = _body(handler)
        site = ((qs.get("site") or [""])[0] or str(body.get("site") or "")).strip()
        mode = ((qs.get("mode") or [""])[0] or str(body.get("mode") or "")).strip()
        if site not in eng.VALID_SITES or mode not in eng.MODES:
            code, payload = 400, {"ok": False, "error": "site HQ/Box1-4 and mode On/Off/LoadShedding/Shutdown"}
        else:
            state["m"][site] = mode
            state["w"][site] = time.time()
            state["sel"] = site
            payload = {"ok": True, "site": site, "mode": mode}
    elif route == "open-panel":
        payload = {"ok": True}
    else:
        code, payload = 404, {"ok": False}

    body = json.dumps(payload).encode("utf-8")
    handler.send_response(code)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
    handler.send_header("Content-Length", str(len(body)))
    if code != 400 and code != 404:
        handler.send_header("Set-Cookie", _write_cookie(state))
    handler.end_headers()
    if code != 204:
        handler.wfile.write(body)
