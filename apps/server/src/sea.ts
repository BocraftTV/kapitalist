/** The only module that touches `node:sea`. Returns null outside a single executable. */
export interface SeaRuntime {
  getAsset(key: string): ArrayBuffer;
}

export function seaRuntime(): SeaRuntime | null {
  const sea = process.getBuiltinModule("node:sea");
  if (!sea.isSea()) return null;
  return { getAsset: (key) => sea.getAsset(key) };
}
