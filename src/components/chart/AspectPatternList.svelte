<!-- The aspect patterns in a chart. Choosing one picks out its planets and
     lines on the wheel; choosing it again clears it. -->
<script lang="ts">
  import HelpToggle from "@/components/guide/HelpToggle.svelte";
  import { GuideTopic } from "@/components/guide/topics";
  import Button from "@/components/ui/Button.svelte";
  import {
    describePattern,
    PATTERN_NAMES,
    toPatternKey,
    type AspectPattern,
  } from "@/lib/astrology/patterns";

  let {
    patterns,
    selected = $bindable(),
  }: {
    patterns: AspectPattern[];
    /** The pattern picked out on the wheel, if any. */
    selected?: AspectPattern;
  } = $props();

  const selectedKey = $derived(selected && toPatternKey(selected));

  function toggle(pattern: AspectPattern): void {
    selected = toPatternKey(pattern) === selectedKey ? undefined : pattern;
  }
</script>

<div class="mt-6">
  <div class="mb-2 flex flex-wrap items-center gap-x-2">
    <h3 class="ui-heading-section">Aspect patterns</h3>
    <HelpToggle topic={GuideTopic.AspectPatterns} />
  </div>
  {#if patterns.length > 0}
    <ul class="flex flex-col gap-2 text-sm">
      {#each patterns as pattern (toPatternKey(pattern))}
        {@const key = toPatternKey(pattern)}
        <li class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button
            variant="tool"
            class="aria-pressed:bg-accent/15"
            aria-pressed={String(key === selectedKey)}
            onclick={() => toggle(pattern)}
          >
            {PATTERN_NAMES[pattern.type]}
          </Button>
          <span>{describePattern(pattern)}</span>
        </li>
      {/each}
    </ul>
    <p class="text-ink-muted mt-2 text-sm">
      Choose a pattern to pick it out on the wheel.
    </p>
  {:else}
    <p class="text-sm">No aspect patterns among these aspects.</p>
  {/if}
</div>
