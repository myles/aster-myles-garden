<!-- How a chart's planets fall across the elements and modalities, with
     the planets in each. -->
<script lang="ts">
  import HelpToggle from "@/components/guide/HelpToggle.svelte";
  import { GuideTopic } from "@/components/guide/topics";
  import Icon from "@/components/ui/Icon.svelte";
  import {
    ELEMENT_NAMES,
    findBalance,
    MODALITY_NAMES,
  } from "@/lib/astrology/balance";
  import { BODY_INFO, type Body } from "@/lib/astrology/bodies";
  import { ELEMENT_ICONS } from "@/lib/icons/symbols";

  let {
    bodies,
    title = "Balance",
  }: {
    bodies: { body: Body; longitude: number }[];
    title?: string;
  } = $props();

  const balance = $derived(findBalance(bodies));

  const sections = $derived([
    {
      heading: "Element",
      rows: balance.elements.map((group) => ({
        name: ELEMENT_NAMES[group.key],
        icon: ELEMENT_ICONS[group.key],
        bodies: group.bodies,
      })),
    },
    {
      heading: "Modality",
      rows: balance.modalities.map((group) => ({
        name: MODALITY_NAMES[group.key],
        icon: undefined,
        bodies: group.bodies,
      })),
    },
  ]);

  const listBodies = (list: Body[]) =>
    list.map((body) => BODY_INFO[body].name).join(", ");
</script>

<div>
  <div class="mb-2 flex flex-wrap items-center gap-x-2">
    <h3 class="ui-heading-section">{title}</h3>
    <HelpToggle topic={GuideTopic.Balance} />
  </div>
  <table class="ui-table">
    {#each sections as section (section.heading)}
      <thead>
        <tr>
          <th scope="col">{section.heading}</th>
          <th scope="col" class="text-right">Planets</th>
          <th scope="col">Which</th>
        </tr>
      </thead>
      <tbody>
        {#each section.rows as row (row.name)}
          <tr>
            <th scope="row" class="font-normal">
              {#if row.icon}
                <Icon name={row.icon} class="text-ink-muted" />
              {/if}
              {row.name}
            </th>
            <td class="text-right tabular-nums">{row.bodies.length}</td>
            <td>{row.bodies.length > 0 ? listBodies(row.bodies) : "None"}</td>
          </tr>
        {/each}
      </tbody>
    {/each}
  </table>
</div>
