// Presentation of boards: which CSS variable colors a property group. Colors live in `styles/colors.css`.
export const groupColors: Record<string, Record<string, string>> = {
  testbrett: {
    "gruppe-1": "var(--group-1)",
    "gruppe-2": "var(--group-2)",
    "gruppe-3": "var(--group-3)",
    "gruppe-4": "var(--group-4)",
  },
  lindenhafen: {
    altstadt: "var(--group-1)",
    hafenviertel: "var(--group-2)",
    gartenstadt: "var(--group-3)",
    universitaetsviertel: "var(--group-4)",
    messeviertel: "var(--group-5)",
    bergviertel: "var(--group-6)",
    bankenviertel: "var(--group-7)",
    villenviertel: "var(--group-8)",
  },
};

export function groupColor(boardId: string, groupId: string): string | undefined {
  return groupColors[boardId]?.[groupId];
}
