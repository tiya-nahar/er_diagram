/** Choices for a relationship's type, worded with the names of its two sides. */
export const relationshipTypes = (first: string, second: string) => [
  { value: '1:1', label: `1:1 · One ${first} ↔ one ${second}` },
  { value: '1:N', label: `1:N · One ${first} ↔ many ${second}` },
  { value: 'N:1', label: `N:1 · Many ${first} ↔ one ${second}` },
  { value: 'N:N', label: `M:N · Many ${first} ↔ many ${second}` },
];
