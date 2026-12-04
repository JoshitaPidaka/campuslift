/**
 * Generated media supplied by the team. Clips are cut into WebP frame sequences
 * (scripts/make-frames.sh) and scrubbed by scroll on a canvas, which is smoother
 * than seeking a <video>.
 */
export type FrameSequence = {
  /** Folder under /public/media, holding 0001.webp ... */
  name: string;
  frames: number;
  /** Horizontal focal point, 0 to 1, kept in view when a narrow screen crops the frame. */
  focusX: number;
};

/** The opening film: shot 1, a student waits with his helmet; shot 2, a ride pulls away with him on the pillion. */
export const rideShots: FrameSequence[] = [
  { name: "ride-a", frames: 94, focusX: 0.33 },
  { name: "ride-b", frames: 66, focusX: 0.42 },
];

/**
 * Photo-real stills supplied by the team (generated, fictional people and places).
 * The page moves a camera over them with scroll: a dolly on the gate, a wipe between roads.
 */
export const stills = {
  gate: { src: "/media/stills/gate.webp", width: 1672, height: 941 },
  phone: { src: "/media/stills/phone-routes.webp", width: 1671, height: 941 },
  bike: { src: "/media/stills/bike.webp", width: 1536, height: 1024 },
  roads: {
    undavalli: { src: "/media/stills/road-undavalli.webp", width: 1672, height: 941 },
    seed: { src: "/media/stills/road-seed.webp", width: 1672, height: 941 },
    velagapudi: { src: "/media/stills/road-velagapudi.webp", width: 1672, height: 941 },
  },
} as const;
