// Without this, Array.isArray() turns a readonly list into one that may be changed (`any[]`).
interface ArrayConstructor {
  isArray<T>(value: readonly T[] | null | undefined): value is readonly T[];
}
