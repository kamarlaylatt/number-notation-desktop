/** Duration of the bottom-sheet close animation; keep in sync with the
 *  `duration-[…]` classes on the chord picker sheet. */
export const PANEL_CLOSE_ANIMATION_MS = 180;

export const DEFAULT_TEMPO = 120;
export const TEMPO_MIN = 20;
export const TEMPO_MAX = 400;

export const MAX_TITLE_LENGTH = 200;

export const MAX_STYLE_LENGTH = 60;

export const MAX_LYRIC_LINE_LENGTH = 500;

export const MAX_QUALITY_LENGTH = 16;

/** Upper bound for song files we attempt to parse; real songs are a few KB. */
export const MAX_SONG_FILE_BYTES = 1_000_000;

/** Pixels a pointer must travel before a drag starts (lets clicks through). */
export const DRAG_ACTIVATION_DISTANCE = 5;
