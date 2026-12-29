// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DavisonView from "@/components/views/DavisonView.svelte";
import { HouseSystem } from "@/lib/astrology/houses";

import { DAVISON } from "../../fixtures/chart";

describe("DavisonView", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("draws one wheel, with its positions and aspects", () => {
    render(DavisonView, { davison: DAVISON });

    expect(screen.getByRole("heading", { name: "Davison chart" })).toBeTruthy();
    expect(
      screen.getByRole("img", { name: "Davison chart wheel" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Davison positions" }),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Aspects" })).toBeTruthy();
  });

  it("says when and where it's cast", () => {
    render(DavisonView, { davison: DAVISON });

    expect(
      screen.getByText(
        /halfway between your birthplaces: 1 January 2000 at 12:00 UTC, at 51\.51° N, 0\.13° W\./,
      ),
    ).toBeTruthy();
  });

  it("says when its houses fell back near the pole", () => {
    const { chart } = DAVISON;
    const davison = {
      ...DAVISON,
      chart: {
        ...chart,
        details: { ...chart.details, houseSystem: HouseSystem.Placidus },
        houses: { ...chart.houses!, houseSystem: HouseSystem.Porphyry },
      },
    };

    render(DavisonView, { davison });

    expect(screen.getByText(/so the Davison chart uses Porphyry/)).toBeTruthy();
  });

  it("says why it has no houses without both birth times", () => {
    render(DavisonView, {
      davison: { ...DAVISON, chart: { ...DAVISON.chart, houses: undefined } },
    });

    expect(screen.getByText(/needs both birth times/)).toBeTruthy();
  });

  it("shares a link that reopens the Davison chart", async () => {
    render(DavisonView, { davison: DAVISON });

    await fireEvent.click(screen.getByRole("button", { name: "Copy link" }));

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining("&comparison=davison"),
    );
  });
});
