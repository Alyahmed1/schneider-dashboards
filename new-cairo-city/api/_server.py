#!/usr/bin/env python3
"""Local map + AVEVA readings server for InTouch Web_Browser (port 18080)."""
from __future__ import annotations

import copy
import json
import os
import random
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(ROOT, "data")
READINGS_PATH = os.path.join(DATA_DIR, "readings.json")
SELECTED_PATH = os.path.join(DATA_DIR, "selected_site.txt")
OPEN_PANEL_PATH = os.path.join(DATA_DIR, "open_panel.txt")
PANEL_NOW_PATH = os.path.join(DATA_DIR, "panel_now.csv")
PANEL_CMD_PATH = os.path.join(DATA_DIR, "pb_cmd.txt")
PANEL_TEXT_PATH = os.path.join(DATA_DIR, "panel_text.csv")
PANEL_NUM_PATH = os.path.join(DATA_DIR, "panel_num.csv")
INTOUCH_TOTALS = os.path.join(DATA_DIR, "intouch_totals.csv")
INTOUCH_CAIRO = os.path.join(DATA_DIR, "intouch_cairo.csv")
PORT = 18080
VALID_SITES = ("HQ", "Box1", "Box2", "Box3", "Box4")
MODES = ("On", "Off", "LoadShedding", "Shutdown")
MODE_SCALE = {"Off": 0.02, "On": 1.00, "LoadShedding": 2.0 / 3.0, "Shutdown": 0.0}
BURN_LIMIT = 600
OVER_LOAD = 1.08
POLES_PER_FEEDER = 10
FEEDERS_PER_BOX = 4
POLES_PER_BOX = POLES_PER_FEEDER * FEEDERS_PER_BOX
POLES_SHED_FEEDER = int(round(POLES_PER_FEEDER * 2.0 / 3.0))
POLES_SHED_BOX = POLES_SHED_FEEDER * FEEDERS_PER_BOX
DAY_HOURS_LIMIT = 10
DAY_HOURS_LOW = 2
DAY_HOURS_CAP = 24
ALARM_DEFS = {
    "powerFailure": ("Power Failure", "Incoming supply lost or voltage low"),
    "meterMissing": ("Meter Missing", "Meter not communicating"),
    "burnTimeExceeded": ("BurnTime Exceeded", "Ran more than 10 hours today"),
    "overConsumption": ("Over Consumption", "Load above rated kW"),
}
DEMO_ALARM_WHEN = {
    ("HQ", "burnTimeExceeded"): ("2026-09-15", "08:12:33"),
    ("Box1", "powerFailure"): ("2026-09-15", "09:04:18"),
    ("Box1", "burnTimeExceeded"): ("2026-09-15", "07:41:02"),
    ("Box2", "burnTimeExceeded"): ("2026-09-15", "10:22:55"),
    ("Box4", "meterMissing"): ("2026-09-14", "22:16:09"),
}
_DBG_LOG = os.path.join(os.path.dirname(ROOT), "debug-d93219.log")
DEMO_DAILY_HOURS = {
    "HQ": 20,
    "Box1": 10,
    "Box2": 20,
    "Box3": 5,
    "Box4": 10,
}

_lock = threading.Lock()
_state = {}
_file_mtime = 0.0


def load_readings() -> dict:
    with open(READINGS_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


CMD_IDLE = "x" + (" " * 24)


def write_text(path: str, text: str) -> bool:
    payload = "" if text is None else str(text)
    folder = os.path.dirname(path)
    if folder:
        os.makedirs(folder, exist_ok=True)
    tmp = path + ".tmp"
    for _attempt in range(12):
        try:
            with open(tmp, "w", encoding="utf-8", newline="") as f:
                f.write(payload)
            try:
                os.replace(tmp, path)
            except OSError:
                with open(path, "w", encoding="utf-8", newline="") as f:
                    f.write(payload)
            return True
        except OSError:
            time.sleep(0.05)
    print("write failed: %s" % path, flush=True)
    return False


def read_text(path: str) -> str:
    if not os.path.exists(path):
        return ""
    for _attempt in range(8):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return f.read()
        except OSError:
            time.sleep(0.03)
    return ""


def parse_cmd_mode(raw: str) -> str:
    compact = "".join((raw or "").replace("\x00", " ").split()).lower()
    if not compact or compact.strip("x") == "":
        return ""
    if compact.startswith("loadshedding") or compact.startswith("loadsheding"):
        return "LoadShedding"
    if compact.startswith("shutdown"):
        return "Shutdown"
    if compact.startswith("off"):
        return "Off"
    if compact.startswith("on"):
        return "On"
    return ""


def save_readings(data: dict) -> None:
    write_text(READINGS_PATH, json.dumps(data, indent=2) + "\n")


def csv_cell(value) -> str:
    text = "" if value is None else str(value)
    return text.replace(",", " ").replace("\n", " ").replace("\r", " ").strip()


def save_panel_now(site: str, state: dict = None) -> None:
    data = state if state is not None else _state
    os.makedirs(DATA_DIR, exist_ok=True)
    site = (site or "").strip()
    if site not in VALID_SITES:
        site = "HQ"
    panel = (data.get("sites") or {}).get(site) or {}
    meter = panel.get("meter") or {}
    incoming = panel.get("incoming") or {}
    files = {
        "pb_site.txt": site,
        "pb_name.txt": panel.get("panelBoxName") or "",
        "pb_id.txt": panel.get("panelBoxId") or "",
        "pb_sn.txt": panel.get("serialNumber") or "",
        "pb_road.txt": panel.get("roadName") or "",
        "pb_group.txt": panel.get("groupName") or "",
        "pb_status.txt": panel.get("status") or "",
        "pb_opstat.txt": panel.get("operationalStatus") or "",
        "pb_ctrl.txt": panel.get("control") or "",
        "pb_mstat.txt": meter.get("meterStatus") or "",
        "pb_msn.txt": meter.get("serialNumber") or "",
        "pb_burn.txt": panel.get("burnTime") or 0,
        "pb_kwh.txt": meter.get("kwh") or 0,
        "pb_vavg.txt": meter.get("avgVoltage") or 0,
        "pb_iavg.txt": meter.get("avgCurrent") or 0,
        "pb_hz.txt": meter.get("frequency") or 0,
        "pb_v1.txt": meter.get("ph1Voltage") or 0,
        "pb_v2.txt": meter.get("ph2Voltage") or 0,
        "pb_v3.txt": meter.get("ph3Voltage") or 0,
        "pb_i1.txt": meter.get("ph1Current") or 0,
        "pb_i2.txt": meter.get("ph2Current") or 0,
        "pb_i3.txt": meter.get("ph3Current") or 0,
        "pb_p1.txt": meter.get("ph1Power") or 0,
        "pb_p2.txt": meter.get("ph2Power") or 0,
        "pb_p3.txt": meter.get("ph3Power") or 0,
        "pb_inca.txt": incoming.get("current") or 0,
        "pb_inckw.txt": incoming.get("power") or 0,
        "pb_incv.txt": meter.get("avgVoltage") or 0,
        "pb_almpf.txt": 1 if (panel.get("alarmFlags") or {}).get("powerFailure") else 0,
        "pb_almmm.txt": 1 if (panel.get("alarmFlags") or {}).get("meterMissing") else 0,
        "pb_almbt.txt": 1 if (panel.get("alarmFlags") or {}).get("burnTimeExceeded") else 0,
    }
    outs = list(panel.get("outgoing") or [])
    vavg = float(meter.get("avgVoltage") or 0)
    for i in range(4):
        feeder = outs[i] if i < len(outs) else {}
        amps = float(feeder.get("current") or 0)
        watts = float(feeder.get("power") or 0)
        volts = 0 if amps < 0.05 else round(vavg - i * 1.2, 1)
        n = str(i + 1)
        files["pb_out%sa.txt" % n] = amps
        files["pb_out%sv.txt" % n] = volts
        files["pb_out%sp.txt" % n] = watts
    for name, value in files.items():
        write_text(os.path.join(DATA_DIR, name), csv_cell(value))
    write_text(PANEL_NOW_PATH, ",".join(csv_cell(files[key]) for key in files) + "\n")


def save_selected(site: str, state: dict = None) -> None:
    site = (site or "").strip()
    write_text(SELECTED_PATH, site)
    save_panel_now(site, state)


def save_open_panel(window_name: str, state: dict = None) -> None:
    data = state if state is not None else _state
    write_text(OPEN_PANEL_PATH, (window_name or "").strip())
    save_panel_now(data.get("selectedSite") or "HQ", data)


def apply_intouch_mode(mode: str) -> str:
    site = (_state.get("selectedSite") or "").strip()
    if site not in VALID_SITES:
        site = "HQ"
    target = _state.setdefault("sites", {}).setdefault(site, {})
    apply_mode_to_site(target, mode, live=True)
    recount_totals(_state)
    _state["selectedSite"] = site
    _state["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
    print("InTouch command %s -> %s" % (mode, site), flush=True)
    return site


def jitter(value, amount, minimum=0):
    n = float(value) + random.uniform(-amount, amount)
    n = max(minimum, n)
    if isinstance(value, int):
        return int(round(n))
    return round(n, 2)


def amp(value) -> int:
    return int(max(0, round(float(value))))


def scale_for(mode: str) -> float:
    return MODE_SCALE.get(mode, 1.0)


def poles_for(mode: str, shutdown: bool = False) -> dict:
    if shutdown or mode == "Off":
        working = 0
        per_feeder = 0
    elif mode == "LoadShedding":
        working = POLES_SHED_BOX
        per_feeder = POLES_SHED_FEEDER
    else:
        working = POLES_PER_BOX
        per_feeder = POLES_PER_FEEDER
    return {
        "installed": POLES_PER_BOX,
        "working": working,
        "perFeeder": per_feeder,
        "feeders": FEEDERS_PER_BOX,
    }


def apply_mode_to_site(site: dict, mode: str, live: bool = True) -> None:
    if mode == "Shutdown":
        site["shutdown"] = True
        site["loadShedding"] = False
        mode = "Off"
    elif mode == "LoadShedding":
        site["shutdown"] = False
        site["loadShedding"] = True
    else:
        site["shutdown"] = False
        site["loadShedding"] = False
    site["control"] = mode
    site["status"] = "Shutdown" if site.get("shutdown") else ("Load Shedding" if mode == "LoadShedding" else mode)
    site["poles"] = poles_for(mode, bool(site.get("shutdown")))
    rated = site.setdefault("rated", {})
    sc = 0.0 if site.get("shutdown") else scale_for(mode)
    j = 0.04 if live and sc > 0.05 else 0.0
    inc_a = float(rated.get("incomingA", 60)) * sc
    inc_p = float(rated.get("incomingKw", 12)) * sc
    if live:
        inc_a = jitter(inc_a, inc_a * j if inc_a else 0.05)
        inc_p = jitter(inc_p, inc_p * j if inc_p else 0.02)
    site["incoming"] = {"current": amp(inc_a), "power": round(inc_p, 2)}
    out_a = list(rated.get("outA") or [15, 14, 13, 14])
    out_p = list(rated.get("outKw") or [3.4, 3.2, 3.0, 3.2])
    outgoing = site.setdefault("outgoing", [])
    while len(outgoing) < FEEDERS_PER_BOX:
        outgoing.append({"id": "out%s" % (len(outgoing) + 1), "name": "Feeder %s" % (len(outgoing) + 1)})
    per_feeder = site["poles"]["perFeeder"]
    for i in range(FEEDERS_PER_BOX):
        a = float(out_a[i] if i < len(out_a) else 14) * sc
        p = float(out_p[i] if i < len(out_p) else 3) * sc
        if live:
            a = jitter(a, a * j if a else 0.04)
            p = jitter(p, p * j if p else 0.02)
        outgoing[i]["current"] = amp(a)
        outgoing[i]["power"] = round(p, 2)
        outgoing[i]["poles"] = per_feeder
        outgoing[i]["name"] = outgoing[i].get("name") or ("Feeder %s" % (i + 1))
    meter = site.setdefault("meter", {})
    v1 = float(rated.get("v1", 240))
    v2 = float(rated.get("v2", 236))
    v3 = float(rated.get("v3", 245))
    if sc < 0.05:
        v1, v2, v3 = jitter(6, 3, 0), jitter(5, 3, 0), jitter(7, 3, 0)
    elif live:
        v1, v2, v3 = jitter(v1, 1.2, 180), jitter(v2, 1.2, 180), jitter(v3, 1.2, 180)
    meter["ph1Voltage"] = round(v1, 1)
    meter["ph2Voltage"] = round(v2, 1)
    meter["ph3Voltage"] = round(v3, 1)
    meter["avgVoltage"] = round((v1 + v2 + v3) / 3.0, 1)
    meter["frequency"] = jitter(50, 0.08, 49) if live and sc > 0.05 else jitter(0.2, 0.1, 0)
    meter["ph1Current"] = amp(float(rated.get("i1", 20)) * sc + (jitter(0, 0.4) if live else 0))
    meter["ph2Current"] = amp(float(rated.get("i2", 18)) * sc + (jitter(0, 0.4) if live else 0))
    meter["ph3Current"] = amp(float(rated.get("i3", 19)) * sc + (jitter(0, 0.4) if live else 0))
    meter["avgCurrent"] = amp(inc_a)
    meter["ph1Power"] = round(float(rated.get("p1", 4.8)) * sc + (jitter(0, 0.08) if live else 0), 2)
    meter["ph2Power"] = round(float(rated.get("p2", 4.2)) * sc + (jitter(0, 0.08) if live else 0), 2)
    meter["ph3Power"] = round(float(rated.get("p3", 4.6)) * sc + (jitter(0, 0.08) if live else 0), 2)
    if sc > 0.05 and live:
        meter["kwh"] = round(float(meter.get("kwh", 1000)) + random.uniform(0.02, 0.12), 2)
    update_alarms(site)


def update_alarms(site: dict) -> None:
    meter = site.setdefault("meter", {})
    incoming_a = float((site.get("incoming") or {}).get("current") or 0)
    avg_v = float(meter.get("avgVoltage") or 0)
    burn = int(site.get("burnTime") or 0)
    incoming_p = float((site.get("incoming") or {}).get("power") or 0)
    rated_p = float((site.get("rated") or {}).get("incomingKw") or 12)
    rated_a = float((site.get("rated") or {}).get("incomingA") or 60)
    flags = {
        "powerFailure": bool(site.get("shutdown")) or avg_v < 180 or incoming_a < 1.0,
        "meterMissing": str(meter.get("meterStatus") or "OK").upper() not in ("OK",),
        "burnTimeExceeded": burn >= BURN_LIMIT,
        "overConsumption": incoming_p > rated_p * OVER_LOAD or incoming_a > rated_a * OVER_LOAD,
    }
    labels = []
    if flags["powerFailure"]:
        labels.append("Power Failure")
    if flags["meterMissing"]:
        labels.append("Meter Missing")
    if flags["burnTimeExceeded"]:
        labels.append("BurnTime Exceeded")
    if flags["overConsumption"]:
        labels.append("Over Consumption")
    site["alarmFlags"] = flags
    site["alarms"] = labels
    if flags["powerFailure"] and (site.get("shutdown") or site.get("control") == "Off"):
        site["operationalStatus"] = "Power Failure"
    elif flags["meterMissing"]:
        site["operationalStatus"] = "Meter Missing"
    elif flags["overConsumption"]:
        site["operationalStatus"] = "Over Consumption"
    elif flags["burnTimeExceeded"]:
        site["operationalStatus"] = "BurnTime Exceeded"
    else:
        site["operationalStatus"] = "Operational"
    stamp_alarm_events(site)


def _dbg(hypothesis_id: str, location: str, message: str, data: dict) -> None:
    # #region agent log
    try:
        line = json.dumps({
            "sessionId": "d93219",
            "hypothesisId": hypothesis_id,
            "location": location,
            "message": message,
            "data": data,
            "timestamp": int(time.time() * 1000),
        })
        with open(_DBG_LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except OSError:
        pass
    # #endregion


def stamp_alarm_events(site: dict) -> None:
    flags = site.get("alarmFlags") or {}
    events = site.setdefault("alarmEvents", {})
    for key, (name, desc) in ALARM_DEFS.items():
        if flags.get(key):
            existing = events.get(key) or {}
            when = DEMO_ALARM_WHEN.get((site.get("_sid") or "", key))
            events[key] = {
                "name": name,
                "description": desc,
                "date": existing.get("date") or (when[0] if when else time.strftime("%Y-%m-%d")),
                "time": existing.get("time") or (when[1] if when else time.strftime("%H:%M:%S")),
                "status": "Active",
            }
        elif key in events:
            events[key]["status"] = "Cleared"


def build_alarm_rows(data: dict) -> list:
    rows = []
    for sid, site in (data.get("sites") or {}).items():
        site["_sid"] = sid
        flags = site.get("alarmFlags") or {}
        meter = site.get("meter") or {}
        events = site.get("alarmEvents") or {}
        energy_w = int(round(float((site.get("incoming") or {}).get("power") or 0) * 1000))
        for key, (name, desc) in ALARM_DEFS.items():
            if not flags.get(key) and not events.get(key):
                continue
            ev = events.get(key) or {}
            when = DEMO_ALARM_WHEN.get((sid, key))
            status = "Active" if flags.get(key) else "Cleared"
            if status == "Cleared":
                continue
            rows.append({
                "siteId": sid,
                "alarmName": ev.get("name") or name,
                "description": ev.get("description") or desc,
                "date": ev.get("date") or (when[0] if when else time.strftime("%Y-%m-%d")),
                "time": ev.get("time") or (when[1] if when else time.strftime("%H:%M:%S")),
                "alarmStatus": status,
                "panelBoxName": site.get("panelBoxName") or sid,
                "panelBoxId": site.get("panelBoxId") or "",
                "serialNumber": site.get("serialNumber") or "",
                "status": site.get("status") or "",
                "groupName": site.get("groupName") or "",
                "roadName": site.get("roadName") or "",
                "meterSerial": meter.get("serialNumber") or "",
                "meterStatus": meter.get("meterStatus") or "",
                "energyW": energy_w,
                "burnTime": int(site.get("burnTime") or 0),
                "lightFailure": bool(flags.get("powerFailure")),
                "meterMissing": bool(flags.get("meterMissing")),
                "burnTimeExceeded": bool(flags.get("burnTimeExceeded")),
            })
    # #region agent log
    _dbg("C", "server.py:build_alarm_rows", "alarm rows built", {
        "count": len(rows),
        "names": [r.get("alarmName") for r in rows],
        "hasDate": all(bool(r.get("date") and r.get("time")) for r in rows) if rows else False,
        "sampleKeys": list(rows[0].keys()) if rows else [],
    })
    # #endregion
    return rows


def recount_totals(data: dict) -> None:
    sites = data.get("sites") or {}
    poles_on = 0
    poles_off = 0
    poles_shed = 0
    poles_working = 0
    poles_installed = 0
    op = {"operational": 0, "installation": 0, "maintAlarm": 0, "maintNoAlarm": 0}
    pf = 0
    jump = {}
    top_e = ("", "", -1.0)
    top_b = ("", "", -1)
    kwh_sum = 0.0
    burn_sum = 0
    for sid, site in sites.items():
        ctrl = site.get("control") or "On"
        if site.get("shutdown"):
            ctrl = "Off"
        poles = poles_for(ctrl, bool(site.get("shutdown")))
        site["poles"] = poles
        poles_installed += poles["installed"]
        poles_working += poles["working"]
        if ctrl == "Off":
            poles_off += poles["installed"]
        elif ctrl == "LoadShedding":
            poles_shed += poles["working"]
        else:
            poles_on += poles["working"]
        if ctrl not in jump:
            jump[ctrl] = sid
        flags = site.get("alarmFlags") or {}
        if flags.get("powerFailure"):
            pf += 1
            jump.setdefault("powerFailure", sid)
        if flags.get("meterMissing"):
            jump.setdefault("meterMissing", sid)
        if flags.get("overConsumption"):
            jump.setdefault("overConsumption", sid)
        if flags.get("burnTimeExceeded"):
            jump.setdefault("burnTimeExceeded", sid)
        status = site.get("operationalStatus") or "Operational"
        if status in ("Power Failure", "Meter Missing", "Over Consumption"):
            op["maintAlarm"] += 1
            jump.setdefault("maintAlarm", sid)
        elif status == "BurnTime Exceeded":
            op["maintNoAlarm"] += 1
            jump.setdefault("maintNoAlarm", sid)
        else:
            op["operational"] += 1
            jump.setdefault("operational", sid)
        kwh = float((site.get("meter") or {}).get("kwh") or 0)
        kwh_sum += kwh
        if kwh > top_e[2]:
            top_e = (sid, site.get("panelBoxName") or sid, kwh)
        bt = int(site.get("burnTime") or 0)
        burn_sum += bt
        if bt > top_b[2]:
            top_b = (sid, site.get("panelBoxName") or sid, bt)
    box_count = len(sites)
    st = data.setdefault("totals", {}).setdefault("status", {})
    st["installed"] = poles_installed
    st["total"] = poles_working
    st["on"] = poles_on
    st["off"] = poles_off
    st["loadShedding"] = poles_shed
    opr = data.setdefault("totals", {}).setdefault("operation", {})
    opr["total"] = box_count
    opr["operational"] = op["operational"]
    opr["installation"] = op["installation"]
    opr["maintAlarm"] = op["maintAlarm"]
    opr["maintNoAlarm"] = op["maintNoAlarm"]
    energy = data.setdefault("totals", {}).setdefault("energy", {})
    energy["current"] = int(round(kwh_sum))
    energy["topMeter"] = top_e[1]
    energy["topValue"] = int(round(top_e[2])) if top_e[2] >= 0 else 0
    burn = data.setdefault("totals", {}).setdefault("burn", {})
    burn["current"] = int(round(burn_sum / 60.0))
    burn["topMeter"] = top_b[1]
    burn["topValue"] = top_b[2]
    sop = data.setdefault("totals", {}).setdefault("sop", {})
    sop["name"] = "Power Failure"
    sop["active"] = pf
    sop["escalation"] = pf
    sop["ytd"] = max(int(sop.get("ytd") or 0), pf)
    if top_e[0]:
        jump["energy"] = top_e[0]
    if top_b[0]:
        jump["burn"] = top_b[0]
    data["totals"]["jump"] = jump
    data["alarms"] = build_alarm_rows(data)


def normalize_sites(data: dict) -> None:
    for sid, site in data.get("sites", {}).items():
        site["_sid"] = sid
        ctrl = site.get("control") or "On"
        if ctrl in ("Dim1", "Dim2", "Scenario1"):
            ctrl = "On"
            site["control"] = "On"
            if not site.get("shutdown"):
                site["status"] = "On"
        site["loadShedding"] = ctrl == "LoadShedding"
        site["poles"] = poles_for(ctrl, bool(site.get("shutdown")))
    apply_daily_hours(data)


def clamp_daily_hours(value) -> int:
    return max(0, min(DAY_HOURS_CAP, int(round(float(value or 0)))))


def apply_daily_hours(data: dict) -> None:
    for sid, site in (data.get("sites") or {}).items():
        hours = clamp_daily_hours(DEMO_DAILY_HOURS.get(sid, DAY_HOURS_LIMIT))
        site["dailyHours"] = hours
        site["dailyHoursLimit"] = DAY_HOURS_LIMIT
        if hours > DAY_HOURS_LIMIT:
            site["dailyHoursState"] = "Over"
        elif hours < DAY_HOURS_LOW:
            site["dailyHoursState"] = "Low"
        else:
            site["dailyHoursState"] = "OK"


def apply_live_demo(data: dict) -> None:
    if data.get("source") == "intouch" or intouch_csv_present():
        return
    normalize_sites(data)
    for sid, site in data.get("sites", {}).items():
        site["_sid"] = sid
        mode = site.get("control") or "On"
        live = mode in ("On", "LoadShedding") and not site.get("shutdown")
        if live and random.random() < 0.2:
            site["burnTime"] = int(site.get("burnTime") or 400) + 1
        apply_mode_to_site(site, "Shutdown" if site.get("shutdown") else mode, live=True)
    apply_daily_hours(data)
    recount_totals(data)
    data["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")


def refresh_from_disk_if_newer() -> None:
    global _file_mtime, _state
    try:
        mtime = os.path.getmtime(READINGS_PATH)
    except OSError:
        return
    if mtime > _file_mtime + 0.05:
        _state = load_readings()
        _file_mtime = mtime


def intouch_csv_present() -> bool:
    return any(os.path.exists(p) for p in (INTOUCH_TOTALS, INTOUCH_CAIRO))


def merge_intouch(data: dict) -> bool:
    used = False
    if os.path.exists(SELECTED_PATH):
        with open(SELECTED_PATH, "r", encoding="utf-8") as f:
            selected = f.read().strip()
        if selected:
            data["selectedSite"] = selected
            used = True
    return used


def public_readings() -> dict:
    refresh_from_disk_if_newer()
    data = copy.deepcopy(_state)
    merge_intouch(data)
    return data


def demo_loop() -> None:
    global _file_mtime
    last_panel = 0.0
    last_live = 0.0
    while True:
        time.sleep(0.2)
        try:
            mode = parse_cmd_mode(read_text(PANEL_CMD_PATH))
            snapshot = None
            selected = "HQ"
            persist_readings = False
            persist_panel = False
            clear_cmd = False
            now = time.time()
            with _lock:
                refresh_from_disk_if_newer()
                selected = _state.get("selectedSite") or "HQ"
                if mode:
                    selected = apply_intouch_mode(mode)
                    persist_readings = True
                    persist_panel = True
                    clear_cmd = True
                if now - last_live >= 1.0 and not intouch_csv_present():
                    apply_live_demo(_state)
                    persist_readings = True
                    persist_panel = True
                    last_live = now
                if persist_panel or now - last_panel >= 1.0:
                    persist_panel = True
                    last_panel = now
                if persist_readings or persist_panel:
                    snapshot = copy.deepcopy(_state)
            if clear_cmd:
                write_text(PANEL_CMD_PATH, CMD_IDLE)
            if persist_readings and snapshot is not None:
                save_readings(snapshot)
                try:
                    _file_mtime = os.path.getmtime(READINGS_PATH)
                except OSError:
                    pass
            if persist_panel and snapshot is not None:
                save_panel_now(selected, snapshot)
        except Exception as exc:
            print("demo_loop error: %s" % exc, flush=True)
            time.sleep(0.5)


def parse_body_or_query(handler, parsed, key: str) -> str:
    qs = parse_qs(parsed.query)
    value = (qs.get(key) or [""])[0].strip()
    if value:
        return value
    length = int(handler.headers.get("Content-Length") or 0)
    raw = handler.rfile.read(length).decode("utf-8") if length else ""
    if not raw:
        return ""
    try:
        return str(json.loads(raw).get(key) or "").strip()
    except json.JSONDecodeError:
        return raw.strip()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):
        print("[%s] %s" % (self.log_date_time_string(), fmt % args))

    def _json(self, payload, code=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/readings":
            with _lock:
                payload = public_readings()
            self._json(payload)
            return
        if parsed.path == "/api/selected":
            site = read_text(SELECTED_PATH).strip()
            self._json({"selectedSite": site})
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/select":
            site = parse_body_or_query(self, parsed, "site")
            if site not in VALID_SITES and site != "":
                self._json({"ok": False, "error": "site must be HQ or Box1-Box4"}, 400)
                return
            with _lock:
                refresh_from_disk_if_newer()
                _state["selectedSite"] = site
                snapshot = copy.deepcopy(_state)
            save_readings(snapshot)
            save_selected(site, snapshot)
            self._json({"ok": True, "selectedSite": site})
            return
        if parsed.path == "/api/open-panel":
            with _lock:
                snapshot = copy.deepcopy(_state)
            save_open_panel("finalmapwindow", snapshot)
            self._json({"ok": True, "window": "finalmapwindow"})
            return
        if parsed.path == "/api/control":
            qs = parse_qs(parsed.query)
            site = (qs.get("site") or [""])[0].strip()
            mode = (qs.get("mode") or [""])[0].strip()
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length).decode("utf-8") if length else ""
            if raw:
                try:
                    body = json.loads(raw)
                    site = site or str(body.get("site") or "").strip()
                    mode = mode or str(body.get("mode") or "").strip()
                except json.JSONDecodeError:
                    pass
            if site not in VALID_SITES or mode not in MODES:
                self._json({"ok": False, "error": "site HQ/Box1-4 and mode On/Off/LoadShedding/Shutdown"}, 400)
                return
            with _lock:
                refresh_from_disk_if_newer()
                target = _state.setdefault("sites", {}).setdefault(site, {})
                apply_mode_to_site(target, mode, live=True)
                recount_totals(_state)
                _state["selectedSite"] = site
                _state["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
                snapshot = copy.deepcopy(_state)
            save_readings(snapshot)
            save_selected(site, snapshot)
            self._json({"ok": True, "site": site, "mode": mode, "readings": snapshot.get("sites", {}).get(site)})
            return
        self.send_error(404)


class ReuseHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


def main() -> None:
    os.chdir(ROOT)
    os.makedirs(DATA_DIR, exist_ok=True)
    global _state, _file_mtime
    _state = load_readings()
    normalize_sites(_state)
    recount_totals(_state)
    _file_mtime = os.path.getmtime(READINGS_PATH)
    if not os.path.exists(SELECTED_PATH):
        save_selected(_state.get("selectedSite") or "HQ", _state)
    else:
        save_panel_now(_state.get("selectedSite") or "HQ", _state)
    write_text(PANEL_CMD_PATH, CMD_IDLE)
    threading.Thread(target=demo_loop, daemon=True).start()
    try:
        httpd = ReuseHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        print("Port %s is already in use. The map is already running." % PORT, flush=True)
        print("Open http://127.0.0.1:%s/map.html" % PORT, flush=True)
        print("Or close the other CMD window, then run: python -u server.py", flush=True)
        raise SystemExit(0)
    print("Map server http://127.0.0.1:%s/map.html" % PORT, flush=True)
    print("Map only  http://127.0.0.1:%s/map-only.html" % PORT, flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()
