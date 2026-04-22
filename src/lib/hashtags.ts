export function parseHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]+/g) || [];
  const normalized = matches
    .map((t) => t.slice(1).toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(normalized));
}
