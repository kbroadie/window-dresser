/** How tall you are, how fast you fly and how much you see. */
/** How high your eyes are, in inches. */
export const EYE = { start: 53, least: 36, most: 76 };
/** How fast the camera flies, in meters a second. Shift goes two and a half times as fast. */
export const FLY = { start: 4, least: 0.5, most: 25 };
/** The same in feet, to read. */
export const sayPace = (metersPerSecond: number) => { const ft = metersPerSecond * 3.28084; return `${ft < 10 ? ft.toFixed(1) : Math.round(ft)} ft/s`; };
/** How much you see across the longer side of the screen, in degrees. */
export const FIELD = { start: 95, least: 60, most: 110 };
/** The same from top to bottom, which is how a camera counts it. */
export const upright = (field: number, aspect: number) => (aspect <= 1 ? field : (Math.atan(Math.tan((field * Math.PI) / 360) / aspect) * 360) / Math.PI);
