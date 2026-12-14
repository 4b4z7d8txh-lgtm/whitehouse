/** Touch-first devices (phones, tablets) get lighter defaults. */
export const IS_TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** Small touch screens — phones. */
export const IS_PHONE = IS_TOUCH && Math.min(screen.width, screen.height) < 700;

/** Use the lighter render path at Balanced quality. */
export const LITE = IS_TOUCH;
