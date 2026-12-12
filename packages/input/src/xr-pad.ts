// A VR headset's two hand controllers as one more pair of sticks (the WebXR Gamepads Module's 'xr-standard' layout: axes
// 2 and 3 are the thumbstick, right and DOWN positive; button 4 is A or X, 5 is B or Y). Which stick carries what is the
// pilot's stick mode, as for every other pair of sticks. Both sticks spring to the centre, so the throttle here is an
// up/down wish around 0, not a power. Pure: no DOM, no clock.
import { fnsFromSticks } from './stick-mode';
import type { StickMode } from './stick-mode';
import { applyDeadband } from './calib';

/** One hand's controller as the browser gives it. */
export interface XrPad { axes: ArrayLike<number>; buttons: ArrayLike<{ pressed: boolean }> }

/** A thumbstick this near its centre is let go: worn ones rest off it, and any stick that is out starts the motors. */
export const XR_STICK_DEADBAND = 0.12;
/** The lower face button (A, X) and the upper one (B, Y). */
export const XR_BUTTON_LOW = 4;
export const XR_BUTTON_HIGH = 5;

function stickOf(p: XrPad | null): [number, number] {
    const at = (i: number): number => {
        const v = p?.axes[i];
        return typeof v === 'number' && Number.isFinite(v) ? applyDeadband(Math.max(-1, Math.min(1, v)), XR_STICK_DEADBAND) : 0;
    };
    // "0 -" so that a centred stick is 0, never -0
    return [at(2), 0 - at(3)];
}

/** Both controllers as channels (roll, pitch, up/down, yaw; -1..1, centre 0) into `out`; a controller that is away (null: asleep, hands instead) is let go. */
export function xrSticks(left: XrPad | null, right: XrPad | null, mode: StickMode, out: Float32Array): void {
    const f = fnsFromSticks(stickOf(left), stickOf(right), mode);
    out[0] = f.roll;
    out[1] = f.pitch;
    out[2] = f.throttle;
    out[3] = f.yaw;
}

export function xrPressed(p: XrPad | null, button: number): boolean {
    return p?.buttons[button]?.pressed === true;
}
