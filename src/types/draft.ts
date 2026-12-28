/**
 * An entry that is not in its list yet, or a copy of one: it may be changed freely.
 * Entries that are in a list have readonly fields and are changed by the store in `src/store/domain/`.
 */
export type Draft<T> = { -readonly [K in keyof T]: T[K] };
