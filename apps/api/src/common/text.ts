/** Escapes user text so it is matched literally inside a MongoDB `$regex`. */
export function containsText(search: string): { $regex: string; $options: 'i' } {
  return {
    $regex: search.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    $options: 'i',
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
