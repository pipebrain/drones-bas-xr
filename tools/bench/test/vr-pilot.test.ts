// The headset's pilot lands on the start's invisible platform as on any floor (apps/fly/src/play/vr-pilot.ts landingClearance).
import { describe, expect, it } from 'vitest';
import { S } from '@gsfpv/sim-core';
import { clearanceBelow, footprintClearance, landingClearance } from '../../../apps/fly/src/play/vr-pilot';

const body = { bodyBottom: 0.02 };
const at = (x: number, y: number, on = 1): Float64Array => {
    const s = new Float64Array(80);
    s[S.px] = x; s[S.py] = y;
    s[S.platOn] = on; s[S.platY] = 1; s[S.platR] = 0.4;
    return s;
};

describe('the ground below', () => {
    const craft = { bodyBottom: 0.02, boundRadius: 0.1 };
    /** a floor at 0 with a hole under x = 0 down to -1, and (bar) something solid around every ray that starts at x > 0.05 */
    const walls = (bar: boolean) => ({ queryRay: (x: number, y: number, z: number, _dx: number, dy: number) => (dy < 0 ? { x, y: bar && x > 0.05 ? y : Math.abs(x) < 0.05 && Math.abs(z) < 0.05 ? -1 : 0, z } : null) });
    const s = (y: number): Float64Array => { const a = new Float64Array(80); a[S.py] = y; return a; };
    it('pressed under a ceiling the rays answer, not the probe that started in the ceiling', () => {
        expect(clearanceBelow(0.02, () => footprintClearance(walls(true), s(2.4), craft))).toBeCloseTo(2.38);
        expect(clearanceBelow(0.02, () => footprintClearance(null, s(2.4), craft))).toBeNull();
    });
    it('on a floor with a hole under the centre it is still down', () => {
        expect(clearanceBelow(0.02, () => footprintClearance(walls(false), s(0.02), craft))).toBeCloseTo(0);
    });
    it('away from any surface nothing more is asked', () => {
        const never = (): number => { throw new Error('asked'); };
        expect(clearanceBelow(1.3, never)).toBe(1.3);
        expect(clearanceBelow(null, never)).toBeNull();
    });
});

describe('what the craft would land on', () => {
    it('is the platform when it is under the craft, though the floor is lower', () => {
        expect(landingClearance(0.4, at(0, 1.02), body)).toBeCloseTo(0);
        expect(landingClearance(1.4, at(0.3, 1.52), body)).toBeCloseTo(0.5);
        expect(landingClearance(null, at(0, 1.52), body)).toBeCloseTo(0.5);
    });
    it('is the floor beside the platform, under it, and once it is gone', () => {
        expect(landingClearance(0.4, at(0.5, 1.02), body)).toBe(0.4);
        expect(landingClearance(0.2, at(0, 0.6), body)).toBe(0.2);
        expect(landingClearance(0.4, at(0, 1.02, 0), body)).toBe(0.4);
    });
});
