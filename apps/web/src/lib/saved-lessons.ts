const PREFIX = 'eta_offline_materials_';

/** Earlier versions kept lessons in the browser. Signing out still removes them from shared computers. */
export function clearSavedLessons(): void {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage is blocked, so nothing was saved either
  }
}
