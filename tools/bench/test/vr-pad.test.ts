// The headset's hand controllers: which way each stick goes, the stick modes, and a controller that is away (apps/fly/src/vr/xr-pad.ts).
import { describe, expect, it } from 'vitest';
import { XR_BUTTON_HIGH, XR_BUTTON_LOW, xrPressed, xrSticks } from '../../../apps/fly/src/vr/xr-pad';
import type { XrPad } from '../../../apps/fly/src/vr/xr-pad';

const pad = (x: number, y: number, down: number[] = []): XrPad => ({ axes: [0.9, 0.9, x, y], buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: down.includes(i) })) });
const read = (l: XrPad | null, r: XrPad | null, mode: 1 | 2 | 3 | 4 = 2): number[] => {
    const out = new Float32Array(8);
    xrSticks(l, r, mode, out);
    return [...out.slice(0, 4)];
};

describe('the hand controllers as sticks', () => {
    it('mode 2: left climbs and turns, right tilts; up on the stick (negative in the browser) is up and forward', () => {
        expect(read(pad(0, -1), pad(0, 0))).toEqual([0, 0, 1, 0]);
        expect(read(pad(1, 0), pad(0, 0))).toEqual([0, 0, 0, 1]);
        expect(read(pad(0, 0), pad(0, -1))).toEqual([0, 1, 0, 0]);
        expect(read(pad(0, 0), pad(-1, 0))).toEqual([-1, 0, 0, 0]);
    });
    it('follows the stick mode: in mode 1 the up/down is on the right', () => {
        expect(read(pad(0, 0), pad(0, -1), 1)).toEqual([0, 0, 1, 0]);
        expect(read(pad(0, -1), pad(0, 0), 1)).toEqual([0, 1, 0, 0]);
    });
    it('a stick resting off its centre asks for nothing, the touchpad axes are not read', () => {
        expect(read(pad(0.1, -0.1), pad(-0.11, 0.05))).toEqual([0, 0, 0, 0]);
    });
    it('a controller that is away, or sends no number, is let go', () => {
        expect(read(null, null)).toEqual([0, 0, 0, 0]);
        expect(read({ axes: [], buttons: [] }, pad(Number.NaN, Number.NaN))).toEqual([0, 0, 0, 0]);
    });
    it('reads the face buttons', () => {
        expect(xrPressed(pad(0, 0, [4]), XR_BUTTON_LOW)).toBe(true);
        expect(xrPressed(pad(0, 0, [4]), XR_BUTTON_HIGH)).toBe(false);
        expect(xrPressed(null, XR_BUTTON_LOW)).toBe(false);
    });
});
