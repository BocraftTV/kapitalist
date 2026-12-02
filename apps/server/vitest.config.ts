import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { conditions: ["kapitalist-source"] },
  ssr: { resolve: { conditions: ["kapitalist-source"] } },
  test: { include: ["src/**/*.test.ts"], server: { deps: { inline: [/@kapitalist\//] } } },
});
