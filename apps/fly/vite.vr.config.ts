import { mergeConfig } from 'vite';
import type { Plugin } from 'vite';
import base from './vite.config';

// The simulator with the VR layer (src/vr/README.md): the normal build, whose page starts from src/vr/main.ts.
const NORMAL = './src/main.ts', VR = './src/vr/main.ts';

const startFromVr: Plugin = {
    name: 'vr-start',
    transformIndexHtml: {
        order: 'pre',
        handler(html, ctx) {
            if (!/\/fly\/index\.html$/.test(ctx.filename)) return html; // the admin page starts as it does
            if (!html.includes(`src="${NORMAL}"`)) throw new Error(`index.html no longer starts from ${NORMAL}: see src/vr/README.md`);
            return html.replace(`src="${NORMAL}"`, `src="${VR}"`);
        }
    }
};

export default mergeConfig(base, { plugins: [startFromVr] });
