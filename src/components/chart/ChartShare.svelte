<!-- Builds a link that reopens this chart, and copies it. Nothing changes
     until the button is pressed. -->
<script lang="ts">
  import Button from "@/components/ui/Button.svelte";
  import Icon from "@/components/ui/Icon.svelte";
  import Input from "@/components/ui/Input.svelte";
  import { SITE_URL } from "@/consts";
  import type { BirthDetails } from "@/lib/charts/chart";
  import { describeError } from "@/lib/format";
  import { buildShareUrl, type ShareAddition } from "@/lib/share";

  // With an addition, the link reopens the comparison or transits too.
  let {
    details,
    addition,
  }: { details: BirthDetails; addition?: ShareAddition } = $props();

  let link = $state("");
  let status = $state("");

  // A new chart makes an old link stale.
  $effect(() => {
    void details;
    void addition;
    link = "";
    status = "";
  });

  async function share(): Promise<void> {
    link = buildShareUrl(details, SITE_URL, addition);

    try {
      await navigator.clipboard.writeText(link);
      status = "Link copied.";
    } catch (cause) {
      const reason = describeError(cause);
      status = `Couldn't copy the link (${reason}). Copy it below.`;
    }
  }

  function selectAll(event: FocusEvent & { currentTarget: HTMLInputElement }) {
    event.currentTarget.select();
  }
</script>

<div>
  <h3 class="ui-heading-section mb-3">Share</h3>

  <div class="flex flex-wrap items-center gap-3">
    <Button variant="tool" onclick={share}>
      <Icon name="link" />
      Copy link
    </Button>
    <p class="text-ink-muted text-sm" aria-live="polite">{status}</p>
  </div>

  {#if link}
    <Input
      size="small"
      class="mt-3 w-full font-mono text-xs"
      type="text"
      readonly
      aria-label="Share link"
      value={link}
      onfocus={selectAll}
    />
  {/if}
</div>
