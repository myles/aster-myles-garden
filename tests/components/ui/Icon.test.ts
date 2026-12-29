// @vitest-environment jsdom

import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";

import Icon from "@/components/ui/Icon.svelte";
import { ICONS } from "@/lib/icons/icons";

describe("Icon", () => {
  it("draws the icon's path in its own view box", () => {
    const { container } = render(Icon, { name: "download" });
    const svg = container.querySelector("svg");

    expect(svg?.getAttribute("viewBox")).toBe(ICONS.download.viewBox.join(" "));
    expect(svg?.querySelector("path")?.getAttribute("d")).toBe(
      ICONS.download.path,
    );
  });

  it("hides itself from screen readers, which read the label beside it", () => {
    const { container } = render(Icon, { name: "link" });

    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("mirrors itself when asked", () => {
    const { container } = render(Icon, { name: "arrow-left", flip: true });

    expect(container.querySelector("svg")?.classList).toContain("-scale-x-100");
  });
});
