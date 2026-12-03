/** Where the sun is over Palm Springs, from the same formulas as NOAA's solar calculator. */

export const LAT = 33.83;
const LON = -116.545, ZONE = 'America/Los_Angeles';
const RAD = Math.PI / 180, DAY = 1440;
const sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD);

/** A date and time on a clock in Palm Springs, whatever time it is where you are. Minutes count from midnight. */
export interface Clock { date: string; minutes: number }
export const readClock = (at: string): Clock => ({ date: at.slice(0, 10), minutes: Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16)) });
export const writeClock = ({ date, minutes }: Clock) => `${date}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
export const isClock = (at: unknown): at is string => typeof at === 'string' && /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(at) && !Number.isNaN(Date.parse(`${at}Z`));
export const sayTime = (minutes: number) => `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${minutes < 720 ? 'AM' : 'PM'}`;

const local = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
/** What a clock in Palm Springs says at a moment. */
export function clockAt(when: Date): string {
  const p = Object.fromEntries(local.formatToParts(when).map((x) => [x.type, x.value]));
  return `${p.year.padStart(4, '0')}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/** The moment a clock in Palm Springs says this, with daylight saving time. */
export function moment(at: string): Date {
  const want = Date.parse(`${at}Z`);
  let t = want + 8 * 3600e3;
  for (let i = 0; i < 2; i++) t += want - Date.parse(`${clockAt(new Date(t))}Z`);
  return new Date(t);
}

/** Degrees clockwise from true north, and degrees up from the horizon. */
export interface SunAt { azimuth: number; altitude: number }

/** Centuries since the start of 2000. */
const since = (when: Date) => (when.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;
/** How far the earth leans. */
export const tiltAt = (T: number) => 23.439291 - T * 0.0130042 + 0.00256 * cos(125.04 - 1934.136 * T);
/** How far along its yearly path the sun is, in degrees. */
export function sunAlong(T: number): number {
  const L = 280.46646 + T * (36000.76983 + T * 0.0003032), M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  return L + sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289 - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T);
}

/** Where something among the stars is in the sky, from its right ascension and declination in degrees. */
export function altAz(when: Date, ra: number, decl: number): SunAt {
  const hour = 280.46061837 + 360.98564736629 * since(when) * 36525 + LON - ra;
  return {
    altitude: Math.asin(sin(LAT) * sin(decl) + cos(LAT) * cos(decl) * cos(hour)) / RAD,
    azimuth: (Math.atan2(sin(hour), cos(hour) * sin(LAT) - Math.tan(decl * RAD) * cos(LAT)) / RAD + 540) % 360,
  };
}

export function sunAt(when: Date): SunAt {
  const T = since(when), lambda = sunAlong(T), tilt = tiltAt(T);
  return altAz(when, Math.atan2(cos(tilt) * sin(lambda), cos(lambda)) / RAD, Math.asin(sin(tilt) * sin(lambda)) / RAD);
}

/** When the top of the sun comes up and goes down, in minutes after midnight in Palm Springs. */
export function daylight(date: string): { rise: number; set: number } {
  const noon = moment(`${date}T12:00`).getTime(), up = (m: number) => sunAt(new Date(noon + (m - 720) * 6e4)).altitude > -0.833;
  let rise = 0, set = DAY - 1;
  while (rise < 720 && !up(rise)) rise++;
  while (set > 720 && !up(set)) set--;
  return { rise, set };
}

/** Which way the sun is, in plan coordinates with z up. `north` is how far clockwise north is from up the plan. */
export function toSun({ azimuth, altitude }: SunAt, north: number): { x: number; y: number; z: number } {
  const a = north + azimuth;
  return { x: sin(a) * cos(altitude), y: -cos(a) * cos(altitude), z: sin(altitude) };
}
