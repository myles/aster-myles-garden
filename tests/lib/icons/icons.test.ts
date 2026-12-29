import { describe, expect, it } from "vitest";

import { ICONS } from "@/lib/icons/icons";

describe("ICONS", () => {
  it("gives every icon a view box and one path", () => {
    for (const [name, icon] of Object.entries(ICONS)) {
      const [, , width, height] = icon.viewBox;

      expect(width, name).toBeGreaterThan(0);
      expect(height, name).toBeGreaterThan(0);
      expect(icon.path, name).toMatch(/^M[-\d.]/);
    }
  });
});
