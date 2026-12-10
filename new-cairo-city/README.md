# New Cairo City — Smart City Operations dashboard

One site, three tabs, intro video first, logo top-left on every screen except the video.

| Tab | What it is |
|---|---|
| Smart City Buildings | Gehaz HQ: data center, BMS, CCTV, access control, parking, utilities (energy / water / gas) |
| Street Lighting | Unchanged copy of `../streetlighting` (`public/streetlighting/`), plus an Open Panel menu in the top bar |
| Water Management | 8 lifting / pumping stations on the district map, live wet wells and pumps |

All data is simulated.

## Run locally
Double-click `start-local.bat` (or: `npm run api` in one terminal, `npm run dev` in another), then open http://localhost:5180/

## Street lighting online
`api/` re-uses the real `server.py` logic (`api/_server.py`, byte-for-byte copy). Each visitor's On / Off / Load Shedding / Shutdown presses live in a cookie, so no server or database is needed. The AVEVA version in `../streetlighting` is not touched.

## Deploy (not done yet)
Vercel: `vercel` from this folder. The `api/*.py` files become Python functions.
