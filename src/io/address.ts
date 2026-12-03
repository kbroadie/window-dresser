/** Starts the address of a file kept with the project. */
export const FILE = 'file:';
export const isFile = (model: string | undefined): model is string => !!model?.startsWith(FILE);
/** Share links and backups can name files, so only ones in the project itself are used. */
export const safeAsset = (s: string): boolean => /^file:[\w-]{1,120}$/.test(s);
