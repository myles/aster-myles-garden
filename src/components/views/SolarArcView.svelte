<!-- Solar arc directions: your natal chart inside a bi-wheel, every point
     moved on by the arc around it, and the aspects they make to yours. -->
<script lang="ts">
  import HelpToggle from "@/components/guide/HelpToggle.svelte";
  import { GuideTopic } from "@/components/guide/topics";
  import CrossAspectTable from "@/components/chart/CrossAspectTable.svelte";
  import Callout from "@/components/ui/Callout.svelte";
  import ZodiacNote from "@/components/chart/ZodiacNote.svelte";
  import ChartDownloads from "@/components/chart/ChartDownloads.svelte";
  import ChartShare from "@/components/chart/ChartShare.svelte";
  import ChartWheel from "@/components/chart/ChartWheel.svelte";
  import PositionsTable from "@/components/chart/PositionsTable.svelte";
  import { formatLongitude } from "@/lib/astrology/zodiac";
  import { SubjectKind } from "@/lib/downloads/export";
  import {
    formatBirthDate,
    formatDegrees,
    formatLocalDate,
  } from "@/lib/format";
  import { formatPlace } from "@/lib/places";
  import {
    SOLAR_ARC_MAX_ORB_DEGREES,
    type SolarArc,
  } from "@/lib/charts/solar-arc";

  let { solarArc }: { solarArc: SolarArc } = $props();

  let wheel: SVGSVGElement | undefined = $state();

  const biWheel = $derived({
    inner: solarArc.natal,
    outerBodies: solarArc.bodies,
    aspects: solarArc.aspects,
    title: "Solar arc wheel",
    innerLabel: "Your natal",
    outerLabel: "Directed",
  });
</script>

<div>
  <div class="flex flex-wrap items-center gap-x-2">
    <h2 class="ui-heading-view" tabindex="-1">Solar arc directions</h2>
    <HelpToggle topic={GuideTopic.SolarArc} />
  </div>
  <p class="text-ink-muted mt-1 text-sm">
    Directed to {formatLocalDate(solarArc.forDate)} · arc of {formatDegrees(
      solarArc.arcDegrees,
    )} · against your chart for
    {formatPlace(solarArc.natal.details.place)},
    {formatBirthDate(solarArc.natal)}
  </p>
  <ZodiacNote chart={solarArc.natal} />
  <p class="text-ink-muted mt-2 text-sm">
    Your natal planets sit inside the zodiac; the directed ones, each moved on
    by the progressed Sun's arc, in
    <span class="text-accent font-medium">this colour</span>, sit outside it.
    Directions count within {SOLAR_ARC_MAX_ORB_DEGREES}° of exact.
  </p>

  {#if !solarArc.natal.details.time}
    <Callout class="mt-4">
      Without a birth time, your chart has no houses or angles, so the directed
      planets can't be placed in them.
    </Callout>
  {/if}

  <ChartWheel chart={solarArc.natal} {biWheel} bind:svg={wheel} />

  {#if solarArc.angles}
    <p class="-mt-2 mb-6 text-center text-sm">
      Directed ascendant: {formatLongitude(solarArc.angles.ascendant)} · Directed
      midheaven: {formatLongitude(solarArc.angles.midheaven)}
    </p>
  {/if}

  <CrossAspectTable
    title="Directions to your chart"
    aspects={solarArc.aspects}
    movingLabel="Directed"
    noneText="No directions within orb."
  />

  <div class="mt-8">
    <PositionsTable
      chart={{ bodies: solarArc.bodies, houses: undefined }}
      title="Directed positions"
      overlay={{ heading: "Your house", houses: solarArc.inNatalHouses }}
    />
  </div>

  <div class="border-rule mt-10 grid gap-8 border-t pt-5 sm:grid-cols-2">
    <ChartShare
      details={solarArc.natal.details}
      addition={{ solarArcForDate: solarArc.forDate }}
    />
    <ChartDownloads
      subject={{ kind: SubjectKind.SolarArc, solarArc }}
      {wheel}
    />
  </div>
</div>
