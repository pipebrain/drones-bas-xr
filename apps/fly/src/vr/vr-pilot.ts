// The headset's hand controllers fly the drone (hands.ts, while a VR session runs). Both thumbsticks spring to the
// centre, so they fly as a camera drone's do: a stick asks for a speed, let go the drone brakes and hovers, the up/down stick
// climbs and sinks and its centre holds the height. Nothing has to be armed: the first stick moved starts the motors, held
// down on the ground they stop. It is Fly by Sound's LessonPilot (play/lesson-pilot.ts, unchanged), as the centred throttle
// style composes it, with caps of its own. Everything here is INPUT: the flight log replays without it.
import { S } from '@gsfpv/sim-core';
import type { Sim, SimParams } from '@gsfpv/sim-core';
import type { LessonAssists } from '@shramko/sonic-fpv';
import { LESSON_PROBE_M, LessonPilot } from '../play/lesson-pilot';
import type { LessonEnv, RayWalls } from '../play/lesson-pilot';

/**
 * Slower than every other way to fly: in a headset the whole world moves with the drone, and a fast turn is what makes a
 * pilot sick. First guesses, not yet tried by a pilot.
 */
export const VR_ASSISTS: LessonAssists = { control: 'velocity', altitude: 'hold', maxSpeedMps: 3, maxClimbMps: 1.5, maxYawDps: 60, autoArm: true, onTouch: 'bump' };

/**
 * The clearance above what the craft would land on: `walls` (play/ground.ts groundClearance, the scan's own), or the invisible
 * platform of a start when it is under the craft and nearer. Without it a landing back on the platform was never one: the
 * motors idled, the height to hold sank away below, and the stick pushed up lifted nothing.
 */
export function landingClearance(walls: number | null, s: ArrayLike<number>, p: Pick<SimParams, 'bodyBottom'>): number | null {
    if (!(s[S.platOn] > 0) || Math.hypot(s[S.px] - s[S.platX], s[S.pz] - s[S.platZ]) > s[S.platR]) return walls;
    const gap = s[S.py] - p.bodyBottom - s[S.platY];
    // one-way: under it, it is not there
    if (gap < -0.05) return walls;
    const on = Math.max(0, gap);
    return walls === null ? on : Math.min(walls, on);
}

/** Nearer than this the swept probe may have started inside something: its sphere is 0.05 m around the craft's centre. */
const PROBE_DOUBT_M = 0.06;

/**
 * The clearance below by the swept probe (`swept`), and by `rays` when that says the craft is down: pressed up under a ceiling,
 * or a bar of one, the probe's sphere starts in it and calls it the ground, and the stick held down "landed" there, motors
 * off, metres up. The probe stays the one asked first: it finds a thin ledge the rays pass by.
 */
export function clearanceBelow(swept: number | null, rays: () => number | null): number | null {
    return swept === null || swept > PROBE_DOUBT_M ? swept : rays();
}

/**
 * The clearance of the craft's lowest body point above what is straight below its footprint, m: the least of five rays down,
 * from its centre and four points at its bound radius (a hole in a scanned floor under the centre is no drop). A ray that
 * starts inside something says nothing. Null when none meets anything.
 */
export function footprintClearance(walls: RayWalls | null, s: ArrayLike<number>, p: Pick<SimParams, 'bodyBottom' | 'boundRadius'>): number | null {
    if (!walls) return null;
    const R = p.boundRadius;
    let best: number | null = null;
    for (const [dx, dz] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]] as const) {
        const h = walls.queryRay(s[S.px] + dx, s[S.py], s[S.pz] + dz, 0, -1, 0, LESSON_PROBE_M);
        if (!h || s[S.py] - h.y < 0.005) continue;
        const c = Math.max(0, s[S.py] - h.y - p.bodyBottom);
        if (best === null || c < best) best = c;
    }
    return best;
}

export class VrPilot {
    readonly pilot: LessonPilot;
    /** the ground below as last looked at, m (the debug hook shows it) */
    private groundM: number | null = null;
    constructor(env: LessonEnv) {
        this.pilot = new LessonPilot({ ...env, ground: (sim) => (this.groundM = env.ground(sim)) }, VR_ASSISTS);
    }
    /** A new life or scene: the loops start again from the craft's new state. */
    resetFlight(): void {
        this.pilot.resetFlight();
    }
    state(sim: Sim | null): { arm: string; landed: boolean; armed: boolean; crashed: boolean; groundM: number | null } {
        return { groundM: this.groundM, arm: this.pilot.arm.state, landed: this.pilot.game.landed, armed: sim?.armed ?? false, crashed: sim?.crashed ?? false };
    }
}
