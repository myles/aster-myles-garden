<!-- A Davison chart: one chart for two people, cast for the midpoint in
     time and place between their births, with its own houses, positions
     and aspects. -->
<script lang="ts">
  import HelpToggle from "@/components/guide/HelpToggle.svelte";
  import { GuideTopic } from "@/components/guide/topics";
  import Callout from "@/components/ui/Callout.svelte";
  import ZodiacNote from "@/components/chart/ZodiacNote.svelte";
  import AspectTable from "@/components/chart/AspectTable.svelte";
  import ChartDownloads from "@/components/chart/ChartDownloads.svelte";
  import ChartShare from "@/components/chart/ChartShare.svelte";
  import ChartWheel from "@/components/chart/ChartWheel.svelte";
  import ComparedPeople from "@/components/chart/ComparedPeople.svelte";
  import PositionsTable from "@/components/chart/PositionsTable.svelte";
  import type { Davison } from "@/lib/charts/davison";
  import { SubjectKind } from "@/lib/downloads/export";
  import { describeHouseFallback } from "@/lib/astrology/houses";
  import { ComparisonStyle } from "@/lib/charts/synastry";
  import { formatInstant } from "@/lib/format";

  let { davison }: { davison: Davison } = $props();

  let wheel: SVGSVGElement | undefined = $state();

  const place = $derived(davison.chart.details.place);
  const moment = $derived(formatInstant(davison.chart.bornAt, place.timeZone));
  const requestedSystem = $derived(davison.chart.details.houseSystem);

  const fallbackNote = $derived(
    davison.chart.houses && davison.chart.houses.houseSystem !== requestedSystem
      ? describeHouseFallback(
          requestedSystem,
          davison.chart.houses.houseSystem,
          "the Davison chart uses",
        )
      : undefined,
  );
</script>

<div>
  <div class="flex flex-wrap items-center gap-x-2">
    <h2 class="ui-heading-view" tabindex="-1">Davison chart</h2>
    <HelpToggle topic={GuideTopic.Davison} />
  </div>
  <ZodiacNote chart={davison.chart} />
  <ComparedPeople first={davison.first} second={davison.second} />
  <p class="text-ink-muted mt-2 text-sm">
    One chart for the two of you, cast for the moment halfway between your
    births, at the point halfway between your birthplaces: {moment}, at
    {place.name}.
  </p>

  {#if fallbackNote}
    <Callout class="mt-4">
      {fallbackNote}
    </Callout>
  {/if}

  {#if !davison.chart.houses}
    <Callout class="mt-4">
      A chart's houses need its time of day, so the Davison chart needs both
      birth times. Without them it has none. A chart without a time is cast for
      noon, so the Davison moment may be up to 6 hours out for each, which moves
      its Moon up to 3½°.
    </Callout>
  {/if}

  <ChartWheel
    chart={davison.chart}
    title="Davison chart wheel"
    bind:svg={wheel}
  />

  <div class="grid gap-8 xl:grid-cols-2">
    <PositionsTable chart={davison.chart} title="Davison positions" />

    <AspectTable
      aspects={davison.chart.aspects}
      settings={davison.chart.details.aspectSettings}
    />
  </div>

  <div class="border-rule mt-10 grid gap-8 border-t pt-5 sm:grid-cols-2">
    <ChartShare
      details={davison.first.details}
      addition={{
        comparedWith: davison.second.details,
        comparisonStyle: ComparisonStyle.Davison,
      }}
    />
    <ChartDownloads subject={{ kind: SubjectKind.Davison, davison }} {wheel} />
  </div>
</div>
