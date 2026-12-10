import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, LayoutPanelTop, RotateCw, Smartphone, X } from "lucide-react";

/** The five panel boxes, exactly as named in the street-lighting data. */
const PANELS = [
  { id: "HQ", name: "Schneider Electric HQ", code: "SE-HQ-0001", road: "90th Street" },
  { id: "Box1", name: "Electricity Box 1", code: "SE-BOX-01", road: "90th Street North" },
  { id: "Box2", name: "Electricity Box 2", code: "SE-BOX-02", road: "90th Street East" },
  { id: "Box3", name: "Electricity Box 3", code: "SE-BOX-03", road: "South Service Lane" },
  { id: "Box4", name: "Electricity Box 4", code: "SE-BOX-04", road: "West Access Road" },
];

type SLWindow = Window & { openSite?: (id: string, tab?: string) => void; latest?: { sites?: Record<string, unknown> } | null };

const DESIGN_W = 1280; // the street-lighting screen is laid out for desktop
const DESIGN_H = 720;

export default function StreetLighting({ active }: { active: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState({ w: 1280, h: 720 });
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState("");
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 1, h: el.clientHeight || 1 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // scale uniformly so the screen logical size is never below 1280x720: nothing is cropped
  const scale = Math.min(1, size.w / DESIGN_W, size.h / DESIGN_H);
  const vw = size.w / scale;
  const vh = size.h / scale;
  const portraitPhone = size.w < 640 && size.h > size.w;

  const openPanel = useCallback((id: string) => {
    setMenu(false);
    setBusy(id);
    let tries = 0;
    const go = () => {
      const w = frame.current?.contentWindow as SLWindow | null | undefined;
      if (w && typeof w.openSite === "function" && w.latest && w.latest.sites) {
        w.openSite(id);
        setBusy("");
      } else if (tries++ < 30) {
        setTimeout(go, 300);
      } else {
        setBusy("");
      }
    };
    go();
  }, []);

  // clears the per-visitor demo state (cookie) and reloads the screen
  const reload = () => {
    document.cookie = "sl_demo=; Max-Age=0; Path=/";
    frame.current?.contentWindow?.location.reload();
  };

  return (
    <div className="street">
      <div className="street-bar">
        <div className="street-info">
          <b>Street Lighting Management</b>
          <span>New Cairo · 5 panel boxes · 200 poles</span>
        </div>
        <div className="street-actions">
          <div className="menu-wrap">
            <button className="btn primary" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
              <LayoutPanelTop size={16} /> Open Panel <ChevronDown size={15} />
            </button>
            {menu && (
              <>
                <div className="menu-back" onClick={() => setMenu(false)} />
                <ul className="menu" role="menu">
                  {PANELS.map((p) => (
                    <li key={p.id}>
                      <button role="menuitem" onClick={() => openPanel(p.id)}>
                        <b>{p.name}</b>
                        <span>
                          {p.code} · {p.road}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <button className="btn" onClick={reload} aria-label="Reset street lighting demo" title="Reset demo to its starting state">
            <RotateCw size={15} /> Reset demo
          </button>
        </div>
      </div>

      <div className="street-stage" ref={box}>
        {portraitPhone && hint && (
          <div className="rotate-hint">
            <Smartphone size={16} /> Rotate your phone sideways for the best view
            <button onClick={() => setHint(false)} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        )}
        {busy && <div className="street-busy">Opening panel…</div>}
        <iframe
          ref={frame}
          title="Street Lighting Management"
          src="/streetlighting/map.html"
          style={{ width: vw, height: vh, transform: `scale(${scale})`, visibility: active ? "visible" : "hidden" }}
        />
      </div>
    </div>
  );
}
