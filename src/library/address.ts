/** The free libraries the app loads files from, and what counts as one of their addresses. */

const HOSTS = [
  'https://dl.polyhaven.org/file/ph-assets/', 'https://cdn.polyhaven.com/asset_img/thumbs/', 'https://f003.backblazeb2.com/file/ambientCG-Web/',
  'https://acg-media.struffelproductions.com/file/ambientCG-Web/', 'https://cdn.3dassets.dev/assets/',
];
const OWN = /^library\/[\w./-]+$/;

/** Share links and backups can name files, so only ones from these libraries, this site or the project itself are used. */
export const safeAsset = (s: string): boolean => !s.includes('..') && (OWN.test(s) || /^file:[\w-]{1,120}$/.test(s) || HOSTS.some((h) => s.startsWith(h)));

/** Starts the address of a file kept with the project. */
export const FILE = 'file:';
export const isFile = (model: string | undefined): model is string => !!model?.startsWith(FILE);
