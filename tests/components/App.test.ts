// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "@/components/App.svelte";
import {
  AspectSet,
  DEFAULT_ASPECT_SETTINGS,
  OrbSize,
} from "@/lib/astrology/aspects";
import { Ayanamsa } from "@/lib/astrology/ayanamsa";
import { HouseSystem } from "@/lib/astrology/houses";
import { createChart, loadChartEngine } from "@/lib/charts/chart";
import { createComposite } from "@/lib/charts/composite";
import { createDavison } from "@/lib/charts/davison";
import { createLunarReturn } from "@/lib/charts/lunar-return";
import { createProgressions } from "@/lib/charts/progressions";
import {
  createSolarReturn,
  findCurrentReturnYear,
} from "@/lib/charts/solar-return";
import { createTransits } from "@/lib/charts/transits";
import { loadPlaceIndex } from "@/lib/places";
import {
  PREFERENCES_KEY,
  readPreferences,
  writePreferences,
} from "@/lib/storage/preferences";
import { addSavedChart, readSavedCharts } from "@/lib/storage/saved-charts";
import { toLocal, toUtc } from "@/lib/time";

import {
  CHART,
  CHART_WITHOUT_TIME,
  COMPOSITE,
  DAVISON,
  LUNAR_RETURN,
  PROGRESSIONS,
  SOLAR_RETURN,
  TRANSITS,
} from "../fixtures/chart";
import { PLACE_INDEX } from "../fixtures/places";

vi.mock("@/lib/charts/chart", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/charts/chart")>()),
  createChart: vi.fn(),
  loadChartEngine: vi.fn(),
}));

// A zone far from UTC, so reading the clock in the wrong zone shows up.
const VISITOR_TIME_ZONE = "Asia/Tokyo";

vi.mock("@/lib/time", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/time")>()),
  getLocalTimeZone: () => VISITOR_TIME_ZONE,
}));

// The real one needs the WASM engine, which these tests never load.
vi.mock("@/lib/charts/transits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/charts/transits")>()),
  createTransits: vi.fn(),
}));

vi.mock("@/lib/charts/progressions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/charts/progressions")>()),
  createProgressions: vi.fn(),
}));

vi.mock("@/lib/charts/composite", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/charts/composite")>()),
  createComposite: vi.fn(),
}));

vi.mock("@/lib/charts/davison", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/charts/davison")>()),
  createDavison: vi.fn(),
}));

vi.mock("@/lib/charts/solar-return", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/charts/solar-return")>()),
  createSolarReturn: vi.fn(),
  findCurrentReturnYear: vi.fn(),
}));

vi.mock("@/lib/charts/lunar-return", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/charts/lunar-return")>()),
  createLunarReturn: vi.fn(),
}));

vi.mock("@/lib/places", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/places")>()),
  loadPlaceIndex: vi.fn(),
  // Only the whole index is mocked, so the top one never arrives first.
  loadTopPlaceIndex: vi.fn(() => Promise.reject(new Error("Not mocked"))),
}));

/**
 * jsdom has no layout, so it has no matchMedia either. A narrow layout
 * stacks the result below the forms, as on a phone.
 */
function stubLayout(isNarrow: boolean): void {
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: isNarrow }) as unknown as typeof matchMedia;
}

function wasScrolledTo(element: Element): boolean {
  return vi
    .mocked(Element.prototype.scrollIntoView)
    .mock.contexts.includes(element);
}

// Saved charts live in localStorage, which jsdom keeps between tests.
beforeEach(() => {
  localStorage.clear();
  stubLayout(false);
});

async function fillDateTime(): Promise<void> {
  await fireEvent.input(screen.getByLabelText("Date"), {
    target: { value: "2000-01-01" },
  });
  await fireEvent.input(screen.getByLabelText("Time"), {
    target: { value: "12:00" },
  });
}

async function choosePlace(): Promise<void> {
  const input = screen.getByLabelText("Place");
  await fireEvent.focus(input);
  await vi.waitFor(() =>
    expect(screen.queryByText("Loading places…")).toBeNull(),
  );
  await fireEvent.input(input, { target: { value: "london, england" } });
  await fireEvent.keyDown(input, { key: "Enter" });
}

const OUT_OF_RANGE_TEXT = /about 3000 BCE to 3000 CE/;

function submit(): Promise<boolean> {
  return fireEvent.click(screen.getByRole("button", { name: "Draw chart" }));
}

describe("App", () => {
  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("enables the birth controls after hydration", () => {
    render(App);

    const form = screen.getByRole("form", { name: "Your birth details" });
    expect(form.querySelector("fieldset")?.disabled).toBe(false);
    expect(screen.getByLabelText("Date").matches(":disabled")).toBe(false);
    expect(
      screen.getByRole("button", { name: "Draw chart" }).matches(":disabled"),
    ).toBe(false);
  });

  it("asks for a date and time first", async () => {
    render(App);

    await submit();

    expect(screen.getByRole("alert").textContent).toContain(
      "Enter both a date and a time.",
    );
    expect(createChart).not.toHaveBeenCalled();
  });

  it("asks for a place from the list", async () => {
    render(App);

    await fillDateTime();
    await submit();

    expect(screen.getByRole("alert").textContent).toContain(
      "Choose a place from the list, or enter its coordinates.",
    );
  });

  it("draws the chart, wheel and tables", async () => {
    render(App);

    await fillDateTime();
    await choosePlace();
    await submit();

    expect(
      await screen.findByRole("heading", { name: CHART_HEADING }),
    ).toBeTruthy();
    expect(createChart).toHaveBeenCalledWith({
      date: { year: 2000, month: 1, day: 1 },
      time: { hour: 12, minute: 0 },
      place: expect.objectContaining({ name: "London", region: "England" }),
      houseSystem: HouseSystem.Placidus,
      aspectSettings: DEFAULT_ASPECT_SETTINGS,
    });
    expect(screen.getByRole("img", { name: "Natal chart wheel" })).toBeTruthy();
    expect(screen.getByText("Opposition", { exact: false })).toBeTruthy();
  });

  it("asks for a time, or for the box to be ticked", async () => {
    render(App);

    await fireEvent.input(screen.getByLabelText("Date"), {
      target: { value: "2000-01-01" },
    });
    await submit();

    expect(screen.getByRole("alert").textContent).toContain(
      "Enter a time, or tick “I don't know the time”.",
    );
  });

  it("draws a chart without a birth time", async () => {
    vi.mocked(createChart).mockReturnValue(CHART_WITHOUT_TIME);
    render(App);

    await fireEvent.input(screen.getByLabelText("Date"), {
      target: { value: "2000-01-01" },
    });
    await fireEvent.click(screen.getByLabelText("I don't know the time"));
    await choosePlace();
    await submit();

    expect(createChart).toHaveBeenCalledWith(
      expect.objectContaining({
        date: { year: 2000, month: 1, day: 1 },
        time: undefined,
      }),
    );
    expect(await screen.findByText(/this chart is cast for noon/)).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "House" })).toBeNull();
    expect(screen.queryByText("Ascendant")).toBeNull();
    expect(screen.getByText("10° 00′ Cancer ℞ (may be Leo)")).toBeTruthy();
  });

  it("disables the time and house system without a birth time", async () => {
    render(App);

    await fireEvent.click(screen.getByLabelText("I don't know the time"));

    expect(screen.getByLabelText<HTMLInputElement>("Time").disabled).toBe(true);
    expect(
      screen.getByLabelText<HTMLSelectElement>("House system").disabled,
    ).toBe(true);
  });

  it("redraws when the house system changes", async () => {
    render(App);

    await fillDateTime();
    await choosePlace();
    await submit();
    await screen.findByRole("heading", { name: CHART_HEADING });

    await fireEvent.change(screen.getByLabelText("House system"), {
      target: { value: HouseSystem.Koch },
    });

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenLastCalledWith(
        expect.objectContaining({ houseSystem: HouseSystem.Koch }),
      ),
    );
  });

  it("redraws when the aspect settings change", async () => {
    render(App);

    await fillDateTime();
    await choosePlace();
    await submit();
    await screen.findByRole("heading", { name: CHART_HEADING });

    await fireEvent.change(screen.getByLabelText("Aspects"), {
      target: { value: AspectSet.All },
    });
    await fireEvent.change(screen.getByLabelText("Orbs"), {
      target: { value: OrbSize.Tight },
    });

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenLastCalledWith(
        expect.objectContaining({
          aspectSettings: { aspectSet: AspectSet.All, orbSize: OrbSize.Tight },
        }),
      ),
    );
  });

  it("redraws in the sidereal zodiac when it's chosen", async () => {
    render(App);

    await fillDateTime();
    await choosePlace();
    await submit();
    await screen.findByRole("heading", { name: CHART_HEADING });

    await fireEvent.change(screen.getByLabelText("Zodiac"), {
      target: { value: Ayanamsa.FaganBradley },
    });

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenLastCalledWith(
        expect.objectContaining({ ayanamsa: Ayanamsa.FaganBradley }),
      ),
    );

    await fireEvent.change(screen.getByLabelText("Zodiac"), {
      target: { value: "tropical" },
    });

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenLastCalledWith(
        expect.objectContaining({ ayanamsa: undefined }),
      ),
    );
  });

  it("reports a calculator that fails to load", async () => {
    vi.mocked(loadChartEngine).mockRejectedValue(new Error("No WASM"));
    render(App);

    await fireEvent.focusIn(screen.getByLabelText("Date"));

    await vi.waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Couldn't load the calculator: No WASM",
      ),
    );
  });
});

const CHART_HEADING = "London, England, United Kingdom";

function selectValue(label: string): string {
  return screen.getByLabelText<HTMLSelectElement>(label).value;
}

describe("App remembering chart settings", () => {
  const SAVED = {
    houseSystem: HouseSystem.WholeSign,
    aspectSettings: { aspectSet: AspectSet.All, orbSize: OrbSize.Tight },
  };

  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("remembers changes for the next visit", async () => {
    const { unmount } = render(App);

    await fireEvent.change(screen.getByLabelText("House system"), {
      target: { value: HouseSystem.Koch },
    });
    await fireEvent.change(screen.getByLabelText("Aspects"), {
      target: { value: AspectSet.All },
    });
    await fireEvent.change(screen.getByLabelText("Orbs"), {
      target: { value: OrbSize.Wide },
    });
    await fireEvent.change(screen.getByLabelText("Zodiac"), {
      target: { value: Ayanamsa.Raman },
    });
    unmount();
    render(App);

    expect(selectValue("House system")).toBe(HouseSystem.Koch);
    expect(selectValue("Aspects")).toBe(AspectSet.All);
    expect(selectValue("Orbs")).toBe(OrbSize.Wide);
    expect(selectValue("Zodiac")).toBe(Ayanamsa.Raman);
  });

  it("draws with the remembered settings", async () => {
    writePreferences(localStorage, SAVED);
    render(App);

    await fillDateTime();
    await choosePlace();
    await submit();

    expect(createChart).toHaveBeenLastCalledWith(
      expect.objectContaining(SAVED),
    );
  });

  it("lets a share link's settings win, without forgetting yours", async () => {
    writePreferences(localStorage, SAVED);
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=6058560&house=koch",
    );
    render(App);

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenCalledWith(
        expect.objectContaining({
          houseSystem: HouseSystem.Koch,
          aspectSettings: DEFAULT_ASPECT_SETTINGS,
        }),
      ),
    );
    expect(readPreferences(localStorage)).toEqual(SAVED);
  });

  it("falls back to the defaults when they're damaged, and says so", () => {
    localStorage.setItem(PREFERENCES_KEY, "{");
    render(App);

    expect(selectValue("House system")).toBe(HouseSystem.Placidus);
    expect(
      screen.getByText(
        "Couldn't read your saved settings, so the defaults are in use: " +
          "Your saved chart settings are damaged.",
      ),
    ).toBeTruthy();
  });
});

describe("App opened from a share link", () => {
  const SHARE_HASH = "#date=2000-01-01&time=12:00&place=6058560&house=koch";

  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("fills in the form and draws the chart", async () => {
    openLink(SHARE_HASH);

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenCalledWith({
        date: { year: 2000, month: 1, day: 1 },
        time: { hour: 12, minute: 0 },
        place: expect.objectContaining({ id: 6058560, region: "Ontario" }),
        houseSystem: HouseSystem.Koch,
        aspectSettings: DEFAULT_ASPECT_SETTINGS,
      }),
    );
    expect(screen.getByLabelText<HTMLInputElement>("Date").value).toBe(
      "2000-01-01",
    );
    expect(screen.getByLabelText<HTMLInputElement>("Time").value).toBe("12:00");
    expect(screen.getByLabelText<HTMLInputElement>("Place").value).toBe(
      "London, Ontario, Canada",
    );
    expect(screen.getByLabelText<HTMLSelectElement>("House system").value).toBe(
      HouseSystem.Koch,
    );
  });

  it("takes the link's aspect settings", async () => {
    openLink(`${SHARE_HASH}&aspects=all&orbs=wide`);

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenCalledWith(
        expect.objectContaining({
          aspectSettings: { aspectSet: AspectSet.All, orbSize: OrbSize.Wide },
        }),
      ),
    );
    expect(screen.getByLabelText<HTMLSelectElement>("Aspects").value).toBe(
      AspectSet.All,
    );
    expect(screen.getByLabelText<HTMLSelectElement>("Orbs").value).toBe(
      OrbSize.Wide,
    );
  });

  it("takes the link's zodiac", async () => {
    openLink(`${SHARE_HASH}&ayanamsa=lahiri`);

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenCalledWith(
        expect.objectContaining({ ayanamsa: Ayanamsa.Lahiri }),
      ),
    );
    expect(screen.getByLabelText<HTMLSelectElement>("Zodiac").value).toBe(
      Ayanamsa.Lahiri,
    );
  });

  it("follows a share link opened on the same page", async () => {
    openLink("");

    window.location.hash = SHARE_HASH;

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenCalledWith(
        expect.objectContaining({ houseSystem: HouseSystem.Koch }),
      ),
    );
  });

  it("opens a link without a birth time", async () => {
    openLink("#date=2000-01-01&time=unknown&place=6058560");

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenCalledWith(
        expect.objectContaining({ time: undefined }),
      ),
    );
    expect(
      screen.getByLabelText<HTMLInputElement>("I don't know the time").checked,
    ).toBe(true);
  });

  it("does nothing without a share link", async () => {
    openLink("");

    await Promise.resolve();

    expect(loadPlaceIndex).not.toHaveBeenCalled();
    expect(createChart).not.toHaveBeenCalled();
  });

  it("explains a damaged link", () => {
    openLink("#date=2000-01-01&time=noon&place=6058560");

    expect(screen.getByRole("alert").textContent).toContain(
      "Couldn't open the shared link: Invalid time",
    );
    expect(createChart).not.toHaveBeenCalled();
  });

  it("explains a place that isn't in the index", async () => {
    openLink("#date=2000-01-01&time=12:00&place=1");

    await vi.waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Couldn't open the shared link: No place has the ID 1.",
      ),
    );
    expect(createChart).not.toHaveBeenCalled();
  });
});

describe("App comparing two charts", () => {
  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(createComposite).mockReset().mockReturnValue(COMPOSITE);
    vi.mocked(createDavison).mockReset().mockReturnValue(DAVISON);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("offers a comparison only once your chart is drawn", async () => {
    render(App);

    expect(compare()).toBeNull();

    await drawYourChart();

    expect(compare()).toBeTruthy();
  });

  it("opens their form below yours, ready to type", async () => {
    render(App);
    await drawYourChart();

    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );

    expect(theirForm()).toBeTruthy();
    await vi.waitFor(() =>
      expect(document.activeElement?.id).toBe("compare-date"),
    );
  });

  it("brings the comparison into view on a narrow layout", async () => {
    render(App);
    await drawYourChart();
    stubLayout(true);
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );

    await fillTheirForm();
    await pressCompare();

    const heading = await screen.findByRole("heading", {
      name: "Chart comparison",
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(heading));
    expect(wasScrolledTo(heading)).toBe(true);
  });

  it("draws the comparison with your house system", async () => {
    render(App);
    await drawYourChart();
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );

    await fillTheirForm();
    await pressCompare();

    expect(
      await screen.findByRole("heading", { name: "Chart comparison" }),
    ).toBeTruthy();
    expect(createChart).toHaveBeenLastCalledWith({
      date: { year: 1990, month: 5, day: 15 },
      time: { hour: 14, minute: 30 },
      place: expect.objectContaining({ name: "Toronto" }),
      houseSystem: HouseSystem.Placidus,
      aspectSettings: DEFAULT_ASPECT_SETTINGS,
    });
    expect(
      screen.getByRole("img", { name: "Chart comparison wheel" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Aspects between you" }),
    ).toBeTruthy();
  });

  it("explains a problem in their form beside it", async () => {
    render(App);
    await drawYourChart();
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );

    await pressCompare();

    expect(within(theirForm()).getByRole("alert").textContent).toContain(
      "Enter both a date and a time.",
    );
  });

  it("goes back to your chart when you stop comparing", async () => {
    render(App);
    await drawYourChart();
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );
    await fillTheirForm();
    await pressCompare();
    await screen.findByRole("heading", { name: "Chart comparison" });

    await fireEvent.click(
      screen.getByRole("button", { name: "Stop comparing" }),
    );

    expect(
      screen.queryByRole("form", { name: "Their birth details" }),
    ).toBeNull();
    expect(screen.getByRole("heading", { name: CHART_HEADING })).toBeTruthy();
  });

  it("redraws both charts when the house system changes", async () => {
    render(App);
    await drawYourChart();
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );
    await fillTheirForm();
    await pressCompare();
    await screen.findByRole("heading", { name: "Chart comparison" });
    vi.mocked(createChart).mockClear();

    await fireEvent.change(screen.getByLabelText("House system"), {
      target: { value: HouseSystem.Koch },
    });

    await vi.waitFor(() => expect(createChart).toHaveBeenCalledTimes(2));
    for (const [details] of vi.mocked(createChart).mock.calls) {
      expect(details.houseSystem).toBe(HouseSystem.Koch);
    }
  });

  it("keeps both charts when their place is cleared", async () => {
    render(App);
    await drawYourChart();
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );
    await fillTheirForm();
    await pressCompare();
    await screen.findByRole("heading", { name: "Chart comparison" });
    vi.mocked(createChart).mockClear();

    await fireEvent.input(within(theirForm()).getByLabelText("Place"), {
      target: { value: "" },
    });
    await fireEvent.change(screen.getByLabelText("House system"), {
      target: { value: HouseSystem.Koch },
    });

    expect(createChart).not.toHaveBeenCalled();
    expect(within(theirForm()).getByRole("alert").textContent).toContain(
      "Choose a place from the list, or enter its coordinates.",
    );
    expect(screen.getByText(/Equal houses/)).toBeTruthy();
  });

  it("keeps both charts when their recalculation fails", async () => {
    render(App);
    await drawYourChart();
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );
    await fillTheirForm();
    await pressCompare();
    await screen.findByRole("heading", { name: "Chart comparison" });
    const wheel = screen.getByRole("img", { name: "Chart comparison wheel" });
    const originalWheel = wheel.innerHTML;
    vi.mocked(createChart)
      .mockReturnValueOnce({
        ...CHART,
        details: { ...CHART.details, houseSystem: HouseSystem.Koch },
      })
      .mockImplementationOnce(() => {
        throw new Error("Calculation failed");
      });

    await fireEvent.change(screen.getByLabelText("House system"), {
      target: { value: HouseSystem.Koch },
    });

    await vi.waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "Calculation failed",
      ),
    );
    expect(wheel.innerHTML).toBe(originalWheel);
    expect(screen.getByText(/Equal houses/)).toBeTruthy();
  });

  it("rebuilds both charts after repairing comparison details", async () => {
    render(App);
    await drawYourChart();
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );
    await fillTheirForm();
    await pressCompare();
    await screen.findByRole("heading", { name: "Chart comparison" });
    await fireEvent.input(within(theirForm()).getByLabelText("Place"), {
      target: { value: "" },
    });
    await fireEvent.change(screen.getByLabelText("House system"), {
      target: { value: HouseSystem.Koch },
    });
    await fillTheirForm();
    vi.mocked(createChart).mockClear();
    await pressCompare();

    expect(createChart).toHaveBeenCalledTimes(2);
    for (const [details] of vi.mocked(createChart).mock.calls) {
      expect(details.houseSystem).toBe(HouseSystem.Koch);
    }
    expect(within(theirForm()).queryByRole("alert")).toBeNull();
  });

  it("shows the bi-wheel until the composite is chosen", async () => {
    render(App);
    await compareWithThem();

    expect(
      within(theirForm()).getByLabelText<HTMLInputElement>("Bi-wheel").checked,
    ).toBe(true);
    expect(createComposite).not.toHaveBeenCalled();
  });

  it("switches to the composite and back", async () => {
    render(App);
    await compareWithThem();

    await fireEvent.click(within(theirForm()).getByLabelText("Composite"));

    expect(
      await screen.findByRole("heading", { name: "Composite chart" }),
    ).toBeTruthy();
    expect(createComposite).toHaveBeenLastCalledWith(CHART, CHART);
    expect(
      screen.getByRole("img", { name: "Composite chart wheel" }),
    ).toBeTruthy();

    await fireEvent.click(within(theirForm()).getByLabelText("Bi-wheel"));

    expect(
      await screen.findByRole("heading", { name: "Chart comparison" }),
    ).toBeTruthy();
  });

  it("reports a composite that can't be cast", async () => {
    vi.mocked(createComposite).mockImplementation(() => {
      throw new Error("The engine gave up.");
    });
    render(App);
    await compareWithThem();

    await fireEvent.click(within(theirForm()).getByLabelText("Composite"));

    expect(within(theirForm()).getByRole("alert").textContent).toContain(
      "Couldn't draw the composite: The engine gave up.",
    );
  });

  it("opens a composite from a share link", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=2643743" +
        "&date2=1990-05-15&time2=14:30&place2=6167865&comparison=composite",
    );
    render(App);

    expect(
      await screen.findByRole("heading", { name: "Composite chart" }),
    ).toBeTruthy();
    expect(
      within(theirForm()).getByLabelText<HTMLInputElement>("Composite").checked,
    ).toBe(true);
  });

  it("switches to the Davison chart", async () => {
    render(App);
    await compareWithThem();

    await fireEvent.click(within(theirForm()).getByLabelText("Davison"));

    expect(
      await screen.findByRole("heading", { name: "Davison chart" }),
    ).toBeTruthy();
    expect(createDavison).toHaveBeenLastCalledWith(CHART, CHART);
    expect(createComposite).not.toHaveBeenCalled();
  });

  it("reports a Davison chart that can't be cast", async () => {
    vi.mocked(createDavison).mockImplementation(() => {
      throw new Error("The engine gave up.");
    });
    render(App);
    await compareWithThem();

    await fireEvent.click(within(theirForm()).getByLabelText("Davison"));

    expect(within(theirForm()).getByRole("alert").textContent).toContain(
      "Couldn't draw the Davison chart: The engine gave up.",
    );
  });

  it("opens a Davison chart from a share link", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=2643743" +
        "&date2=1990-05-15&time2=14:30&place2=6167865&comparison=davison",
    );
    render(App);

    expect(
      await screen.findByRole("heading", { name: "Davison chart" }),
    ).toBeTruthy();
    expect(
      within(theirForm()).getByLabelText<HTMLInputElement>("Davison").checked,
    ).toBe(true);
  });

  it("opens a comparison from a share link", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=2643743&house=koch" +
        "&date2=1990-05-15&time2=unknown&place2=6167865",
    );
    render(App);

    expect(
      await screen.findByRole("heading", { name: "Chart comparison" }),
    ).toBeTruthy();
    expect(createChart).toHaveBeenLastCalledWith({
      date: { year: 1990, month: 5, day: 15 },
      time: undefined,
      place: expect.objectContaining({ name: "Toronto" }),
      houseSystem: HouseSystem.Koch,
      aspectSettings: DEFAULT_ASPECT_SETTINGS,
    });
    expect(
      within(theirForm()).getByLabelText<HTMLInputElement>(
        "I don't know the time",
      ).checked,
    ).toBe(true);
  });
});

describe("App showing a solar return", () => {
  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(createSolarReturn).mockReset().mockReturnValue(SOLAR_RETURN);
    vi.mocked(findCurrentReturnYear).mockReset().mockReturnValue(2026);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("opens on the return in effect, at the birthplace", async () => {
    await openSolarReturn();

    expect(
      await screen.findByRole("heading", { name: "Solar return 2026" }),
    ).toBeTruthy();
    expect(createSolarReturn).toHaveBeenLastCalledWith(
      CHART,
      2026,
      CHART.details.place,
    );
    expect(returnForm().getByLabelText<HTMLInputElement>("Year").value).toBe(
      "2026",
    );
    expect(document.activeElement?.id).toBe("return-year");
  });

  it("shows the return for another year", async () => {
    await openSolarReturn();

    await fireEvent.input(returnForm().getByLabelText("Year"), {
      target: { value: "2030" },
    });
    await fireEvent.click(
      returnForm().getByRole("button", { name: "Show solar return" }),
    );

    expect(createSolarReturn).toHaveBeenLastCalledWith(
      CHART,
      2030,
      CHART.details.place,
    );
  });

  it("asks for a whole year", async () => {
    await openSolarReturn();
    vi.mocked(createSolarReturn).mockClear();

    await fireEvent.input(returnForm().getByLabelText("Year"), {
      target: { value: "" },
    });
    await fireEvent.click(
      returnForm().getByRole("button", { name: "Show solar return" }),
    );

    expect(returnForm().getByRole("alert").textContent).toContain(
      "Enter a year",
    );
    expect(createSolarReturn).not.toHaveBeenCalled();
  });

  it("explains that a return needs the birth time", async () => {
    vi.mocked(createChart).mockReturnValue(CHART_WITHOUT_TIME);
    render(App);
    await fillDateTime();
    await fireEvent.click(screen.getByLabelText("I don't know the time"));
    await choosePlace();
    await submit();
    await screen.findByRole("heading", { name: CHART_HEADING });

    await fireEvent.click(
      screen.getByRole("button", { name: "See solar return" }),
    );

    expect(returnForm().getByRole("alert").textContent).toContain(
      "needs your birth time",
    );
    expect(createSolarReturn).not.toHaveBeenCalled();
  });

  it("reports a return that can't be found", async () => {
    vi.mocked(createSolarReturn).mockImplementation(() => {
      throw new Error("The engine gave up.");
    });

    await openSolarReturn();

    expect(returnForm().getByRole("alert").textContent).toContain(
      "Couldn't find the solar return: The engine gave up.",
    );
  });

  it("goes back to your chart", async () => {
    await openSolarReturn();

    await fireEvent.click(
      returnForm().getByRole("button", { name: "Back to your chart" }),
    );

    expect(
      await screen.findByRole("heading", { name: CHART_HEADING }),
    ).toBeTruthy();
  });

  it("opens a return from a share link", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=2643743&return=2027" +
        "&place_return=6167865",
    );
    render(App);

    expect(
      await screen.findByRole("heading", { name: "Solar return 2026" }),
    ).toBeTruthy();
    expect(createSolarReturn).toHaveBeenLastCalledWith(
      CHART,
      2027,
      expect.objectContaining({ id: 6167865, name: "Toronto" }),
    );
    expect(returnForm().getByLabelText<HTMLInputElement>("Year").value).toBe(
      "2027",
    );
  });
});

describe("App showing a lunar return", () => {
  const HEADING = "Lunar return, 3 December 2026";

  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(createLunarReturn).mockReset().mockReturnValue(LUNAR_RETURN);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("opens on today's, on the visitor's clock, at the birthplace", async () => {
    const today = toLocal(new Date(), VISITOR_TIME_ZONE);

    await openLunarReturn();

    expect(await screen.findByRole("heading", { name: HEADING })).toBeTruthy();
    expect(createLunarReturn).toHaveBeenLastCalledWith(
      CHART,
      { year: today.year, month: today.month, day: today.day },
      CHART.details.place,
    );
    expect(document.activeElement?.id).toBe("lunar-return-date");
  });

  it("shows the return in effect on another date", async () => {
    await openLunarReturn();

    await fireEvent.input(lunarReturnForm().getByLabelText("Date"), {
      target: { value: "2030-06-01" },
    });
    await fireEvent.click(
      lunarReturnForm().getByRole("button", { name: "Show lunar return" }),
    );

    expect(createLunarReturn).toHaveBeenLastCalledWith(
      CHART,
      { year: 2030, month: 6, day: 1 },
      CHART.details.place,
    );
  });

  it("asks for a date", async () => {
    await openLunarReturn();
    vi.mocked(createLunarReturn).mockClear();

    await fireEvent.input(lunarReturnForm().getByLabelText("Date"), {
      target: { value: "" },
    });
    await fireEvent.click(
      lunarReturnForm().getByRole("button", { name: "Show lunar return" }),
    );

    expect(lunarReturnForm().getByRole("alert").textContent).toContain(
      "Enter a date.",
    );
    expect(createLunarReturn).not.toHaveBeenCalled();
  });

  it("explains that a return needs the birth time", async () => {
    vi.mocked(createChart).mockReturnValue(CHART_WITHOUT_TIME);
    render(App);
    await fillDateTime();
    await fireEvent.click(screen.getByLabelText("I don't know the time"));
    await choosePlace();
    await submit();
    await screen.findByRole("heading", { name: CHART_HEADING });

    await fireEvent.click(
      screen.getByRole("button", { name: "See lunar return" }),
    );

    expect(lunarReturnForm().getByRole("alert").textContent).toContain(
      "A lunar return needs your birth time",
    );
    expect(createLunarReturn).not.toHaveBeenCalled();
  });

  it("reports a return that can't be found", async () => {
    vi.mocked(createLunarReturn).mockImplementation(() => {
      throw new Error("The first lunar return comes later.");
    });

    await openLunarReturn();

    expect(lunarReturnForm().getByRole("alert").textContent).toContain(
      "Couldn't find the lunar return: The first lunar return comes later.",
    );
  });

  it("goes back to your chart", async () => {
    await openLunarReturn();

    await fireEvent.click(
      lunarReturnForm().getByRole("button", { name: "Back to your chart" }),
    );

    expect(
      await screen.findByRole("heading", { name: CHART_HEADING }),
    ).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Lunar return" })).toBeNull();
  });

  it("opens a return from a share link, against the natal chart", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=2643743&lunarReturn=2027-03-04" +
        "&returnStyle=biWheel&place_return=6167865",
    );
    render(App);

    expect(await screen.findByRole("heading", { name: HEADING })).toBeTruthy();
    expect(createLunarReturn).toHaveBeenLastCalledWith(
      CHART,
      { year: 2027, month: 3, day: 4 },
      expect.objectContaining({ id: 6167865, name: "Toronto" }),
    );
    expect(
      lunarReturnForm().getByLabelText<HTMLInputElement>("Date").value,
    ).toBe("2027-03-04");
    expect(
      screen.getByRole("img", { name: "Lunar return comparison wheel" }),
    ).toBeTruthy();
  });
});

describe("App showing transits", () => {
  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(createTransits).mockReset().mockReturnValue(TRANSITS);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("opens on the transits for right now", async () => {
    const before = Date.now();

    await openTransits();

    expect(
      await screen.findByRole("heading", { name: "Transits", level: 2 }),
    ).toBeTruthy();
    const [natal, at] = vi.mocked(createTransits).mock.lastCall!;
    expect(natal).toBe(CHART);
    expect(at.getTime()).toBeGreaterThanOrEqual(before);
    expect(at.getTime()).toBeLessThanOrEqual(Date.now());
    expect(document.activeElement?.id).toBe("transit-date");
  });

  it("shows transits for a moment on the visitor's clock", async () => {
    await openTransits();
    const form = within(transitForm());

    await fireEvent.input(form.getByLabelText("Date"), {
      target: { value: "2030-06-01" },
    });
    await fireEvent.input(form.getByLabelText("Time"), {
      target: { value: "09:30" },
    });
    await fireEvent.click(form.getByRole("button", { name: "Show transits" }));

    const expected = toUtc(
      { year: 2030, month: 6, day: 1, hour: 9, minute: 30 },
      VISITOR_TIME_ZONE,
    );
    await vi.waitFor(() =>
      expect(vi.mocked(createTransits).mock.lastCall?.[1]).toEqual(expected),
    );
  });

  it("asks for a date and time", async () => {
    await openTransits();
    const form = within(transitForm());

    await fireEvent.input(form.getByLabelText("Time"), {
      target: { value: "" },
    });
    await fireEvent.click(form.getByRole("button", { name: "Show transits" }));

    expect(form.getByRole("alert").textContent).toContain(
      "Enter both a date and a time.",
    );
  });

  it("goes back to your chart", async () => {
    await openTransits();

    await fireEvent.click(
      screen.getByRole("button", { name: "Back to your chart" }),
    );

    expect(screen.queryByRole("form", { name: "Transit moment" })).toBeNull();
    expect(screen.getByRole("heading", { name: CHART_HEADING })).toBeTruthy();
  });

  it("explains a transit date outside the engine's range", async () => {
    await openTransits();
    vi.mocked(createTransits).mockClear();
    const form = within(transitForm());

    await fireEvent.input(form.getByLabelText("Date"), {
      target: { value: "9999-06-01" },
    });
    await fireEvent.click(form.getByRole("button", { name: "Show transits" }));

    expect(form.getByRole("alert").textContent).toMatch(OUT_OF_RANGE_TEXT);
    expect(createTransits).not.toHaveBeenCalled();
  });

  it("reports a transit calculation that fails", async () => {
    vi.mocked(createTransits).mockImplementation(() => {
      throw new Error("The engine gave up.");
    });

    await openTransits();

    expect(within(transitForm()).getByRole("alert").textContent).toContain(
      "Couldn't show transits: The engine gave up.",
    );
  });

  it("explains a share link's transits outside the engine's range", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=2643743&transits=9999-01-01T00:00Z",
    );
    render(App);

    const form = await screen.findByRole("form", { name: "Transit moment" });
    await vi.waitFor(() =>
      expect(within(form).getByRole("alert").textContent).toMatch(
        OUT_OF_RANGE_TEXT,
      ),
    );
    expect(createTransits).not.toHaveBeenCalled();
  });

  it("opens transits from a share link", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=2643743&transits=2026-11-13T20:05Z",
    );
    render(App);

    expect(
      await screen.findByRole("heading", { name: "Transits", level: 2 }),
    ).toBeTruthy();
    expect(vi.mocked(createTransits).mock.lastCall?.[1]).toEqual(
      new Date("2026-11-13T20:05:00Z"),
    );
  });
});

describe("App showing progressions", () => {
  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(createProgressions).mockReset().mockReturnValue(PROGRESSIONS);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("opens on today, on the visitor's clock", async () => {
    const today = toLocal(new Date(), VISITOR_TIME_ZONE);

    await openProgressions();

    expect(
      await screen.findByRole("heading", { name: "Progressions", level: 2 }),
    ).toBeTruthy();
    const [natal, forDate] = vi.mocked(createProgressions).mock.lastCall!;
    expect(natal).toBe(CHART);
    expect(forDate).toEqual({
      year: today.year,
      month: today.month,
      day: today.day,
    });
    expect(document.activeElement?.id).toBe("progressions-date");
  });

  it("shows progressions for the date chosen", async () => {
    await openProgressions();
    const form = within(progressionsForm());

    await fireEvent.input(form.getByLabelText("Date"), {
      target: { value: "2030-06-01" },
    });
    await fireEvent.click(
      form.getByRole("button", { name: "Show progressions" }),
    );

    await vi.waitFor(() =>
      expect(vi.mocked(createProgressions).mock.lastCall?.[1]).toEqual({
        year: 2030,
        month: 6,
        day: 1,
      }),
    );
  });

  it("asks for a date", async () => {
    await openProgressions();
    const form = within(progressionsForm());

    await fireEvent.input(form.getByLabelText("Date"), {
      target: { value: "" },
    });
    await fireEvent.click(
      form.getByRole("button", { name: "Show progressions" }),
    );

    expect(form.getByRole("alert").textContent).toContain("Enter a date.");
  });

  it("reports a date the progressions can't be shown for", async () => {
    vi.mocked(createProgressions).mockImplementation(() => {
      throw new Error("Choose a date from the birth onwards.");
    });

    await openProgressions();

    expect(within(progressionsForm()).getByRole("alert").textContent).toContain(
      "Couldn't show progressions: Choose a date from the birth onwards.",
    );
  });

  it("goes back to your chart", async () => {
    await openProgressions();

    await fireEvent.click(
      screen.getByRole("button", { name: "Back to your chart" }),
    );

    expect(screen.queryByRole("form", { name: "Progressed date" })).toBeNull();
    expect(screen.getByRole("heading", { name: CHART_HEADING })).toBeTruthy();
  });

  it("opens progressions from a share link", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&place=2643743&progressed=2026-11-14",
    );
    render(App);

    expect(
      await screen.findByRole("heading", { name: "Progressions", level: 2 }),
    ).toBeTruthy();
    expect(vi.mocked(createProgressions).mock.lastCall?.[1]).toEqual({
      year: 2026,
      month: 11,
      day: 14,
    });
    expect(
      within(progressionsForm()).getByLabelText<HTMLInputElement>("Date").value,
    ).toBe("2026-11-14");
  });
});

describe("App with saved charts", () => {
  const TORONTO = PLACE_INDEX.entries[1].place;

  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("saves your details under a name, in this browser", async () => {
    render(App);
    await fillDateTime();
    await choosePlace();

    await saveAs("Me");
    await fireEvent.click(yourForm().getByRole("button", { name: "Save" }));

    expect(yourForm().getByText("Saved “Me”.")).toBeTruthy();
    expect(yourForm().getByRole("button", { name: "Load Me" })).toBeTruthy();
    expect(readSavedCharts(localStorage)).toEqual([
      expect.objectContaining({
        name: "Me",
        date: "2000-01-01",
        time: "12:00",
        place: expect.objectContaining({ name: "London" }),
      }),
    ]);
  });

  it("saves on Enter without drawing the chart", async () => {
    render(App);
    await fillDateTime();
    await choosePlace();
    await saveAs("Me");

    // jsdom doesn't submit forms on Enter as browsers do, so check that
    // the key press was cancelled: fireEvent returns false when it was.
    const isNotCancelled = await fireEvent.keyDown(
      yourForm().getByLabelText("Save as"),
      { key: "Enter" },
    );

    expect(isNotCancelled).toBe(false);
    expect(readSavedCharts(localStorage)).toHaveLength(1);
    expect(createChart).not.toHaveBeenCalled();
  });

  it("won't save details that aren't complete", async () => {
    render(App);

    await saveAs("Me");
    await fireEvent.click(yourForm().getByRole("button", { name: "Save" }));

    expect(yourForm().getByText("Enter both a date and a time.")).toBeTruthy();
    expect(readSavedCharts(localStorage)).toEqual([]);
  });

  it("fills in and draws a saved chart", async () => {
    addSavedChart(localStorage, {
      name: "Sam",
      date: "1990-05-15",
      place: TORONTO,
    });
    render(App);

    await fireEvent.click(yourForm().getByRole("button", { name: "Load Sam" }));

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenCalledWith({
        date: { year: 1990, month: 5, day: 15 },
        time: undefined,
        place: TORONTO,
        houseSystem: HouseSystem.Placidus,
        aspectSettings: DEFAULT_ASPECT_SETTINGS,
      }),
    );
    expect(yourForm().getByLabelText<HTMLInputElement>("Date").value).toBe(
      "1990-05-15",
    );
    expect(
      yourForm().getByLabelText<HTMLInputElement>("I don't know the time")
        .checked,
    ).toBe(true);
  });

  it("compares with a saved chart", async () => {
    addSavedChart(localStorage, {
      name: "Sam",
      date: "1990-05-15",
      time: "14:30",
      place: TORONTO,
    });
    render(App);
    await fillDateTime();
    await choosePlace();
    await submit();
    await screen.findByRole("heading", { name: CHART_HEADING });
    await fireEvent.click(
      screen.getByRole("button", { name: "Compare with someone else" }),
    );

    const theirs = within(
      screen.getByRole("form", { name: "Their birth details" }),
    );
    await fireEvent.click(theirs.getByRole("button", { name: "Load Sam" }));

    expect(
      await screen.findByRole("heading", { name: "Chart comparison" }),
    ).toBeTruthy();
    expect(createChart).toHaveBeenLastCalledWith(
      expect.objectContaining({ place: TORONTO }),
    );
  });

  it("forgets a saved chart", async () => {
    addSavedChart(localStorage, {
      name: "Sam",
      date: "1990-05-15",
      place: TORONTO,
    });
    render(App);

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Forget Sam" }),
    );

    expect(yourForm().queryByRole("button", { name: "Load Sam" })).toBeNull();
    expect(readSavedCharts(localStorage)).toEqual([]);
  });

  it("undoes forgetting a chart, keeping its place and the focus", async () => {
    for (const name of ["Me", "Sam", "Gran"]) {
      addSavedChart(localStorage, { name, date: "1990-05-15", place: TORONTO });
    }
    const before = readSavedCharts(localStorage);
    render(App);

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Forget Sam" }),
    );
    expect(yourForm().getByText("Forgot “Sam”.")).toBeTruthy();
    const undo = yourForm().getByRole("button", {
      name: "Undo forgetting Sam",
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(undo));

    await fireEvent.click(undo);

    expect(readSavedCharts(localStorage)).toEqual(before);
    expect(yourForm().queryByText("Forgot “Sam”.")).toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        yourForm().getByRole("button", { name: "Load Sam" }),
      ),
    );
  });

  it("undoes only the last chart forgotten", async () => {
    for (const name of ["Me", "Sam"]) {
      addSavedChart(localStorage, { name, date: "1990-05-15", place: TORONTO });
    }
    render(App);

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Forget Me" }),
    );
    await fireEvent.click(
      yourForm().getByRole("button", { name: "Forget Sam" }),
    );
    await fireEvent.click(
      yourForm().getByRole("button", { name: "Undo forgetting Sam" }),
    );

    expect(readSavedCharts(localStorage).map(({ name }) => name)).toEqual([
      "Sam",
    ]);
  });

  it("keeps the undo when the browser won't put the chart back", async () => {
    addSavedChart(localStorage, {
      name: "Sam",
      date: "1990-05-15",
      place: TORONTO,
    });
    render(App);
    await fireEvent.click(
      yourForm().getByRole("button", { name: "Forget Sam" }),
    );
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Undo forgetting Sam" }),
    );

    expect(
      yourForm().getByText("This browser wouldn't save the chart."),
    ).toBeTruthy();
    expect(
      yourForm().getByRole("button", { name: "Undo forgetting Sam" }),
    ).toBeTruthy();
  });

  it("explains a browser that blocks storage", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Access denied", "SecurityError");
    });
    render(App);

    expect(
      yourForm().getByText("This browser isn't letting the site save charts."),
    ).toBeTruthy();
    expect(
      yourForm().getByRole<HTMLButtonElement>("button", { name: "Save" })
        .disabled,
    ).toBe(true);
  });
});

describe("App with a place entered by coordinates", () => {
  // Brampton, about 30 km from Toronto, the nearest listed place.
  const BRAMPTON = "43.6833, -79.7667";

  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
    vi.restoreAllMocks();
  });

  it("switches to coordinates in a browser that lists UTC", async () => {
    // Some browsers include UTC in this list; Node doesn't.
    vi.spyOn(Intl, "supportedValuesOf").mockReturnValue([
      "America/Toronto",
      "UTC",
    ]);
    render(App);

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Not listed? Enter coordinates" }),
    );

    expect(yourForm().getByLabelText("Coordinates")).toBeTruthy();
  });

  it("switches to coordinates after a place was chosen from the list", async () => {
    render(App);
    await choosePlace();

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Not listed? Enter coordinates" }),
    );

    expect(yourForm().getByLabelText("Coordinates")).toBeTruthy();
  });

  it("switches to coordinates after drawing a chart", async () => {
    render(App);
    await fillDateTime();
    await choosePlace();
    await submit();
    await screen.findByRole("heading", { name: CHART_HEADING });

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Not listed? Enter coordinates" }),
    );

    expect(yourForm().getByLabelText("Coordinates")).toBeTruthy();
  });

  it("suggests the nearest listed place's time zone", async () => {
    render(App);

    await enterCoordinates(BRAMPTON);

    await vi.waitFor(() =>
      expect(
        yourForm().getByLabelText<HTMLSelectElement>("Time zone").value,
      ).toBe("America/Toronto"),
    );
    expect(
      yourForm().getByText(/Toronto, Ontario, Canada, 30 km away/),
    ).toBeTruthy();
  });

  it("keeps suggesting as the coordinates are typed", async () => {
    render(App);

    // Partway through typing, "-7" is a valid longitude near London.
    await enterCoordinates("43.6833, -7");
    await vi.waitFor(() =>
      expect(
        yourForm().getByLabelText<HTMLSelectElement>("Time zone").value,
      ).toBe("Europe/London"),
    );
    await fireEvent.input(yourForm().getByLabelText("Coordinates"), {
      target: { value: BRAMPTON },
    });

    expect(
      yourForm().getByLabelText<HTMLSelectElement>("Time zone").value,
    ).toBe("America/Toronto");
    expect(yourForm().getByText(/Suggested from the nearest/)).toBeTruthy();
  });

  it("draws a chart for the coordinates", async () => {
    render(App);
    await fillDateTime();
    await enterCoordinates(BRAMPTON);
    await vi.waitFor(() =>
      expect(
        yourForm().getByLabelText<HTMLSelectElement>("Time zone").value,
      ).toBe("America/Toronto"),
    );

    await submit();

    expect(createChart).toHaveBeenCalledWith(
      expect.objectContaining({
        place: {
          name: "43.68° N, 79.77° W",
          region: "",
          country: "",
          latitude: 43.6833,
          longitude: -79.7667,
          timeZone: "America/Toronto",
        },
      }),
    );
  });

  it("keeps a time zone chosen by hand", async () => {
    render(App);
    await enterCoordinates(BRAMPTON);
    await fireEvent.change(yourForm().getByLabelText("Time zone"), {
      target: { value: "America/Winnipeg" },
    });

    await fireEvent.input(yourForm().getByLabelText("Coordinates"), {
      target: { value: "43.7, -79.4" },
    });

    expect(
      yourForm().getByLabelText<HTMLSelectElement>("Time zone").value,
    ).toBe("America/Winnipeg");
  });

  it("explains coordinates it can't read, and won't draw them", async () => {
    render(App);
    await fillDateTime();

    await enterCoordinates("95, 10");
    await submit();

    expect(
      yourForm().getByText("Latitude must be between -90 and 90."),
    ).toBeTruthy();
    expect(screen.getAllByRole("alert")[0].textContent).toContain(
      "Choose a place from the list, or enter its coordinates.",
    );
    expect(createChart).not.toHaveBeenCalled();
  });

  it("drops the coordinates on going back to the list", async () => {
    render(App);
    await fillDateTime();
    await enterCoordinates(BRAMPTON);

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Search the list instead" }),
    );
    await submit();

    expect(yourForm().getByLabelText("Place")).toBeTruthy();
    expect(createChart).not.toHaveBeenCalled();
  });

  it("opens a share link with coordinates", async () => {
    window.history.replaceState(
      null,
      "",
      "/#date=2000-01-01&time=12:00&lat=43.7&lon=-79.4" +
        "&tz=America/Toronto&name=Smallville",
    );
    render(App);

    await vi.waitFor(() =>
      expect(createChart).toHaveBeenCalledWith(
        expect.objectContaining({
          place: expect.objectContaining({ name: "Smallville" }),
        }),
      ),
    );
    expect(
      yourForm().getByLabelText<HTMLInputElement>("Coordinates").value,
    ).toBe("43.7, -79.4");
    expect(
      yourForm().getByLabelText<HTMLInputElement>("Name (optional)").value,
    ).toBe("Smallville");
  });

  it("uses a saved chart with coordinates", async () => {
    addSavedChart(localStorage, {
      name: "Gran",
      date: "1950-03-02",
      place: {
        name: "Smallville",
        region: "",
        country: "",
        latitude: 43.7,
        longitude: -79.4,
        timeZone: "America/Toronto",
      },
    });
    render(App);

    await fireEvent.click(
      yourForm().getByRole("button", { name: "Load Gran" }),
    );

    await vi.waitFor(() => expect(createChart).toHaveBeenCalled());
    expect(
      yourForm().getByLabelText<HTMLSelectElement>("Time zone").value,
    ).toBe("America/Toronto");
  });
});

describe("App with dates outside the engine's range", () => {
  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("explains a birth date it can't calculate", async () => {
    render(App);
    await fillDateTime();
    await fireEvent.input(screen.getByLabelText("Date"), {
      target: { value: "9999-01-01" },
    });
    await choosePlace();
    await submit();

    await vi.waitFor(() =>
      expect(screen.getAllByRole("alert")[0].textContent).toMatch(
        OUT_OF_RANGE_TEXT,
      ),
    );
    expect(createChart).not.toHaveBeenCalled();
  });

  it("limits the date field to the engine's range", () => {
    render(App);

    expect(screen.getByLabelText<HTMLInputElement>("Date").max).toBe(
      "3002-12-31",
    );
  });
});

describe("App revealing the result", () => {
  beforeEach(() => {
    vi.mocked(loadChartEngine).mockReset().mockResolvedValue();
    vi.mocked(createChart).mockReset().mockReturnValue(CHART);
    vi.mocked(loadPlaceIndex).mockReset().mockResolvedValue(PLACE_INDEX);
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("brings the chart into view on a narrow layout", async () => {
    stubLayout(true);
    render(App);
    await fillDateTime();
    await choosePlace();

    await submit();

    const heading = await screen.findByRole("heading", { name: CHART_HEADING });
    await vi.waitFor(() => expect(document.activeElement).toBe(heading));
    expect(wasScrolledTo(heading)).toBe(true);
  });

  it("leaves focus alone when the chart is beside the form", async () => {
    render(App);
    await fillDateTime();
    await choosePlace();

    await submit();

    const heading = await screen.findByRole("heading", { name: CHART_HEADING });
    expect(document.activeElement).not.toBe(heading);
    expect(wasScrolledTo(heading)).toBe(false);
  });

  it("keeps the form in view when its details are incomplete", async () => {
    stubLayout(true);
    render(App);

    await submit();

    expect(screen.getAllByRole("alert")[0].textContent).toContain(
      "Enter both a date and a time.",
    );
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });
});

function openLink(hash: string): void {
  window.history.replaceState(null, "", `/${hash}`);
  render(App);
}

function theirForm(): HTMLElement {
  return screen.getByRole("form", { name: "Their birth details" });
}

async function drawYourChart(): Promise<void> {
  await fillDateTime();
  await choosePlace();
  await submit();
  await screen.findByRole("heading", { name: CHART_HEADING });
}

async function fillTheirForm(): Promise<void> {
  const form = within(theirForm());
  await fireEvent.input(form.getByLabelText("Date"), {
    target: { value: "1990-05-15" },
  });
  await fireEvent.input(form.getByLabelText("Time"), {
    target: { value: "14:30" },
  });

  const place = form.getByLabelText("Place");
  await fireEvent.focus(place);
  await fireEvent.input(place, { target: { value: "toronto" } });
  await fireEvent.keyDown(place, { key: "Enter" });
}

function pressCompare(): Promise<boolean> {
  return fireEvent.click(
    within(theirForm()).getByRole("button", { name: "Compare charts" }),
  );
}

const compare = () =>
  screen.queryByRole("button", { name: "Compare with someone else" });

function returnForm() {
  return within(screen.getByRole("form", { name: "Solar return" }));
}

async function openSolarReturn(): Promise<void> {
  render(App);
  await fillDateTime();
  await choosePlace();
  await submit();
  await screen.findByRole("heading", { name: CHART_HEADING });
  await fireEvent.click(
    screen.getByRole("button", { name: "See solar return" }),
  );
}

function lunarReturnForm() {
  return within(screen.getByRole("form", { name: "Lunar return" }));
}

async function openLunarReturn(): Promise<void> {
  render(App);
  await fillDateTime();
  await choosePlace();
  await submit();
  await screen.findByRole("heading", { name: CHART_HEADING });
  await fireEvent.click(
    screen.getByRole("button", { name: "See lunar return" }),
  );
}

function transitForm(): HTMLElement {
  return screen.getByRole("form", { name: "Transit moment" });
}

async function openTransits(): Promise<void> {
  render(App);
  await fillDateTime();
  await choosePlace();
  await submit();
  await screen.findByRole("heading", { name: CHART_HEADING });
  await fireEvent.click(screen.getByRole("button", { name: "See transits" }));
}

function progressionsForm(): HTMLElement {
  return screen.getByRole("form", { name: "Progressed date" });
}

async function openProgressions(): Promise<void> {
  render(App);
  await fillDateTime();
  await choosePlace();
  await submit();
  await screen.findByRole("heading", { name: CHART_HEADING });
  await fireEvent.click(
    screen.getByRole("button", { name: "See progressions" }),
  );
}

function yourForm() {
  return within(screen.getByRole("form", { name: "Your birth details" }));
}

function saveAs(name: string): Promise<boolean> {
  return fireEvent.input(yourForm().getByLabelText("Save as"), {
    target: { value: name },
  });
}

async function enterCoordinates(text: string): Promise<void> {
  await fireEvent.click(
    yourForm().getByRole("button", { name: "Not listed? Enter coordinates" }),
  );
  await fireEvent.input(yourForm().getByLabelText("Coordinates"), {
    target: { value: text },
  });
}

async function compareWithThem(): Promise<void> {
  await drawYourChart();
  await fireEvent.click(
    screen.getByRole("button", { name: "Compare with someone else" }),
  );
  await fillTheirForm();
  await pressCompare();
  await screen.findByRole("heading", { name: "Chart comparison" });
}
