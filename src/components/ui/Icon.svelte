<!-- An icon from Aster's set: Font Awesome Free, or one of Aster's own
     drawn to match. It's 1em high and decorative, so whatever it sits
     beside, such as a button's label, must say what it means. -->
<script lang="ts">
  import { ICONS, type IconName } from "@/lib/icons/icons";

  let {
    name,
    flip = false,
    class: className = "",
  }: {
    name: IconName;
    /** Mirrors it left to right. */
    flip?: boolean;
    class?: string;
  } = $props();

  const icon = $derived(ICONS[name]);
</script>

<svg
  aria-hidden="true"
  focusable="false"
  viewBox={icon.viewBox.join(" ")}
  class={["ui-icon", flip && "-scale-x-100", className]}
  data-icon={name}
>
  <path d={icon.path} />
</svg>
