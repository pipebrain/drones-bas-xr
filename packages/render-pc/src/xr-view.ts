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
