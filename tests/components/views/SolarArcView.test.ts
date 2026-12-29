// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SolarArcView from "@/components/views/SolarArcView.svelte";

import { SOLAR_ARC } from "../../fixtures/chart";

describe("SolarArcView", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says the date and the arc", () => {
    render(SolarArcView, { solarArc: SOLAR_ARC });

    expect(
      screen.getByText(/Directed to 14 November 2026 · arc of 30° 30′/),
    ).toBeTruthy();
  });

  it("draws a bi-wheel with the directed bodies outside", () => {
    const { container } = render(SolarArcView, { solarArc: SOLAR_ARC });

    expect(screen.getByRole("img", { name: "Solar arc wheel" })).toBeTruthy();
    expect(container.querySelectorAll(".wheel-body--outer")).toHaveLength(2);
  });

  it("gives the directed angles", () => {
    render(SolarArcView, { solarArc: SOLAR_ARC });

    expect(
      screen.getByText(
        "Directed ascendant: 0° 30′ Taurus · Directed midheaven: 0° 30′ Aquarius",
      ),
    ).toBeTruthy();
  });

  it("lists directions, directed body first", () => {
    render(SolarArcView, { solarArc: SOLAR_ARC });

    const table = screen
      .getByRole("heading", { name: "Directions to your chart" })
      .parentElement!.querySelector("table")!;
    const [, row] = within(table).getAllByRole("row");
    expect(row.textContent).toMatch(/Sun.*Quincunx.*Mars/);
  });

  it("shares a link to these directions", async () => {
    render(SolarArcView, { solarArc: SOLAR_ARC });

    await fireEvent.click(screen.getByRole("button", { name: "Copy link" }));

    expect(
      screen.getByLabelText<HTMLInputElement>("Share link").value,
    ).toContain("&solarArc=2026-11-14");
  });
});
