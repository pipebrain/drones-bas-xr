// VR: "Enter VR" in the top row shows the flight on a headset, in stereo from where the drone is, with a level horizon
// (render-pc enterXr); B or Y on a controller, the headset's own menu or the button again comes back. The button is there
// only where a VR session can start: a headset's browser (app/env.ts vrBrowser draws on WebGL2 for it). The thumbsticks fly
// (app/input.ts setVr, play/vr-pilot.ts), A or X goes back to the start. The flight model sees channels as from any other
// input, never the headset. Nothing of the page (the OSD, the menus) is visible in the headset yet.
import { XR_BUTTON_HIGH, XR_BUTTON_LOW, xrPressed } from '@gsfpv/input';
import { h } from '../../ui/dom';
import { t } from '../../i18n';
import { tell } from '../../ui/messages';
import type { XrReport } from '@gsfpv/render-pc';
import type { Feature } from '../context';

// window.__gsfpv.vr: the session as the page sees it, for probes
declare module '../test-hook' {
    interface TestHook {
        vr?: () => { available: boolean; active: boolean; focused: boolean; report: XrReport | null; pilot: { arm: string; landed: boolean; armed: boolean; crashed: boolean; groundM: number | null } | null };
    }
}

export const vr: Feature = {
    id: 'vr',
    install(ctx) {
        const r = ctx.renderer;
        const btn = h('button', { type: 'button', class: 'btn', 'data-action': 'vr-toggle', hidden: true });
        btn.onclick = () => {
            if (r.xrActive) { r.exitXr(); return; }
            // straight from the click: the browser starts VR only inside a user gesture
            r.enterXr().catch((e: unknown) => {
                console.warn('VR did not start', e);
                tell({ kind: 'problem', from: t('vr.name'), text: t('vr.failed'), fix: t('vr.failed.fix') });
            });
        };
        // after a session: how it ran, in numbers the pilot can read out (nobody can look at a headset's frames from outside it)
        let told: XrReport | null = r.xrReport;
        const report = (): void => {
            const x = r.xrReport;
            if (r.xrActive || !x || x === told) return;
            told = x;
            const text = t('vr.report', { fps: Math.round(x.fps), target: x.targetFps || '?', p95: Math.round(x.p95Ms), work: x.workMs.toFixed(1), splats: x.splatsM.toFixed(2), eye: x.eye.join(' × ') });
            tell({ from: t('vr.name'), key: 'vr-report', text, minMs: 15000 });
        };
        let flying = false;
        const paint = (): void => {
            report();
            if (r.xrActive !== flying) {
                flying = r.xrActive;
                // the menu and its pause would hold the drone with nothing in the headset to say so
                if (flying && ctx.menu.isOpen) ctx.menu.close();
                ctx.input.setVr(flying ? () => r.xrPads() : null);
            }
            btn.hidden = !r.xrAvailable && !r.xrActive;
            btn.textContent = t(r.xrActive ? 'vr.exit' : 'vr.enter');
            // the headset's menu is open or it is off the head: the drone waits
            if (r.xrActive && !r.xrFocused) ctx.pause('hidden');
            else ctx.resume('hidden');
        };
        paint();
        const offXr = r.onXr(paint);
        ctx.ui.querySelector('.top-actions')?.prepend(btn);

        // a press that began in VR: a button already down when the session starts does nothing
        let outWas = true, startWas = true;
        const offFrame = ctx.events.on('frame', () => {
            if (!r.xrActive) { outWas = startWas = true; return; }
            const { left, right } = r.xrPads();
            const start = xrPressed(left, XR_BUTTON_LOW) || xrPressed(right, XR_BUTTON_LOW);
            const out = xrPressed(left, XR_BUTTON_HIGH) || xrPressed(right, XR_BUTTON_HIGH);
            if (start && !startWas) ctx.session.respawnStart();
            startWas = start;
            if (out && !outWas) r.exitXr();
            outWas = out;
        });
        const offLife = ctx.events.on('life', () => ctx.input.vrPilot?.resetFlight());
        const offSession = ctx.events.on('session', () => ctx.input.vrPilot?.resetFlight());
        // nothing in the headset says "crashed": the hands feel it
        const offSim = ctx.events.on('sim', (e) => { if (e.type === 'crash' && r.xrActive && ctx.prefs.get('input.haptics') !== false) r.xrPulse(0.8, 150); });
        ctx.hook.vr = () => ({ available: r.xrAvailable, active: r.xrActive, focused: r.xrFocused, report: r.xrReport, pilot: ctx.input.vrPilot?.state(ctx.session.sim ?? null) ?? null });
        return () => { offXr(); offFrame(); offLife(); offSession(); offSim(); r.exitXr(); btn.remove(); ctx.hook.vr = undefined; };
    }
};
