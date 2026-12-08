/** Starts the address of a file kept with the project. */
export const FILE = 'file:';
export const isFile = (model: string | undefined): model is string => !!model?.startsWith(FILE);
/** Share links and backups can name files, so only ones in the project itself are used. */
export const safeAsset = (s: string): boolean => /^file:[\w-]{1,120}$/.test(s);
/** A texture that comes with the app, made from your photos of the house and of panels in stores. */
export const ownSurface = (s: string): boolean => /^surfaces\/[\w-]{1,80}\.webp$/.test(s);
