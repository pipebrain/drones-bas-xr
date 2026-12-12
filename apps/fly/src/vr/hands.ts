// The hand controllers fly while a VR session runs (feature.ts), from outside the simulator's input (app/input.ts InputHost):
// the keyboard or the touch sticks hand the flight over and get it back, in the air as on the ground; the motors and the arm
// gate stay as they are. A radio or gamepad that flies goes on flying, as do a lesson and the test pilot.
import type { FlightContext } from '../app/context';
import { getStickMode } from '../controls';
import { groundClearance } from '../play/ground';
import { rayClearanceUp } from '../play/lesson-pilot';
import { VrPilot, clearanceBelow, footprintClearance, landingClearance } from './vr-pilot';
import { xrSticks } from './xr-pad';
import type { XrPad } from './xr-pad';

export class Hands {
    /** the pilot while the controllers fly, else null */
    pilot: VrPilot | null = null;
    private readonly ctx: FlightContext;
    private readonly ch = new Float32Array([0, 0, 0, 0, -1, 0, 0, 0]);

    constructor(ctx: FlightContext) {
        this.ctx = ctx;
    }

    /** `pads`: the controllers, read just before each frame steps the physics. */
    take(pads: () => { left: XrPad | null; right: XrPad | null }): void {
        const ctx = this.ctx;
        const c = ctx.controls;
        const input = ctx.input;
        if (this.pilot || input.lessonPilot || (c.source !== 'keyboard' && c.source !== 'touch' && c.source !== null)) return;
        input.touch?.dispose();
        input.touch = null;
        input.keyboard.setActive(false);
        const pilot = new VrPilot({
            sim: () => ctx.session.sim ?? null,
            paused: () => ctx.session.paused,
            ground: (sim) => {
                const walls = ctx.session.collision;
                return landingClearance(clearanceBelow(groundClearance(sim.contactWorld, sim.s, sim.p), () => footprintClearance(walls, sim.s, sim.p)), sim.s, sim.p);
            },
            // a room's ceiling: the take-off hop stays under it (Winter Garden's glass is 1.2 m over the start, the hop is 1 m)
            above: (sim) => rayClearanceUp(ctx.session.collision, sim)
        });
        this.pilot = pilot;
        // the simulator has no name for this input: its 'sim' is one that flies by itself, with no keys, no mouse and no hints
        c.source = 'sim';
        // the speed loop commands tilts, which only angle mode turns into a tilt
        c.forcedMode = 'angle';
        c.assist = (ch, out, t) => pilot.pilot.apply(ch, out, t);
        if (!c.gate.armed) c.restartGate();
        c.useDevice(() => {
            const p = pads();
            xrSticks(p.left, p.right, getStickMode(), this.ch);
            c.channels(this.ch, performance.now());
        }, null);
    }

    giveBack(): void {
        if (!this.pilot) return;
        const c = this.ctx.controls;
        const input = this.ctx.input;
        this.pilot = null;
        c.assist = null;
        c.forcedMode = null;
        c.useDevice(null, null);
        const back = input['lastChoice']?.kind === 'touch' ? 'touch' : 'keyboard';
        c.source = back;
        // easy play's own pilots hover on from here; without one (pilot keys) nothing holds the throttle, the motors stop
        input.game.reset();
        input.easy.reset();
        if (c.gate.armed && c.play === 'easy') {
            // flying already: no new arming, and no take-off hop (it is 1 m, into whatever is above)
            input.game.arm.keepOn();
            input.game['wasOn'] = true;
            input.easy.arm.keepOn();
        }
        if (!c.gate.armed) c.restartGate();
        if (back === 'touch') input.touch = input['makeTouch']();
        else input.keyboard.setActive(true);
    }
}
