// VR: "Enter VR" in the top row shows the flight on a headset, in stereo from where the drone is, with a level horizon
// (render-pc enterXr); B or Y on a controller, the headset's own menu or the button again comes back. The button is there
// only where a VR session can start: a headset's browser (app/env.ts vrBrowser draws on WebGL2 for it). Render only: the
// flight model never sees the headset. Nothing of the page (the OSD, the menus) is visible in the headset yet.
import { h } from '../../ui/dom';
import { t } from '../../i18n';
import { tell } from '../../ui/messages';
import type { Feature } from '../context';

// window.__gsfpv.vr: the session as the page sees it, for probes
declare module '../test-hook' {
    interface TestHook {
        vr?: () => { available: boolean; active: boolean; focused: boolean };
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
        const paint = (): void => {
            btn.hidden = !r.xrAvailable && !r.xrActive;
            btn.textContent = t(r.xrActive ? 'vr.exit' : 'vr.enter');
            // the headset's menu is open or it is off the head: the drone waits
            if (r.xrActive && !r.xrFocused) ctx.pause('hidden');
            else ctx.resume('hidden');
        };
        paint();
        const offXr = r.onXr(paint);
        ctx.ui.querySelector('.top-actions')?.prepend(btn);

        // a press that began in VR: a button already down when the session starts is not the way out
        let wasDown = true;
        const offFrame = ctx.events.on('frame', () => {
            if (!r.xrActive) { wasDown = true; return; }
            const down = r.xrBackPressed;
            if (down && !wasDown) r.exitXr();
            wasDown = down;
        });
        ctx.hook.vr = () => ({ available: r.xrAvailable, active: r.xrActive, focused: r.xrFocused });
        return () => { offXr(); offFrame(); r.exitXr(); btn.remove(); ctx.hook.vr = undefined; };
    }
};
