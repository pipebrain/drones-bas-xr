// The headset's view (WebXR). Pure: the rule for where the headset's room stands in the scene; the session itself is in
// renderer.ts (enterXr). In a session the engine writes the headset's pose into the camera's LOCAL transform every frame,
// so the drone moves the camera's parent (the mount) and the picture is mount x headset.

/** The angle a - b into -pi..pi. */
function turn(a: number, b: number): number {
    return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/**
 * The heading of a view, radians about +y (0 looks along -z), from its forward axis f and right axis r: the mount keeps the
 * drone's place and heading and stays level, so the horizon never tilts under the pilot's feet. A flip turns the forward
 * axis over and a roll turns the right axis over, so each alone would spin the pilot half a turn in the middle of one of
 * them: of the two headings that can be read (the axis is not near vertical) the one nearer the last is taken. Upright,
 * or with no last heading, the forward axis decides.
 */
export function levelHeading(f: { x: number; z: number }, r: { x: number; z: number }, upY: number, last: number | null): number {
    const byF = Math.atan2(-f.x, -f.z);
    const byR = Math.atan2(-r.z, r.x);
    const fOk = f.x * f.x + f.z * f.z > 0.1, rOk = r.x * r.x + r.z * r.z > 0.1;
    if (!rOk) return byF;
    if (!fOk) return byR;
    if (last === null || upY > 0) return byF;
    return Math.abs(turn(byF, last)) <= Math.abs(turn(byR, last)) ? byF : byR;
}

/**
 * What framebufferScaleFactor the engine needs for `scale` times the headset's recommended size: it multiplies the factor by
 * maxPixelRatio / devicePixelRatio, and this renderer holds maxPixelRatio at 1.
 */
export function xrFramebufferScale(scale: number, maxPixelRatio: number, devicePixelRatio: number): number {
    return scale * devicePixelRatio / maxPixelRatio;
}

/**
 * What a VR session draws with, over the flight's own drawing (the splat budget is the page's, apps/fly drawing.ts). First
 * guesses: chosen after the first try on a Quest 3 stuttered, to be moved by what XrReport says there.
 *  - scale: of the headset's recommended size, each way (0.7: half the pixels; splats cost by the pixel);
 *  - foveation: 0..1, fewer pixels towards the edge of the lenses;
 *  - colorAngle: a head is never still. At the flight's 0.2 degrees the colours of the near splats were worked out again
 *    after 3.5 mm at 1 m, in 414 of 479 frames of a swaying head; at the engine's own 10 after 18 cm;
 *  - frameRate: asked for when the headset offers it, the lowest a Quest shows VR at.
 */
export const XR_DRAWING = { scale: 0.7, foveation: 1, colorAngle: 10, frameRate: 72 } as const;

/** How a VR session ran, for the line shown after it. */
export interface XrReport {
    seconds: number;
    /** frames a second drawn, and what the headset shows (0: it does not say) */
    fps: number;
    targetFps: number;
    /** 95 of 100 frames came within this, ms */
    p95Ms: number;
    /** the page's own work in a frame, median, ms: far under the frame's time, the graphics chip is what is slow */
    workMs: number;
    splatsM: number;
    /** one eye's picture, pixels */
    eye: [number, number];
}

const at = (sorted: number[], k: number): number => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))] : 0;

/** The report's numbers from the frame intervals and the page's work in each frame (both ms). */
export function frameSummary(gaps: readonly number[], work: readonly number[]): Pick<XrReport, 'seconds' | 'fps' | 'p95Ms' | 'workMs'> {
    const total = gaps.reduce((a, b) => a + b, 0);
    const up = (v: readonly number[]): number[] => [...v].sort((a, b) => a - b);
    return { seconds: total / 1000, fps: total > 0 ? gaps.length * 1000 / total : 0, p95Ms: at(up(gaps), 0.95), workMs: at(up(work), 0.5) };
}
