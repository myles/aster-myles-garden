// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ChartView from "@/components/views/ChartView.svelte";
import { AspectType } from "@/lib/astrology/aspects";
import { Body } from "@/lib/astrology/bodies";

import { CHART, CHART_WITHOUT_TIME, POLAR_CHART } from "../../fixtures/chart";

const MOON = {
  body: Body.Moon,
  longitude: 280 + 124,
  latitude: 0,
  speed: 13,
  house: 2,
  isRetrograde: false,
};

const FALLBACK_NOTE =
  /Placidus houses can't be cast this close to the pole, so these are Porphyry houses/;

const square = (first: Body) => ({
  first,
  second: Body.Saturn,
  type: AspectType.Square,
  orbDegrees: 0,
});

describe("ChartView", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("names the house system it was asked for", () => {
    render(ChartView, { chart: CHART });

    expect(screen.getByText(/· Equal$/)).toBeTruthy();
    expect(screen.queryByText(FALLBACK_NOTE)).toBeNull();
  });

  it("names the house system a polar chart fell back to", () => {
    render(ChartView, { chart: POLAR_CHART });

    expect(screen.getByText(/· Porphyry$/)).toBeTruthy();
    expect(screen.queryByText(/· Placidus$/)).toBeNull();
    expect(screen.getByText(FALLBACK_NOTE)).toBeTruthy();
  });

  it("names the Moon phase at birth", () => {
    render(ChartView, {
      chart: { ...CHART, bodies: [...CHART.bodies, MOON] },
    });

    expect(
      screen.getByText("Moon phase at birth: Waxing gibbous, 78% lit."),
    ).toBeTruthy();
  });

  it("calls the Moon phase approximate without a birth time", () => {
    render(ChartView, {
      chart: {
        ...CHART_WITHOUT_TIME,
        bodies: [...CHART_WITHOUT_TIME.bodies, { ...MOON, house: undefined }],
      },
    });

    expect(screen.getByText(/about 78% lit/)).toBeTruthy();
  });

  it("leaves the Moon phase out of a chart without the Moon", () => {
    render(ChartView, { chart: CHART });

    expect(screen.queryByText(/Moon phase at birth/)).toBeNull();
  });

  it("shows each planet's dignity and the chart ruler", () => {
    render(ChartView, { chart: CHART });

    const table = screen
      .getByRole("columnheader", { name: "Dignity" })
      .closest("table")!;
    const mars = within(table).getByText(/Mars$/);
    expect(mars.closest("tr")?.textContent).toMatch(/Fall/);
    expect(
      screen.getByText(/Chart ruler: .* Mars, ruler of Aries rising\./),
    ).toBeTruthy();
  });

  it("leaves out the chart ruler without a birth time", () => {
    render(ChartView, { chart: CHART_WITHOUT_TIME });

    expect(screen.queryByText(/Chart ruler/)).toBeNull();
  });

  it("lists aspect patterns and picks one out on the wheel", async () => {
    const saturn = {
      body: Body.Saturn,
      longitude: 10,
      latitude: 0,
      speed: 0.1,
      house: 1,
      isRetrograde: false,
    };
    const { container } = render(ChartView, {
      chart: {
        ...CHART,
        bodies: [...CHART.bodies, saturn],
        aspects: [...CHART.aspects, square(Body.Sun), square(Body.Mars)],
      },
    });

    const button = screen.getByRole("button", { name: "T-square" });
    expect(
      screen.getByText("Sun opposite Mars, both square Saturn"),
    ).toBeTruthy();

    await fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(
      container.querySelectorAll(".wheel-aspect--highlighted"),
    ).toHaveLength(3);

    await fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(
      container.querySelectorAll(".wheel-aspect--highlighted"),
    ).toHaveLength(0);
  });

  it("says when there are no aspect patterns", () => {
    render(ChartView, { chart: CHART });

    expect(
      screen.getByText("No aspect patterns among these aspects."),
    ).toBeTruthy();
  });

  it("says when Chiron was asked for but couldn't be placed", () => {
    render(ChartView, {
      chart: { ...CHART, details: { ...CHART.details, includeChiron: true } },
    });

    expect(
      screen.getByText(/Chiron can only be placed for births from 1800/),
    ).toBeTruthy();
  });
});
