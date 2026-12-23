/** Counts what is mounted under an id, since Paseo can mount the same control twice. */
export interface Presence {
  has(id: string): boolean;
  enter(id: string): () => void;
}

export function createPresence(): Presence {
  const counts = new Map<string, number>();
  const add = (id: string, change: number) => void counts.set(id, (counts.get(id) ?? 0) + change);
  return {
    has: (id) => (counts.get(id) ?? 0) > 0,
    enter(id) {
      add(id, 1);
      return () => {
        add(id, -1);
        if (counts.get(id) === 0) counts.delete(id);
      };
    },
  };
}
