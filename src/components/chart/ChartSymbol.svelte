<!-- A body's, sign's or aspect's symbol, drawn as its icon so it looks
     the same on every device. It's decorative: the name beside it is
     what a screen reader reads. -->
<script lang="ts">
  import Icon from "@/components/ui/Icon.svelte";
  import { findSymbolIcon } from "@/lib/icons/symbols";

  let { glyph }: { glyph: string } = $props();

  const icon = $derived(findSymbolIcon(glyph));
</script>

{#if icon}
  <Icon name={icon.name} flip={icon.flip} />
{:else}
  <span aria-hidden="true">{glyph}</span>
{/if}
