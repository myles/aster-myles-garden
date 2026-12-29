<script lang="ts">
  import Callout from "@/components/ui/Callout.svelte";
  import Icon from "@/components/ui/Icon.svelte";
  import ZodiacNote from "@/components/chart/ZodiacNote.svelte";
  import AspectPatternList from "@/components/chart/AspectPatternList.svelte";
  import AspectTable from "@/components/chart/AspectTable.svelte";
  import BalanceTable from "@/components/chart/BalanceTable.svelte";
  import ChartDownloads from "@/components/chart/ChartDownloads.svelte";
  import ChartShare from "@/components/chart/ChartShare.svelte";
  import ChartWheel from "@/components/chart/ChartWheel.svelte";
  import PositionsTable from "@/components/chart/PositionsTable.svelte";
  import {
    isChironMissing,
    usesFallbackHouses,
    type Chart,
  } from "@/lib/charts/chart";
  import { SubjectKind } from "@/lib/downloads/export";
  import {
    formatBirthDate,
    formatBirthMoment,
    formatCoordinates,
  } from "@/lib/format";
  import {
    describeHouseFallback,
    HOUSE_SYSTEM_NAMES,
  } from "@/lib/astrology/houses";
  import {
    findChartMoonPhase,
    formatMoonPhase,
  } from "@/lib/astrology/moon-phase";
  import {
    findAspectPatterns,
    toPatternKey,
    type AspectPattern,
  } from "@/lib/astrology/patterns";
  import { MOON_PHASE_ICONS } from "@/lib/icons/symbols";
  import { formatPlace } from "@/lib/places";

  let { chart }: { chart: Chart } = $props();

  let wheel: SVGSVGElement | undefined = $state();

  const patterns = $derived(findAspectPatterns(chart.bodies, chart.aspects));
  let selectedPattern: AspectPattern | undefined = $state();

  // A new chart, or new settings, may not have the pattern that was
  // picked out, so it's found again by key.
  const highlightedPattern = $derived(
    selectedPattern &&
      patterns.find(
        (pattern) => toPatternKey(pattern) === toPatternKey(selectedPattern!),
      ),
  );

  const coordinates = $derived(
    formatCoordinates(
      chart.details.place.latitude,
      chart.details.place.longitude,
    ),
  );

  // Without a birth time there are no houses, so no house system either.
  const subheading = $derived(
    chart.houses
      ? [
          formatBirthMoment(chart),
          coordinates,
          HOUSE_SYSTEM_NAMES[chart.houses.houseSystem],
        ].join(" · ")
      : [formatBirthDate(chart), "Time unknown", coordinates].join(" · "),
  );

  const moonPhase = $derived(findChartMoonPhase(chart.bodies));

  const fallbackNote = $derived(
    chart.houses && usesFallbackHouses(chart)
      ? describeHouseFallback(
          chart.details.houseSystem,
          chart.houses.houseSystem,
          "these are",
        )
      : undefined,
  );
</script>

<div>
  <h2 class="ui-heading-view" tabindex="-1">
    {formatPlace(chart.details.place)}
  </h2>
  <p class="text-ink-muted mt-1 text-sm">{subheading}</p>
  <ZodiacNote {chart} />

  {#if fallbackNote}
    <Callout class="mt-4">
      {fallbackNote}
    </Callout>
  {/if}

  {#if isChironMissing(chart)}
    <Callout class="mt-4">
      Chiron can only be placed for births from 1800 to 2399, so it's left out
      of this chart.
    </Callout>
  {/if}

  {#if !chart.houses}
    <Callout class="mt-4">
      Without a birth time, this chart is cast for noon. Houses, the ascendant
      and the midheaven depend on the exact time, so they're left out. The Moon
      moves about 13° a day, so it may be up to 7° either side of where it's
      shown, and any body that changed sign that day says which other sign it
      may be in.
    </Callout>
  {/if}

  <ChartWheel {chart} highlight={highlightedPattern} bind:svg={wheel} />

  {#if moonPhase}
    <p class="-mt-2 mb-6 text-center text-sm">
      <Icon name={MOON_PHASE_ICONS[moonPhase.phase]} class="text-ink-muted" />
      Moon phase at birth: {formatMoonPhase(
        moonPhase,
        chart.details.time !== undefined,
      )}.
    </p>
  {/if}

  <div class="grid gap-8 xl:grid-cols-2">
    <PositionsTable {chart} title="Positions" showDignities />

    <div>
      <AspectTable
        aspects={chart.aspects}
        settings={chart.details.aspectSettings}
      />
      <AspectPatternList {patterns} bind:selected={selectedPattern} />
    </div>

    <BalanceTable bodies={chart.bodies} />
  </div>

  <div class="border-rule mt-10 grid gap-8 border-t pt-5 sm:grid-cols-2">
    <ChartShare details={chart.details} />
    <ChartDownloads subject={{ kind: SubjectKind.Chart, chart }} {wheel} />
  </div>
</div>
