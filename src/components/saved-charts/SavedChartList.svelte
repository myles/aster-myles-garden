<!-- Charts saved in this browser, to fill a form with one press, and a way
     back for the last one forgotten. -->
<script lang="ts">
  import Button from "@/components/ui/Button.svelte";
  import { formatPlace } from "@/lib/places";
  import type { SavedChart } from "@/lib/storage/saved-charts";
  import { tick } from "svelte";

  let {
    idPrefix,
    charts,
    forgotten,
    onLoad,
    onForget,
    onUndoForget,
  }: {
    idPrefix: string;
    charts: SavedChart[];
    /** The last chart forgotten, while it can still be brought back. */
    forgotten?: SavedChart;
    onLoad: (chart: SavedChart) => void;
    onForget: (chart: SavedChart) => void;
    onUndoForget: () => void;
  } = $props();

  let isOpen = $state(true);

  const messageId = $derived(`${idPrefix}-forgotten`);
  const undoId = $derived(`${idPrefix}-undo-forget`);

  function describe(chart: SavedChart): string {
    const time = chart.time ?? "time unknown";
    return `${chart.date}, ${time} · ${formatPlace(chart.place)}`;
  }

  function loadId(chart: SavedChart): string {
    return `${idPrefix}-load-${chart.id}`;
  }

  // Each button below removes itself, which would drop the focus to the top
  // of the page. Moving it on also has screen readers say what happened.
  async function forget(chart: SavedChart): Promise<void> {
    onForget(chart);
    await tick();
    if (forgotten?.id === chart.id) {
      document.getElementById(undoId)?.focus();
    }
  }

  async function undoForget(): Promise<void> {
    const restored = forgotten;
    onUndoForget();
    isOpen = true;
    await tick();
    if (restored && !forgotten) {
      document.getElementById(loadId(restored))?.focus();
    }
  }
</script>

{#if charts.length > 0}
  <details class="border-rule rounded border text-sm" bind:open={isOpen}>
    <summary class="cursor-pointer px-3 py-2 font-medium">
      Saved charts ({charts.length})
    </summary>
    <ul class="divide-rule divide-y border-t border-[inherit]">
      {#each charts as chart (chart.id)}
        <li class="flex items-center gap-2 px-3 py-2">
          <div class="min-w-0 flex-1 wrap-anywhere">
            <p class="font-medium">{chart.name}</p>
            <p class="text-ink-muted text-xs">{describe(chart)}</p>
          </div>
          <Button
            size="small"
            id={loadId(chart)}
            aria-label={`Load ${chart.name}`}
            onclick={() => onLoad(chart)}
          >
            Load
          </Button>
          <Button
            size="small"
            aria-label={`Forget ${chart.name}`}
            onclick={() => forget(chart)}
          >
            Forget
          </Button>
        </li>
      {/each}
    </ul>
  </details>
{/if}

<!-- No time limit: it stays until it's undone or another is forgotten. -->
{#if forgotten}
  <div
    class="border-rule flex items-center gap-2 rounded border px-3 py-2 text-sm"
  >
    <p id={messageId} class="min-w-0 flex-1 wrap-anywhere">
      Forgot “{forgotten.name}”.
    </p>
    <Button
      size="small"
      id={undoId}
      aria-label={`Undo forgetting ${forgotten.name}`}
      aria-describedby={messageId}
      onclick={undoForget}
    >
      Undo
    </Button>
  </div>
{/if}
