// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ChartDownloads from "@/components/chart/ChartDownloads.svelte";
import ChartView from "@/components/views/ChartView.svelte";
import {
  ExportFormat,
  exportTables,
  exportTransitCalendar,
  exportWheel,
  SubjectKind,
  WheelTheme,
} from "@/lib/downloads/export";

import { CHART, TRANSITS } from "../../fixtures/chart";

vi.mock("@/lib/downloads/export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/downloads/export")>()),
  exportWheel: vi.fn(),
  exportTables: vi.fn(),
  exportTransitCalendar: vi.fn(),
}));

function press(name: string): Promise<boolean> {
  return fireEvent.click(screen.getByRole("button", { name }));
}

describe("ChartDownloads", () => {
  beforeEach(() => {
    vi.mocked(exportWheel).mockReset().mockResolvedValue();
    vi.mocked(exportTables).mockReset();
  });

  it.each([
    ["Download wheel as SVG", ExportFormat.Svg],
    ["Download wheel as PNG", ExportFormat.Png],
  ])("exports the drawn wheel on %s", async (name, format) => {
    render(ChartView, { chart: CHART });

    await press(name);

    const wheel = document.querySelector("svg.wheel");
    expect(exportWheel).toHaveBeenCalledWith(
      wheel,
      { kind: SubjectKind.Chart, chart: CHART },
      format,
      WheelTheme.Light,
    );
  });

  it("downloads the wheel in the colours chosen", async () => {
    render(ChartView, { chart: CHART });

    await fireEvent.change(
      screen.getByRole("combobox", { name: "Wheel colours" }),
      { target: { value: WheelTheme.Dark } },
    );
    await press("Download wheel as PNG");

    expect(exportWheel).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      ExportFormat.Png,
      WheelTheme.Dark,
    );
  });

  it("starts on the page's theme", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    try {
      render(ChartView, { chart: CHART });

      expect(
        (
          screen.getByRole("combobox", {
            name: "Wheel colours",
          }) as HTMLSelectElement
        ).value,
      ).toBe(WheelTheme.Dark);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("exports the tables as CSV", async () => {
    render(ChartView, { chart: CHART });

    await press("Download tables as CSV");

    expect(exportTables).toHaveBeenCalledWith({
      kind: SubjectKind.Chart,
      chart: CHART,
    });
  });

  it("groups the buttons by what they save", () => {
    render(ChartView, { chart: CHART });

    expect(screen.getByRole("group", { name: "Wheel" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Tables" })).toBeTruthy();
  });

  it("offers no calendar for anything but transits", () => {
    render(ChartView, { chart: CHART });

    expect(screen.queryByRole("group", { name: "Exact dates" })).toBeNull();
  });

  it("downloads exact transits as a calendar, on the visitor's days", async () => {
    render(ChartDownloads, {
      subject: { kind: SubjectKind.Transits, transits: TRANSITS },
      timeZone: "America/Toronto",
    });

    expect(screen.getByRole("group", { name: "Exact dates" })).toBeTruthy();
    await press("Download exact transits as a calendar file");

    expect(exportTransitCalendar).toHaveBeenCalledWith(
      TRANSITS,
      "America/Toronto",
    );
    expect(screen.getByText(/no birth details in it/)).toBeTruthy();
  });

  it("disables the calendar when no transit is exact", () => {
    const transits = {
      ...TRANSITS,
      aspects: TRANSITS.aspects.map((aspect) => ({
        ...aspect,
        timing: { ...aspect.timing, exact: [] },
      })),
    };
    render(ChartDownloads, {
      subject: { kind: SubjectKind.Transits, transits },
      timeZone: "America/Toronto",
    });

    expect(
      screen
        .getByRole("button", {
          name: "Download exact transits as a calendar file",
        })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByText(/nothing to add to a calendar/)).toBeTruthy();
  });

  it("disables the buttons while an export runs", async () => {
    let finish!: () => void;
    vi.mocked(exportWheel).mockReturnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    render(ChartView, { chart: CHART });

    await press("Download wheel as PNG");

    const csv = screen.getByRole("button", { name: "Download tables as CSV" });
    expect(csv.hasAttribute("disabled")).toBe(true);

    finish();
    await vi.waitFor(() => expect(csv.hasAttribute("disabled")).toBe(false));
  });

  it("explains a failed export", async () => {
    vi.mocked(exportWheel).mockRejectedValue(new Error("No canvas."));
    render(ChartView, { chart: CHART });

    await press("Download wheel as PNG");

    await vi.waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Couldn't export the chart: No canvas.",
      ),
    );
  });

  it("refuses to export a wheel that isn't drawn", async () => {
    render(ChartDownloads, {
      subject: { kind: SubjectKind.Chart, chart: CHART },
    });

    await press("Download wheel as SVG");

    expect(exportWheel).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "The wheel hasn't been drawn yet.",
      ),
    );
  });

  it("keeps the error hidden until something fails", () => {
    render(ChartView, { chart: CHART });

    expect(screen.queryByRole("alert")).toBeNull();
  });
});
