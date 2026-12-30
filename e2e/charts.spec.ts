import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { placeOptions } from "./places";

const PLACE_FIXTURE_PATH = fileURLToPath(
  new URL("./fixtures/places.json", import.meta.url),
);

async function fillBirthDetails(form: Locator, place: string): Promise<void> {
  await form.getByLabel("Date", { exact: true }).fill("2000-01-01");
  await form.getByLabel("Time", { exact: true }).fill("12:00");
  await form.getByRole("combobox", { name: "Place" }).fill(place);
  await placeOptions(form).first().click();
}

async function drawChart(page: Page): Promise<void> {
  const form = page.getByRole("form", { name: "Your birth details" });
  await expect(form.getByLabel("Date", { exact: true })).toBeEnabled();
  await fillBirthDetails(form, "London");
  await form.getByRole("button", { name: "Draw chart" }).click();
  await expect(
    page.getByRole("img", { name: "Natal chart wheel" }),
  ).toBeVisible();
}

async function compareCharts(page: Page): Promise<void> {
  await drawChart(page);
  await page.getByRole("button", { name: "Compare with someone else" }).click();
  const form = page.getByRole("form", { name: "Their birth details" });
  await fillBirthDetails(form, "Toronto");
  await form.getByRole("button", { name: "Compare charts" }).click();
  await expect(
    page.getByRole("heading", { name: "Chart comparison" }),
  ).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.route("**/data/places-*.json", (route) =>
    route.fulfill({
      path: PLACE_FIXTURE_PATH,
      contentType: "application/json",
    }),
  );
  await page.goto("/");
});

test("draws a chart using the real calculation engine", async ({ page }) => {
  await drawChart(page);
  await expect(page.getByRole("heading", { name: "Positions" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("fetches the asteroid file only once Chiron is shown", async ({
  page,
}) => {
  const fetched: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/ephemeris/")) {
      fetched.push(pathname);
    }
  });

  await drawChart(page);
  const wheel = page.getByRole("img", { name: "Natal chart wheel" });
  await expect(wheel.locator("g.wheel-body title")).not.toContainText([
    "Chiron",
  ]);
  expect(fetched).toEqual([]);

  await page.getByText("Chart settings").click();
  await page.getByLabel("Chiron", { exact: true }).selectOption("Show");

  await expect(
    wheel.locator("g.wheel-body title", { hasText: "Chiron" }),
  ).toHaveCount(1);
  expect(fetched).toEqual(["/ephemeris/seas_18.se1"]);
});

for (const format of ["SVG", "PNG"]) {
  test(`keeps angle labels clear and exports ${format}`, async ({
    page,
  }, testInfo) => {
    await drawChart(page);
    await page.evaluate(() => document.fonts.ready);

    const wheel = page.getByRole("img", { name: "Natal chart wheel" });
    const collisions = await wheel.evaluate((svg) => {
      const labels = svg.querySelectorAll(".wheel-axis-label");
      const annotations = svg.querySelectorAll(
        ".wheel-body-degree, .wheel-body-retrograde",
      );
      const overlaps: string[] = [];

      for (const label of labels) {
        const axis = label.getBoundingClientRect();

        for (const annotation of annotations) {
          const body = annotation.getBoundingClientRect();
          if (
            axis.left < body.right &&
            axis.right > body.left &&
            axis.top < body.bottom &&
            axis.bottom > body.top
          ) {
            overlaps.push(`${label.textContent}: ${annotation.textContent}`);
          }
        }
      }

      return overlaps;
    });
    expect(collisions).toEqual([]);
    await expect(wheel).toHaveScreenshot("natal-wheel.png");

    const pendingDownload = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: `Download wheel as ${format}`,
      })
      .click();
    const download = await pendingDownload;

    expect(await download.failure()).toBeNull();
    expect(download.suggestedFilename()).toMatch(
      new RegExp(`\\.${format.toLowerCase()}$`),
    );
    await download.saveAs(
      testInfo.outputPath(`export.${format.toLowerCase()}`),
    );
  });
}

test("links the footer's version to its changelog", async ({ page }) => {
  await page.goto("/");

  const footer = page.getByRole("contentinfo");
  const version = footer.getByRole("link", { name: /^v\d+\.\d+\.\d+$/ });
  const name = await version.textContent();
  await expect(version).toHaveAttribute(
    "href",
    `/changelog/${name?.trim().replace(/^v/u, "")}`,
  );
});

test("links the footer's identifier to its registry entry", async ({
  page,
}) => {
  await page.goto("/");

  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "MB 360" })).toHaveAttribute(
    "href",
    "https://registry.myles.garden/MB-360",
  );
});

test("shows the same footer on the guide page", async ({ page }) => {
  await page.goto("/guide/");

  const footer = page.getByRole("contentinfo");
  await expect(
    footer.getByRole("link", { name: /^v\d+\.\d+\.\d+$/ }),
  ).toBeVisible();
  await expect(footer.getByRole("link", { name: "MB 360" })).toBeVisible();
});

test("names the registry identifier in structured data", async ({ page }) => {
  await page.goto("/");

  const json = await page
    .locator('script[type="application/ld+json"]')
    .textContent();
  const graph = JSON.parse(json ?? "{}")["@graph"];
  const site = graph.find((node: { "@type": string }) => {
    return node["@type"] === "WebSite";
  });
  const identifier = graph.find((node: { "@id": string }) => {
    return node["@id"] === site.identifier["@id"];
  });

  expect(identifier).toMatchObject({
    "@type": "PropertyValue",
    propertyID: "https://registry.myles.garden/",
    value: "MB-360",
    url: "https://registry.myles.garden/MB-360",
  });
});

test("explains a setting in place, with a link to the guide", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Chart settings").click();

  const toggle = page.getByRole("button", { name: "About House system" });
  await toggle.click();

  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByText(/divide the sky into twelve parts/),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "More in the guide" }),
  ).toHaveAttribute("href", "/guide/#settings-house-system");
});

test("lists every topic on the guide page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Read the guide" }).click();

  await expect(page.getByRole("heading", { name: "Guide" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("link", { name: "Chart settings" })
    .click();

  await expect(page).toHaveURL(/#settings$/);
  await expect(
    page.getByRole("heading", { name: "House system" }),
  ).toBeInViewport();
});

test("compares two charts and returns to the natal chart", async ({ page }) => {
  await compareCharts(page);
  await expect(
    page.getByRole("img", { name: "Chart comparison wheel" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Stop comparing" }).click();
  await expect(
    page.getByRole("img", { name: "Natal chart wheel" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Chart comparison" }),
  ).toHaveCount(0);
});

test("draws the composite of two charts", async ({ page }) => {
  await compareCharts(page);
  await page.getByRole("radio", { name: "Composite" }).check();

  await expect(
    page.getByRole("img", { name: "Composite chart wheel" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Composite positions" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("draws the Davison chart of two charts", async ({ page }) => {
  await compareCharts(page);
  await page.getByRole("radio", { name: "Davison" }).check();

  await expect(
    page.getByRole("img", { name: "Davison chart wheel" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Davison positions" }),
  ).toBeVisible();
  await expect(
    page.getByText(/halfway between your birthplaces: .* UTC/),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);

  // The "?" beside the choice, in their form, says how the two differ.
  await page
    .getByRole("form", { name: "Their birth details" })
    .getByRole("button", { name: "About Davison chart" })
    .click();
  await expect(page.getByText(/How it differs from a composite/)).toBeVisible();
});

test("finds a solar return and casts it elsewhere", async ({ page }) => {
  await drawChart(page);
  await page.getByRole("button", { name: "See solar return" }).click();
  await expect(
    page.getByRole("img", { name: "Solar return chart wheel" }),
  ).toBeVisible();

  const form = page.getByRole("form", { name: "Solar return" });
  await form.getByLabel("Year").fill("2030");
  await form.getByRole("combobox", { name: "Place" }).fill("Toronto");
  await placeOptions(form).first().click();
  await form.getByRole("button", { name: "Show solar return" }).click();

  await expect(
    page.getByRole("heading", { name: "Solar return 2030" }),
  ).toBeVisible();
  await expect(page.getByText(/Toronto, Ontario, Canada ·/)).toBeVisible();
  await expect(form.getByRole("alert")).toHaveCount(0);
});

test("finds a lunar return and sets it against the natal chart", async ({
  page,
}) => {
  await drawChart(page);
  await page.getByRole("button", { name: "See lunar return" }).click();
  await expect(
    page.getByRole("img", { name: "Lunar return chart wheel" }),
  ).toBeVisible();

  const form = page.getByRole("form", { name: "Lunar return" });
  await form.getByLabel("Date").fill("2030-06-15");
  await form.getByRole("combobox", { name: "Place" }).fill("Toronto");
  await placeOptions(form).first().click();
  await form.getByRole("button", { name: "Show lunar return" }).click();

  // The return in effect on 15 June comes within the four weeks before.
  await expect(
    page.getByRole("heading", { name: /^Lunar return, \d+ (May|June) 2030$/ }),
  ).toBeVisible();
  await expect(page.getByText(/Toronto, Ontario, Canada ·/)).toBeVisible();
  await expect(form.getByRole("alert")).toHaveCount(0);

  await page.getByRole("radio", { name: "Against natal chart" }).check();
  const wheel = page.getByRole("img", {
    name: "Lunar return comparison wheel",
  });
  // A return is cast for a moment, so it has the Part of Fortune and the
  // Vertex as well as the 13 bodies.
  await expect(wheel.locator(".wheel-body--outer")).toHaveCount(15);
});

test("dates each transit's exact moment and time in orb", async ({ page }) => {
  await drawChart(page);
  await page.getByRole("button", { name: "See transits" }).click();

  const form = page.getByRole("form", { name: "Transit moment" });
  await form.getByLabel("Date").fill("2030-06-15");
  await form.getByLabel("Time").fill("12:00");
  await form.getByRole("button", { name: "Show transits" }).click();
  await expect(form.getByRole("alert")).toHaveCount(0);

  const table = page
    .getByRole("table")
    .filter({ has: page.getByRole("columnheader", { name: "Exact" }) });
  await expect(
    table.getByRole("columnheader", { name: "In orb" }),
  ).toBeVisible();
  await expect(table.getByRole("row").nth(1)).toBeVisible();

  // Every transit is either exact at a dated moment or turns back first,
  // and every one has a span in orb.
  const exact = await table.locator("tbody td:nth-child(5)").allTextContents();
  const inOrb = await table.locator("tbody td:nth-child(6)").allTextContents();
  expect(exact.length).toBeGreaterThan(0);
  for (const text of exact) {
    expect(text).toMatch(/\d{4}, \d{2}:\d{2}|Not this pass/);
  }
  for (const text of inOrb) {
    expect(text).toMatch(/\d{4}/);
  }
});

test("downloads exact transits as a calendar file", async ({
  page,
}, testInfo) => {
  await drawChart(page);
  await page.getByRole("button", { name: "See transits" }).click();

  const form = page.getByRole("form", { name: "Transit moment" });
  await form.getByLabel("Date").fill("2030-06-15");
  await form.getByLabel("Time").fill("12:00");
  await form.getByRole("button", { name: "Show transits" }).click();

  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download exact transits as a calendar file" })
    .click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(
    "aster-transits-2030-06-15-1200-utc.ics",
  );

  const path = testInfo.outputPath("transits.ics");
  await download.saveAs(path);
  const calendar = await readFile(path, "utf8");
  expect(calendar).toMatch(/^BEGIN:VCALENDAR\r\n/);
  expect(calendar).toMatch(/SUMMARY:\w+ \w+ natal /);
  expect(calendar).not.toContain("London");
});

test("redraws the chart in the sidereal zodiac", async ({ page }) => {
  await drawChart(page);
  const positions = page
    .getByRole("table")
    .filter({ has: page.getByRole("columnheader", { name: "Position" }) })
    .first();
  // 1 January 2000: the Sun is in Capricorn, tropically.
  await expect(positions.getByRole("row", { name: /Sun/ })).toContainText(
    "Capricorn",
  );

  await page.getByText("Chart settings").click();
  await page
    .getByLabel("Zodiac", { exact: true })
    .selectOption({ label: "Sidereal, Lahiri" });

  await expect(
    page.getByText(/^Sidereal zodiac, Lahiri ayanamsa: 23° 5\d′ behind/),
  ).toBeVisible();
  await expect(positions.getByRole("row", { name: /Sun/ })).toContainText(
    "Sagittarius",
  );
});

test("shows progressions for a date", async ({ page }) => {
  await drawChart(page);
  await page.getByRole("button", { name: "See progressions" }).click();

  const form = page.getByRole("form", { name: "Progressed date" });
  await form.getByLabel("Date").fill("2030-01-01");
  await form.getByRole("button", { name: "Show progressions" }).click();

  await expect(page.getByText(/Progressed to 1 January 2030/)).toBeVisible();
  await expect(form.getByRole("alert")).toHaveCount(0);
  const wheel = page.getByRole("img", { name: "Progressed wheel" });
  await expect(wheel.locator(".wheel-body--outer")).toHaveCount(13);
  await expect(wheel).toHaveScreenshot("progressed-bi-wheel.png");
});

test("shows solar arc directions for a date", async ({ page }) => {
  await drawChart(page);
  await page.getByRole("button", { name: "See solar arc directions" }).click();

  const form = page.getByRole("form", { name: "Directed date" });
  await form.getByLabel("Date").fill("2030-01-01");
  await form.getByRole("button", { name: "Show solar arc" }).click();

  await expect(page.getByText(/Directed to 1 January 2030/)).toBeVisible();
  await expect(form.getByRole("alert")).toHaveCount(0);
  const wheel = page.getByRole("img", { name: "Solar arc wheel" });
  // Every natal body, the Part of Fortune and the Vertex included.
  await expect(wheel.locator(".wheel-body--outer")).toHaveCount(15);
  await expect(page).toHaveURL("/");
});

test("preserves both charts when comparison details are incomplete", async ({
  page,
}) => {
  await compareCharts(page);
  const wheel = page.getByRole("img", { name: "Chart comparison wheel" });
  const originalWheel = await wheel.innerHTML();
  const form = page.getByRole("form", { name: "Their birth details" });
  await form.getByRole("combobox", { name: "Place" }).fill("");
  await page.getByText("Chart settings").click();
  await page.getByLabel("House system", { exact: true }).selectOption("koch");
  await expect(form.getByRole("alert")).toContainText("Choose a place");
  await expect(wheel).toHaveJSProperty("innerHTML", originalWheel);
  await expect(
    page.getByText("Placidus houses.", { exact: false }),
  ).toBeVisible();

  await fillBirthDetails(form, "Toronto");
  await form.getByRole("button", { name: "Compare charts" }).click();
  await expect(form.getByRole("alert")).toBeHidden();
  await expect(page.getByText("Koch houses.", { exact: false })).toBeVisible();
});

test("downloads the wheel in either theme, whatever the page shows", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ colorScheme: "light" });
  await drawChart(page);
  const wheel = page.getByRole("img", { name: "Natal chart wheel" });
  const pageInk = await wheel
    .locator(".wheel-ring")
    .first()
    .evaluate((ring) => getComputedStyle(ring).stroke);

  const downloadIn = async (theme: string) => {
    await page.getByRole("combobox", { name: "Wheel colours" }).selectOption({
      label: theme,
    });
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download wheel as SVG" }).click();
    const path = testInfo.outputPath(`wheel-${theme.toLowerCase()}.svg`);
    await (await pending).saveAs(path);
    const markup = (await readFile(path)).toString();
    return {
      backdrop: /<rect [^>]*fill="([^"]+)"/.exec(markup)?.[1],
      markup,
    };
  };

  await expect(
    page.getByRole("combobox", { name: "Wheel colours" }),
  ).toHaveValue("light");
  const light = await downloadIn("Light");
  const dark = await downloadIn("Dark");

  expect(light.backdrop).toBeDefined();
  expect(dark.backdrop).toBeDefined();
  expect(dark.backdrop).not.toBe(light.backdrop);
  expect(light.markup).toContain(`stroke:${pageInk}`);
  expect(dark.markup).not.toContain(`stroke:${pageInk}`);
  expect(dark.markup).not.toContain("wheel-theme-dark");
  // The page itself stays light.
  await expect(wheel).not.toHaveClass(/wheel-theme-dark/);
  expect(
    await wheel
      .locator(".wheel-ring")
      .first()
      .evaluate((ring) => getComputedStyle(ring).stroke),
  ).toBe(pageInk);
});

for (const format of ["SVG", "PNG"]) {
  test(`compares a solar return and exports ${format}`, async ({
    page,
  }, testInfo) => {
    await drawChart(page);
    await page.getByRole("button", { name: "See solar return" }).click();
    await page.getByRole("radio", { name: "Against natal chart" }).check();
    const form = page.getByRole("form", { name: "Solar return" });
    await form.getByLabel("Year").fill("2030");
    await form.getByRole("button", { name: "Show solar return" }).click();
    await expect(
      page.getByRole("radio", {
        name: "Against natal chart",
      }),
    ).toBeChecked();

    const wheel = page.getByRole("img", {
      name: "Solar return comparison wheel",
    });
    await expect(wheel).toHaveAttribute("viewBox", "-90 -90 780 780");
    // With the Part of Fortune and the Vertex, as the return has a time.
    await expect(wheel.locator(".wheel-body--outer")).toHaveCount(15);
    await expect(
      page.getByRole("columnheader", {
        name: "Natal house",
        exact: true,
      }),
    ).toBeVisible();
    await expect(wheel).toHaveScreenshot("solar-return-bi-wheel.png");

    const pendingImage = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: `Download wheel as ${format}`,
      })
      .click();
    const image = await pendingImage;
    expect(image.suggestedFilename()).toContain("solar-return-2030-bi-wheel");
    const imagePath = testInfo.outputPath(`return.${format.toLowerCase()}`);
    await image.saveAs(imagePath);
    const content = await readFile(imagePath);
    if (format === "SVG") {
      expect(content.toString()).toContain("Solar return comparison wheel");
      expect(content.toString()).toContain("wheel-body--outer");
    } else {
      expect(content.readUInt32BE(16)).toBe(1560);
      expect(content.readUInt32BE(20)).toBe(1560);
    }

    const pendingCsv = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: "Download tables as CSV",
      })
      .click();
    const csv = await pendingCsv;
    const csvPath = testInfo.outputPath("return.csv");
    await csv.saveAs(csvPath);
    expect(await readFile(csvPath, "utf8")).toContain("Natal house");

    await page.getByRole("button", { name: "Copy link" }).click();
    const link = await page
      .getByRole("textbox", {
        name: "Share link",
      })
      .inputValue();
    await page.goto(`/${new URL(link).hash}`);
    await expect(
      page.getByRole("img", {
        name: "Solar return comparison wheel",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Solar return 2030",
      }),
    ).toBeVisible();
    await page.getByRole("radio", { name: "Return alone" }).check();
    await expect(
      page.getByRole("img", {
        name: "Solar return chart wheel",
      }),
    ).toBeVisible();
  });
}

test("brings back a forgotten chart from the keyboard", async ({ page }) => {
  const form = page.getByRole("form", { name: "Your birth details" });
  await expect(form.getByLabel("Date", { exact: true })).toBeEnabled();
  await fillBirthDetails(form, "London");
  await form.getByLabel("Save as").fill("Sam");
  await form.getByRole("button", { name: "Save", exact: true }).click();

  await form.getByRole("button", { name: "Forget Sam" }).press("Enter");
  const undo = form.getByRole("button", { name: "Undo forgetting Sam" });
  await expect(undo).toBeFocused();
  await expect(form.getByText("Saved charts")).toBeHidden();

  await page.keyboard.press("Enter");
  await expect(form.getByRole("button", { name: "Load Sam" })).toBeFocused();
  await expect(undo).toBeHidden();
});
