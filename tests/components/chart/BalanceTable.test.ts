// @vitest-environment jsdom

import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";

import BalanceTable from "@/components/chart/BalanceTable.svelte";
import { Body } from "@/lib/astrology/bodies";

describe("BalanceTable", () => {
  it("counts and names the planets in each element and modality", () => {
    render(BalanceTable, {
      bodies: [
        { body: Body.Sun, longitude: 280 },
        { body: Body.Mars, longitude: 100 },
      ],
    });

    const cardinal = screen.getByRole("rowheader", { name: "Cardinal" });
    expect(cardinal.closest("tr")?.textContent).toMatch(/2\s*Sun, Mars/);

    const air = screen.getByRole("rowheader", { name: "Air" });
    expect(air.closest("tr")?.textContent).toMatch(/0\s*None/);
  });
});
