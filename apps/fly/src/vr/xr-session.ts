// A VR session on the simulator's renderer (render-pc SplatRenderer), from outside it: the same scene on a headset, in stereo
// from where the drone is. In a session the engine writes the headset's pose into the camera's LOCAL transform, so for its time
// the camera hangs on an entity of its own (the mount) that the drone moves. What the renderer does for a window (its size, the
// latency guard, held frames, detail by view) stands still meanwhile. All of it is put back when the session ends.
import { Entity, Quat, XrManager, XRSPACE_LOCAL, XRTYPE_VR } from 'playcanvas';
import type { SplatRenderer } from '@gsfpv/render-pc';
import { frameSummary, levelHeading, XR_DRAWING, xrFramebufferScale } from './xr-view';
import type { XrReport } from './xr-view';

/** The renderer's own methods that a session answers in its place. */
const OWN = ['setPose', 'setCameraLookAt', 'resize', 'skipFrames', 'startLatencyGuard'] as const;

/** What the desktop's view had, to put back. */
interface Saved { colorAngle: number; behindPenalty: number; updateAngle: number; viewLod: boolean; inFlight: number; guard: boolean; recover: boolean }

const sessions = new WeakMap<SplatRenderer, XrSession>();

export class XrSession {
    /** how the last VR session ran; null before one */
    report: XrReport | null = null;
    private readonly r: SplatRenderer;
    private readonly xr: XrManager;
    private on = false;
    private mount: Entity | null = null;
    private saved: Saved | null = null;
    /** the mount's heading in the last frame, radians; null before the first */
    private heading: number | null = null;
    private readonly watchers = new Set<() => void>();
    /** frame intervals and the page's work in each, ms; the last frame's start, 0 before the first */
    private gaps: number[] = [];
    private work: number[] = [];
    private frameAt = 0;
    /** one eye's picture, pixels (the engine has let its views go by the session's end) */
    private eye: [number, number] = [0, 0];

    /** Once per renderer, right after it is made. */
    static attach(r: SplatRenderer): void {
        sessions.set(r, new XrSession(r));
    }

    static of(r: SplatRenderer): XrSession | null {
        return sessions.get(r) ?? null;
    }

    private constructor(r: SplatRenderer) {
        this.r = r;
        this.xr = new XrManager(r.app);
        r.app.xr = this.xr;
        this.xr.on('available', this.changed);
        this.xr.on('visibility:change', this.changed);
        this.xr.on('end', this.onEnd);
        r.app.on('frameupdate', this.onFrame);
        r.app.on('frameend', this.onFrameDone);
    }

    /** This page can start a VR session now (a headset is there and the device can draw to it). */
    get available(): boolean {
        return this.xr.isAvailable(XRTYPE_VR);
    }

    get active(): boolean {
        return this.on;
    }

    /** The session is on screen and has the pilot's attention (false while the headset's own menu is open, or it is taken off). */
    get focused(): boolean {
        return this.on && this.xr.session?.visibilityState === 'visible';
    }

    /** `cb` on every change of the three above; returns the way to stop. */
    watch(cb: () => void): () => void {
        this.watchers.add(cb);
        return () => { this.watchers.delete(cb); };
    }

    /** Start a session. Call it inside a click: the browser asks for a user gesture. */
    enter(): Promise<void> {
        const r = this.r;
        const cam = r.camera.camera;
        if (!cam || this.on || this.mount) return Promise.reject(new Error('VR is not available'));
        this.hang();
        return new Promise((resolve, reject) => {
            this.xr.start(cam, XRTYPE_VR, XRSPACE_LOCAL, {
                framebufferScaleFactor: xrFramebufferScale(XR_DRAWING.scale, r.device.maxPixelRatio, window.devicePixelRatio),
                callback: (err: Error | null) => {
                    if (err) { this.unhang(); reject(err); return; }
                    this.begin();
                    resolve();
                }
            });
        });
    }

    exit(): void {
        if (this.on) this.xr.end();
    }

    /** The hand controllers as the browser gives them, live; null for a hand without one (asleep, hand tracking, no session). */
    pads(): { left: Gamepad | null; right: Gamepad | null } {
        const of = (hand: string): Gamepad | null => (this.on ? this.xr.input.inputSources : []).find((s) => s.handedness === hand && s.gamepad)?.gamepad ?? null;
        return { left: of('left'), right: of('right') };
    }

    /** Both controllers buzz (`strength` 0..1), where they can. */
    pulse(strength: number, ms: number): void {
        const { left, right } = this.pads();
        for (const p of [left, right]) {
            const a = (p as unknown as { hapticActuators?: { pulse?(v: number, ms: number): Promise<unknown> }[] } | null)?.hapticActuators?.[0];
            void a?.pulse?.(strength, ms)?.catch(() => undefined);
        }
    }

    // ---- the mount

    /** The camera onto a mount at its place, and the renderer's own poses to the mount. */
    private hang(): void {
        const r = this.r;
        const cam = r.camera;
        const mount = new Entity('vr-mount', r.app);
        mount.setPosition(cam.getPosition());
        mount.setRotation(cam.getRotation());
        r.app.root.addChild(mount);
        cam.reparent(mount);
        this.rest(cam);
        this.mount = mount;
        const body = new Quat(), tilt = new Quat();
        r.setPose = (px, py, pz, qw, qx, qy, qz, uptiltDeg) => {
            body.set(qx, qy, qz, qw).mul(tilt.setFromEulerAngles(uptiltDeg, 0, 0));
            mount.setPosition(px, py, pz);
            mount.setRotation(body);
            if (this.on) this.level();
        };
        // a camera that flies by itself (around a wreck, a replay) is sickening in a headset: the view waits where the drone was
        r.setCameraLookAt = (px, py, pz, tx, ty, tz) => {
            if (this.on) return;
            mount.setPosition(px, py, pz);
            mount.lookAt(tx, ty, tz);
        };
    }

    private unhang(): void {
        const { r, mount } = this;
        if (!mount) return;
        for (const name of OWN) delete (r as Partial<SplatRenderer>)[name]; // the class's own again
        r.camera.reparent(r.app.root);
        r.camera.setLocalPosition(mount.getPosition());
        r.camera.setLocalRotation(mount.getRotation());
        mount.destroy();
        this.mount = null;
    }

    private rest(e: Entity): void {
        e.setLocalPosition(0, 0, 0);
        e.setLocalRotation(0, 0, 0, 1);
    }

    /** Keep the mount's place and heading, drop its pitch and roll. */
    private level(): void {
        const m = this.mount;
        if (!m) return;
        this.heading = levelHeading(m.forward, m.right, m.up.y, this.heading);
        const half = this.heading / 2;
        m.setRotation(0, Math.sin(half), 0, Math.cos(half));
    }

    // ---- the session

    /** From here the headset paces the frames and owns the picture's size. */
    private begin(): void {
        const r = this.r;
        const g = r.app.scene.gsplat;
        const guard = r.latencyGuard;
        this.saved = {
            colorAngle: g.colorUpdateAngle, behindPenalty: g.lodBehindPenalty, updateAngle: g.lodUpdateAngle,
            viewLod: r['viewLodWanted'], inFlight: r.maxFramesInFlight, guard: guard.active, recover: guard.recover
        };
        this.on = true;
        this.heading = null;
        r.resize = () => undefined;
        r.skipFrames = () => false;
        r.startLatencyGuard = (recover) => { if (this.saved) { this.saved.guard = true; this.saved.recover = recover; } };
        guard.active = false;
        clearTimeout(r['skipTimer']);
        r['skipTimer'] = 0;
        r['inFlight'].length = 0;
        r.maxFramesInFlight = 0;
        r.app.autoRender = true;
        g.colorUpdateAngle = XR_DRAWING.colorAngle;
        r.setViewLod(false);
        this.steadyDetail();
        this.xr.fixedFoveation = XR_DRAWING.foveation;
        if (this.xr.supportedFrameRates?.includes(XR_DRAWING.frameRate)) this.xr.updateTargetFrameRate(XR_DRAWING.frameRate, () => undefined);
        this.gaps = [];
        this.work = [];
        this.frameAt = 0;
        // the browser may call the page behind the headset's view hidden: the flight is seen, and goes on (the arm gate, the
        // pause and the sound read this); a headset taken off pauses by the session's own state (feature.ts)
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
        this.level();
        this.changed();
    }

    private onEnd = (): void => {
        this.writeReport();
        // the engine says 'end' before it lets the session and the camera go: the desktop's view comes back right after
        queueMicrotask(() => {
            const { r, saved } = this;
            if (!this.on || !saved || r['destroyed']) return;
            this.on = false;
            this.saved = null;
            delete (document as { visibilityState?: string }).visibilityState;
            this.rest(r.camera);
            this.unhang();
            const g = r.app.scene.gsplat;
            g.colorUpdateAngle = saved.colorAngle;
            g.lodBehindPenalty = saved.behindPenalty;
            g.lodUpdateAngle = saved.updateAngle;
            r.setViewLod(saved.viewLod);
            r.maxFramesInFlight = saved.inFlight;
            r.lastSize = { w: 0, h: 0 }; // the canvas has the headset's size
            r.resize();
            if (saved.guard) r.startLatencyGuard(saved.recover);
            this.changed();
        });
    };

    private changed = (): void => {
        for (const cb of [...this.watchers]) cb();
    };

    /** The detail does not follow the view in VR: a head turns all the time, and each new choice is a rebuild and a sort. */
    private steadyDetail(): void {
        const g = this.r.app.scene.gsplat;
        if (g.lodBehindPenalty !== 1) g.lodBehindPenalty = 1;
        if (g.lodUpdateAngle !== 0) g.lodUpdateAngle = 0;
    }

    private onFrame = (): void => {
        if (!this.on) return;
        this.steadyDetail();
        const now = performance.now();
        // a longer gap is the headset's menu or a headset taken off, not a slow frame
        if (this.frameAt > 0 && now - this.frameAt < 1000 && this.focused) this.gaps.push(now - this.frameAt);
        this.frameAt = now;
    };

    private onFrameDone = (): void => {
        if (!this.on) return;
        if (this.frameAt > 0) this.work.push(performance.now() - this.frameAt);
        const v = this.xr.views.list[0]?.viewport;
        if (v && v.z > 0) this.eye = [v.z, v.w];
    };

    /** The first second, with its rebuild, is left out. */
    private writeReport(): void {
        const skip = 72;
        if (!this.on || this.gaps.length < skip * 2) return;
        this.report = {
            ...frameSummary(this.gaps.slice(skip), this.work.slice(skip)),
            targetFps: Math.round(this.xr.frameRate ?? 0), splatsM: this.r['engineDrawn']() / 1e6, eye: this.eye
        };
    }
}
