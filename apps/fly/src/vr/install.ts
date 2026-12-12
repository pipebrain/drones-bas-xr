// Where the simulator is wrapped for a headset: every place, here, and nothing on a computer. It runs before the simulator's
// own start (main.ts).
import { DEVICE_CLASSES, presetFor, SplatRenderer } from '@gsfpv/render-pc';
import { CONSENT_KEY } from '../app/analytics';
import type { Feature } from '../app/context';
import { drawingDefaults, setDrawingDefaults } from '../app/drawing';
import { q } from '../app/env';
import { FEATURES } from '../app/features';
import { InputHost } from '../app/input';
import { vr } from './feature';
import { headset } from './headset';
import { XrSession } from './xr-session';

/**
 * A headset draws every splat twice, 72 times a second or more: the budget it starts from, millions; missed frames take it
 * down to 0.19. 1 stuttered on a Quest 3 (2026-12-12); 0.5 ran smooth there. Settings, Display, Splat budget changes it.
 */
export const VR_BUDGET_M = 0.5;

/** The How to fly card would cover Enter VR: it does not open by itself, as on a test page. Runs before that card's feature. */
const quiet: Feature = {
    id: 'vr-quiet',
    install() { q.set('nowarn', '1'); }
};

/** The device presets with the headset's budget at most; every other field as it was. */
function headsetBudget(): void {
    const own = drawingDefaults();
    setDrawingDefaults({
        presets: Object.fromEntries(DEVICE_CLASSES.map((c) => [c, { ...own?.presets[c], budgetM: Math.min(presetFor(c, own).budgetM, VR_BUDGET_M) }]))
    });
}

function install(): void {
    // nothing is counted from a headset, and no consent card stands in the way of the view
    try { localStorage.setItem(CONSENT_KEY, 'no'); } catch { /* storage blocked: the card asks */ }

    (FEATURES as Feature[]).unshift(quiet);
    (FEATURES as Feature[]).push(vr);

    // a VR session starts from WebGL2 only: the engine finds no WebGPU while the renderer is made (the page has read what the
    // browser offers by then, app/env.ts)
    const create = SplatRenderer.create;
    SplatRenderer.create = async (canvas, opts) => {
        headsetBudget(); // before the scene's drawing is decided, which waits for the renderer
        Object.defineProperty(navigator, 'gpu', { configurable: true, get: () => undefined });
        try {
            const r = await create.call(SplatRenderer, canvas, opts);
            XrSession.attach(r);
            return r;
        } finally {
            delete (navigator as { gpu?: unknown }).gpu;
        }
    };

    // a headset has no radio to set up and Enter VR is on the view: nothing found, the keyboard stands in, no Controls screen
    const start = InputHost.prototype.start;
    InputHost.prototype.start = function (this: InputHost, resumed, standIn) {
        return start.call(this, resumed, standIn ?? { kind: 'keyboard', profile: null });
    };

    // a headset has no other browser to go to: the notes about WebGPU and WebHID do not help there
    const style = document.createElement('style');
    style.textContent = '.banner[data-kind="no-webgpu"], .banner[data-kind="no-hid"] { display: none; }';
    document.head.append(style);
}

if (headset) install();
