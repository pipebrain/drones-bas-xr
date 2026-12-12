// The headset's view: the mount stays level and keeps its heading while the drone rolls and flips (apps/fly/src/vr/xr-view.ts).
import { describe, expect, it } from 'vitest';
import { Quat, Vec3 } from '../../../packages/render-pc/src';
import { frameSummary, levelHeading, xrFramebufferScale } from '../../../apps/fly/src/vr/xr-view';

const DEG = Math.PI / 180;
/** heading, then a pitch or a roll of the body on it, as the renderer reads it: the axes of the turned mount */
const read = (headingDeg: number, pitchDeg: number, rollDeg: number, last: number | null): number => {
    const q = new Quat().setFromAxisAngle(Vec3.UP, headingDeg);
    q.mul(new Quat().setFromAxisAngle(Vec3.RIGHT, pitchDeg)).mul(new Quat().setFromAxisAngle(Vec3.BACK, rollDeg));
    const f = q.transformVector(Vec3.FORWARD, new Vec3()), r = q.transformVector(Vec3.RIGHT, new Vec3()), u = q.transformVector(Vec3.UP, new Vec3());
    return levelHeading(f, r, u.y, last);
};
const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) / DEG;

describe('the level heading', () => {
    it('is the heading of a level view, with the sign the mount turns by', () => {
        for (const h of [0, 35, 90, -120, 179]) expect(apart(read(h, 0, 0, null), h * DEG)).toBeLessThan(1e-3);
    });
    it('does not turn the pilot in a full flip or a full roll', () => {
        for (const h of [0, 70, -150]) for (const way of [1, -1]) for (const axis of ['pitch', 'roll']) {
            let last: number | null = null;
            for (let a = 0; a <= 360; a += 3) {
                last = read(h, axis === 'pitch' ? way * a : 0, axis === 'roll' ? way * a : 0, last);
                expect(apart(last, h * DEG), `${axis} ${way * a} at ${h}`).toBeLessThan(1e-2);
            }
        }
    });
    it('control: the forward axis alone turns over in a flip', () => {
        expect(apart(read(0, 180, 0, null), 0)).toBeGreaterThan(179);
    });
    it('looking straight up or down still has a heading', () => {
        for (const p of [90, -90]) expect(apart(read(40, p, 0, null), 40 * DEG)).toBeLessThan(1e-2);
    });
});

describe('the headset picture size', () => {
    it('cancels the engine\'s maxPixelRatio / devicePixelRatio', () => {
        for (const dpr of [1, 1.5, 2.25]) expect(xrFramebufferScale(0.8, 1, dpr) * (1 / dpr)).toBeCloseTo(0.8, 12);
    });
});

describe('the report of a session', () => {
    it('counts the frames drawn over the whole time, with the slow ones apart', () => {
        const gaps = [...Array(90).fill(10), ...Array(10).fill(30)] as number[];
        const s = frameSummary(gaps, [4, 2, 3]);
        expect(s.seconds).toBeCloseTo(1.2);
        expect(s.fps).toBeCloseTo(100 / 1.2);
        expect(s.p95Ms).toBe(30);
        expect(s.workMs).toBe(3);
    });
    it('is zeros, not NaN, with no frames', () => {
        expect(frameSummary([], [])).toEqual({ seconds: 0, fps: 0, p95Ms: 0, workMs: 0 });
    });
});
