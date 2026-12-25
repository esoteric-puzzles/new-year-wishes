export const MODES = {
    ORACLE: 'Oracle' as const,
    MAX_FREI: 'MaxFrei' as const,
    HARRY_POTTER: 'HarryPotter' as const
};

export type WishMode = typeof MODES[keyof typeof MODES];

export const FOLDERS = {
    WISHES: 'wishes' as const,
    MAX_FREU: 'max-freu' as const,
    HARRY_POTTER: 'harry-potter' as const
};

export type WishFolder = typeof FOLDERS[keyof typeof FOLDERS];

/** Maps a wish mode to the asset folder that stores its images. */
export const MODE_FOLDERS: Record<WishMode, WishFolder> = {
    [MODES.ORACLE]: FOLDERS.WISHES,
    [MODES.MAX_FREI]: FOLDERS.MAX_FREU,
    [MODES.HARRY_POTTER]: FOLDERS.HARRY_POTTER
};

/** Sheets whose wishes are stored as a flat list (one wish per row). */
export const FLAT_WISH_SHEETS: WishMode[] = [MODES.MAX_FREI, MODES.HARRY_POTTER];

/**
 * Modes shown on the intro screen. Other modes remain fully available in code
 * and assets, they are simply hidden from users. Add them back to reveal.
 */
export const VISIBLE_MODES: WishMode[] = [MODES.HARRY_POTTER];

export const UI = {
    SHEET_NAME: 'UI',
    LOADING_ERROR: 'Error loading data.',
    RETRY: 'Retry',
    MODE_LABEL_FALLBACK: 'Предсказание'
};

export const ASSETS = {
    ORACLE_INTRO_IMG: 'assets/images/wishes/webp/11.webp',
    MAX_FREI_INTRO_IMG: 'assets/images/max-freu/webp/main.webp',
    HARRY_POTTER_INTRO_IMG: 'assets/images/harry-potter/webp/1.webp',
    BASE_PATH: 'assets/images/',
    FRAME: 'assets/images/frame/webp/frame.webp',
    FRAME_SNITCH: 'assets/images/frame/webp/snitch.webp',
    FRAME_STAR: 'assets/images/frame/webp/star-bottom.webp',
    TITLE: 'assets/images/title.webp',
    WISH_TITLE: 'assets/images/wish-title.webp',
    MODE_BUTTON: 'assets/images/button/ritual.webp',
    OPEN_BUTTON: 'assets/images/button/omut-button.webp'
};

import blurhashData from '../../assets/blurhash.json';

const blurhashes = blurhashData as Record<string, { hash: string } | undefined>;

export const BLURHASHES = {
    ORACLE_INTRO: blurhashes['11']?.hash ?? '',
    MAX_FREI_INTRO: blurhashes['max-freu/main']?.hash ?? '',
    HARRY_POTTER_INTRO: blurhashes['harry-potter/1']?.hash ?? ''
};

export const IFRAME_MESSAGES = {
    SCROLL_TO_TOP: 'scrollToTop',
    SET_WISH: 'setWish'
};

export const URL_PARAMS = {
    WISH: 'wish',
    IMG: 'img'
};

export const DOM_EVENTS = {
    MESSAGE: 'message' as const,
    RESIZE: 'resize' as const
};

export const IFRAME_TARGET_ORIGIN = '*';

export const ANIMATION_TIMINGS = {
    FADE_IN: '500ms ease-in',
    SLIDE_IN_UP: '600ms ease-out'
};

export const LOG_MESSAGES = {
    UI_DATA_LOAD_ERROR: 'Failed to load UI data',
    GENERATE_WISH_ERROR: '[WishService] Error generating wish',
    LOAD_SPECIFIC_WISH_ERROR: '[WishService] Error loading specific wish',
    MATH_RANDOM_FALLBACK: 'Fallback to Math.random()'
};
