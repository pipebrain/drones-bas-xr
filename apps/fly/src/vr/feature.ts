// VR: "Enter VR" in the top row shows the flight on a headset, in stereo from where the drone is, with a level horizon
// (xr-session.ts); B or Y on a controller, the headset's own menu or the button again comes back. The button is there
// only where a VR session can start: a headset's browser (headset.ts; install.ts adds this feature there). The thumbsticks fly
// (hands.ts, vr-pilot.ts), A or X goes back to the start. The flight model sees channels as from any other
// input, never the headset. Nothing of the page (the OSD, the menus) is visible in the headset yet.
import { h } from '../ui/dom';
import { t } from '../i18n';
import { tell } from '../ui/messages';
import type { Feature } from '../app/context';
import type { FlightSession } from '../session';
import { Hands } from './hands';
import { XR_BUTTON_HIGH, XR_BUTTON_LOW, xrPressed } from './xr-pad';
import { XrSession } from './xr-session';
import type { XrReport } from './xr-view';

// window.__gsfpv.vr: the session as the page sees it, for probes
declare module '../app/test-hook' {
    interface TestHook {
        vr?: () => { available: boolean; active: boolean; focused: boolean; report: XrReport | null; pilot: { arm: string; landed: boolean; armed: boolean; crashed: boolean; groundM: number | null } | null };
    }
}

export const vr: Feature = {
    id: 'vr',
    install(ctx) {
        const found = XrSession.of(ctx.renderer);
        if (!found) return;
        const r = found;
        const hands = new Hands(ctx);
        const btn = h('button', { type: 'button', class: 'btn', 'data-action': 'vr-toggle', hidden: true });
        btn.onclick = () => {
            if (r.active) { r.exit(); return; }
            // straight from the click: the browser starts VR only inside a user gesture
            r.enter().catch((e: unknown) => {
                console.warn('VR did not start', e);
                tell({ kind: 'problem', from: t('vr.name'), text: t('vr.failed'), fix: t('vr.failed.fix') });
            });
        };
        // after a session: how it ran, in numbers the pilot can read out (nobody can look at a headset's frames from outside it)
        let told: XrReport | null = r.report;
        const report = (): void => {
            const x = r.report;
            if (r.active || !x || x === told) return;
            told = x;
            const text = t('vr.report', { fps: Math.round(x.fps), target: x.targetFps || '?', p95: Math.round(x.p95Ms), work: x.workMs.toFixed(1), splats: x.splatsM.toFixed(2), eye: x.eye.join(' × ') });
            tell({ from: t('vr.name'), key: 'vr-report', text, minMs: 15000 });
        };
        let flying = false;
        // the headset itself turns the view: the goggles' head-look (app/builtin/head-look.ts) is held back meanwhile
        let held: FlightSession['headLook'] = null;
        const holdHeadLook = (on: boolean): void => {
            const s = ctx.session;
            if (on) { held = s.headLook; s.headLook = null; } else { s.headLook = held; held = null; }
        };
        const paint = (): void => {
            report();
            if (r.active !== flying) {
                flying = r.active;
                holdHeadLook(flying);
                // the menu and its pause would hold the drone with nothing in the headset to say so
                if (flying && ctx.menu.isOpen) ctx.menu.close();
                if (flying) hands.take(() => r.pads());
                else hands.giveBack();
            }
            btn.hidden = !r.available && !r.active;
            btn.textContent = t(r.active ? 'vr.exit' : 'vr.enter');
            // the headset's menu is open or it is off the head: the drone waits
            if (r.active && !r.focused) ctx.pause('hidden');
            else ctx.resume('hidden');
        };
        paint();
        const offXr = r.watch(paint);
        ctx.ui.querySelector('.top-actions')?.prepend(btn);

        // a press that began in VR: a button already down when the session starts does nothing
        let outWas = true, startWas = true;
        const offFrame = ctx.events.on('frame', () => {
            if (!r.active) { outWas = startWas = true; return; }
            const { left, right } = r.pads();
            const start = xrPressed(left, XR_BUTTON_LOW) || xrPressed(right, XR_BUTTON_LOW);
            const out = xrPressed(left, XR_BUTTON_HIGH) || xrPressed(right, XR_BUTTON_HIGH);
            if (start && !startWas) ctx.session.respawnStart();
            startWas = start;
            if (out && !outWas) r.exit();
            outWas = out;
        });
        const offLife = ctx.events.on('life', () => hands.pilot?.resetFlight());
        const offSession = ctx.events.on('session', () => {
            hands.pilot?.resetFlight();
            if (flying) holdHeadLook(true); // the next scene's session has it again
        });
        // nothing in the headset says "crashed": the hands feel it
        const offSim = ctx.events.on('sim', (e) => { if (e.type === 'crash' && r.active && ctx.prefs.get('input.haptics') !== false) r.pulse(0.8, 150); });
        ctx.hook.vr = () => ({ available: r.available, active: r.active, focused: r.focused, report: r.report, pilot: hands.pilot?.state(ctx.session.sim ?? null) ?? null });
        return () => { offXr(); offFrame(); offLife(); offSession(); offSim(); r.exit(); btn.remove(); ctx.hook.vr = undefined; };
    }
};
