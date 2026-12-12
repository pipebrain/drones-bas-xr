/** A headset's own browser (Quest). Anywhere else the VR layer does nothing. */
export const headset = /OculusBrowser/.test(navigator.userAgent);
