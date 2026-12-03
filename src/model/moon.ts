import { altAz, sunAlong, tiltAt, type SunAt } from './sun';

/** Where the moon is over Palm Springs and how much of it is lit, from the biggest terms of the lunar theory in Meeus, "Astronomical Algorithms". */

const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD);

/** Multiples of D, M, M' and F, then how much they add to the longitude in millionths of a degree and to the distance in meters. */
const LONG: [number, number, number, number, number, number][] = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743], [0, 1, 1, 0, -30383, 104755],
  [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0], [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824],
];
/** The same for the latitude. */
const LAT: [number, number, number, number, number][] = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822],
];

/** `lit` is the share of its face in sunlight, and `age` goes from 0 at one new moon to 1 at the next. */
export interface MoonAt extends SunAt { lit: number; age: number }

export function moonAt(when: Date): MoonAt {
  const T = (when.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, A = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T, e = 1 - 0.002516 * T;
  let lon = 218.3164477 + 481267.88123421 * T, far = 385000560, lat = 0;
  for (const [d, m, a, f, l, r] of LONG) { const x = d * D + m * M + a * A + f * F, k = m ? e : 1; lon += l * 1e-6 * k * sin(x); far += r * k * cos(x); }
  for (const [d, m, a, f, b] of LAT) lat += b * 1e-6 * (m ? e : 1) * sin(d * D + m * M + a * A + f * F);
  const tilt = tiltAt(T), ra = Math.atan2(sin(lon) * cos(tilt) - Math.tan(lat * RAD) * sin(tilt), cos(lon)) / RAD, decl = Math.asin(sin(lat) * cos(tilt) + cos(lat) * sin(tilt) * sin(lon)) / RAD;
  const at = altAz(when, ra, decl), sun = sunAlong(T), apart = Math.acos(cos(lat) * cos(lon - sun)) / RAD;
  return {
    azimuth: at.azimuth,
    // It is close enough that it looks lower from up here than from the middle of the earth.
    altitude: at.altitude - (Math.asin(6378140 / far) / RAD) * cos(at.altitude),
    lit: (1 - cos(apart + 0.15 * sin(apart))) / 2,
    age: ((((lon - sun) % 360) + 360) % 360) / 360,
  };
}

/** What the phase is called. New, full and the quarters each last about a day. */
export function phaseName(age: number): string {
  const q = age * 4, near = Math.round(q);
  if (Math.abs(q - near) < 0.07) return ['New moon', 'First quarter', 'Full moon', 'Last quarter'][near % 4];
  return ['Waxing crescent', 'Waxing gibbous', 'Waning gibbous', 'Waning crescent'][Math.floor(q)];
}

/** The outline of the lit part, in a circle of radius 10 around 0,0, with north up. It grows from the right. */
export function phasePath(age: number): string {
  const c = Math.cos(age * Math.PI * 2), right = age < 0.5 ? 1 : 0;
  return `M0-10A10 10 0 0 ${right} 0 10A${Math.abs(c * 10).toFixed(2)} 10 0 0 ${(c > 0) === (right === 1) ? 0 : 1} 0-10Z`;
}
