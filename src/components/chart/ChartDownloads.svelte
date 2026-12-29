<!-- Download buttons for what's on screen: a chart, a comparison or
     transits. The wheel saves as an image, light or dark, the tables as
     CSV. Transits also save the moments they're exact as a calendar. -->
<script lang="ts">
  import Select from "@/components/ui/Select.svelte";
  import {
    ExportFormat,
    exportTables,
    exportTransitCalendar,
    exportWheel,
    findPageTheme,
    WHEEL_THEME_NAMES,
    WheelTheme,
    SubjectKind,
    type ExportSubject,
  } from "@/lib/downloads/export";
  import { findCalendarEvents } from "@/lib/downloads/ics";
  import { describeError } from "@/lib/format";

  let {
    subject,
    wheel,
    timeZone,
  }: {
    subject: ExportSubject;
    wheel?: SVGSVGElement;
    /** The visitor's, which transits' calendar days follow. */
    timeZone?: string;
  } = $props();

  // Only transits have moments to put in a calendar.
  const calendar = $derived(
    subject.kind === SubjectKind.Transits && timeZone
      ? {
          transits: subject.transits,
          timeZone,
          hasEvents: findCalendarEvents(subject.transits, timeZone).length > 0,
        }
      : undefined,
  );

  // Starts on the page's theme, so a download matches what's on screen
  // unless the other is chosen.
  let theme = $state(findPageTheme());
  let error = $state("");
  let isExporting = $state(false);

  const buttonClass =
    "bg-panel hover:bg-accent/10 focus-visible:outline-accent inline-flex " +
    "items-center gap-1.5 px-3 py-1.5 text-sm font-medium " +
    "focus-visible:relative focus-visible:outline-2 " +
    "disabled:cursor-wait disabled:opacity-50";

  async function download(save: () => void | Promise<void>): Promise<void> {
    error = "";
    isExporting = true;

    try {
      await save();
    } catch (cause) {
      error = `Couldn't export the chart: ${describeError(cause)}`;
    } finally {
      isExporting = false;
    }
  }

  function saveWheel(format: ExportFormat): Promise<void> {
    if (!wheel) {
      throw new Error("The wheel hasn't been drawn yet.");
    }
    return exportWheel(wheel, subject, format, theme);
  }
</script>

{#snippet downloadIcon()}
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    class="size-4"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />
  </svg>
{/snippet}

<div>
  <h3 class="ui-heading-section mb-3">Download</h3>

  <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
    <div class="flex items-center gap-2">
      <span id="download-wheel" class="text-ink-muted text-sm">Wheel</span>
      <Select
        bind:value={theme}
        aria-label="Wheel colours"
        class="py-1.5 text-sm"
        disabled={isExporting}
      >
        {#each Object.values(WheelTheme) as option (option)}
          <option value={option}>{WHEEL_THEME_NAMES[option]}</option>
        {/each}
      </Select>
      <div
        role="group"
        aria-labelledby="download-wheel"
        class="border-rule divide-rule inline-flex divide-x overflow-hidden rounded-md border"
      >
        <button
          type="button"
          class={buttonClass}
          aria-label="Download wheel as SVG"
          disabled={isExporting}
          onclick={() => download(() => saveWheel(ExportFormat.Svg))}
        >
          {@render downloadIcon()} SVG
        </button>
        <button
          type="button"
          class={buttonClass}
          aria-label="Download wheel as PNG"
          disabled={isExporting}
          onclick={() => download(() => saveWheel(ExportFormat.Png))}
        >
          {@render downloadIcon()} PNG
        </button>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <span id="download-tables" class="text-ink-muted text-sm">Tables</span>
      <div
        role="group"
        aria-labelledby="download-tables"
        class="border-rule inline-flex overflow-hidden rounded-md border"
      >
        <button
          type="button"
          class={buttonClass}
          aria-label="Download tables as CSV"
          disabled={isExporting}
          onclick={() => download(() => exportTables(subject))}
        >
          {@render downloadIcon()} CSV
        </button>
      </div>
    </div>

    {#if calendar}
      <div class="flex items-center gap-2">
        <span id="download-calendar" class="text-ink-muted text-sm">
          Exact dates
        </span>
        <div
          role="group"
          aria-labelledby="download-calendar"
          class="border-rule inline-flex overflow-hidden rounded-md border"
        >
          <button
            type="button"
            class={buttonClass}
            aria-label="Download exact transits as a calendar file"
            disabled={isExporting || !calendar.hasEvents}
            onclick={() =>
              download(() =>
                exportTransitCalendar(calendar.transits, calendar.timeZone),
              )}
          >
            {@render downloadIcon()} ICS
          </button>
        </div>
      </div>
    {/if}
  </div>

  {#if calendar && !calendar.hasEvents}
    <p class="ui-hint mt-3">
      None of these transits is exact on this pass, so there's nothing to add to
      a calendar.
    </p>
  {:else if calendar}
    <p class="ui-hint mt-3">
      The calendar file has a day-long event for each exact transit, with no
      birth details in it.
    </p>
  {/if}

  <p
    role="alert"
    class="text-challenging mt-3 text-sm"
    hidden={error.length === 0}
  >
    {error}
  </p>
</div>
