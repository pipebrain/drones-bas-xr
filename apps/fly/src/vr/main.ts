// The start of the VR build (vite.vr.config.ts): the VR layer, then the simulator's own start, unchanged. The order of these
// imports is the order they run in.
import './install';
import '../main';

// a test deployment writes its build into the page (.github/workflows/pages-xr.yml): the tab says which version runs
const build = document.querySelector<HTMLMetaElement>('meta[name=build]')?.content;
if (build) document.title = `XR ${build}`;
