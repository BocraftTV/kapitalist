// Presentation of boards: which CSS variable colors a property group. Colors live in `styles/colors.css`.
export const groupColors: Record<string, Record<string, string>> = {
  testbrett: {
    "gruppe-1": "var(--group-1)",
    "gruppe-2": "var(--group-2)",
    "gruppe-3": "var(--group-3)",
    "gruppe-4": "var(--group-4)",
  },
  testhafen: { "gruppe-a": "var(--group-1)" },
  // Own order: neighbouring groups get clearly different tones.
  lindenhafen: {
    altstadt: "var(--group-5)",
    hafenviertel: "var(--group-4)",
    gartenstadt: "var(--group-8)",
    universitaetsviertel: "var(--group-2)",
    messeviertel: "var(--group-7)",
    bergviertel: "var(--group-3)",
    bankenviertel: "var(--group-1)",
    villenviertel: "var(--group-6)",
  },
};

export function groupColor(boardId: string, groupId: string): string | undefined {
  return groupColors[boardId]?.[groupId];
}
