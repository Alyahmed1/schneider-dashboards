import { useEffect, useState } from "react";

export type Cam = { id: string; name: string; where: string; src: string; fit?: string };

/** Building cameras. Drop a clip with the file name below into public/cctv/ and it appears automatically. */
const BUILDING: Cam[] = [
  { id: "CAM-001", name: "Main entrance", where: "Ground floor", src: "/cctv/entrance.mp4" },
  { id: "CAM-004", name: "Lobby", where: "Ground floor", src: "/cctv/lobby.mp4" },
  { id: "CAM-012", name: "Corridor · Level 2", where: "Level 2", src: "/cctv/corridor.mp4" },
  { id: "CAM-015", name: "Server room", where: "Level 1", src: "/cctv/serverroom.mp4" },
  { id: "CAM-018", name: "Elevator lobby", where: "Level 3", src: "/cctv/elevator.mp4" },
  { id: "CAM-020", name: "Roof access", where: "Roof", src: "/cctv/roof.mp4" },
];

/** Six different monitoring views (stock footage, one clip per camera, no repeats). */
const CITY: Cam[] = [
  { id: "CAM-S01", name: "Main entrance", where: "Entrance", src: "/cctv/site-entrance.mp4" },
  { id: "CAM-S03", name: "Plaza · north wing", where: "Plaza", src: "/cctv/site-plaza.mp4" },
  { id: "CAM-Z01", name: "Service hall", where: "Ground floor", src: "/cctv/site-hall.mp4" },
  { id: "CAM-S02", name: "Avenue intersection", where: "Street", src: "/cctv/cc2.mp4" },
  { id: "CAM-S04", name: "Roundabout", where: "Street", src: "/cctv/cc4.mp4" },
  { id: "CAM-P01", name: "Visitor parking", where: "Parking", src: "/cctv/cc5.mp4" },
];

async function exists(src: string): Promise<boolean> {
  try {
    const r = await fetch(src, { method: "HEAD", cache: "no-store" });
    return r.ok && (r.headers.get("content-type") || "").startsWith("video");
  } catch {
    return false;
  }
}

/** Up to 6 cameras: building clips first (if you added them), street, parking and zone footage fills the rest. */
export function useCams(): Cam[] {
  const [cams, setCams] = useState<Cam[]>(CITY);
  useEffect(() => {
    let live = true;
    Promise.all(BUILDING.map((c) => exists(c.src))).then((ok) => {
      if (!live) return;
      const have = BUILDING.filter((_, i) => ok[i]);
      if (have.length) setCams([...have, ...CITY].slice(0, 6));
    });
    return () => { live = false; };
  }, []);
  return cams;
}
