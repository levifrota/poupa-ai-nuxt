<script setup lang="ts">
import type { ChartConfig } from "@/components/ui/chart";
import { GroupedBar } from "@unovis/ts";
import { VisAxis, VisGroupedBar, VisXYContainer } from "@unovis/vue";
import { storeToRefs } from "pinia";
import { computed, ref } from "vue";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  componentToString,
} from "@/components/ui/chart";
import { useTransactionsStore } from "@/stores/transactions.js";
import { getTypeColors } from "~/lib/chartPalettes.js";
import { buildSpendingTrend } from "~/lib/spendingTrend.js";

const props = defineProps<{ startDate: Date; endDate: Date }>();

const transactionsStore = useTransactionsStore();
const { theme } = storeToRefs(useThemeStore());
const currencyStore = useCurrencyStore();
const { formatCurrency } = useFormatCurrency();

const showTable = ref(false);

const trend = computed(() =>
  buildSpendingTrend(transactionsStore.transactions, props.startDate, props.endDate)
);

const total = computed(() => trend.value.points.reduce((sum, point) => sum + point.expenses, 0));
const hasData = computed(() => total.value > 0);

const granularityLabel = computed(
  () => ({ day: "por dia", week: "por semana", month: "por mês" })[trend.value.granularity]
);

const barColor = computed(() => getTypeColors(theme.value).EXPENSE);

const chartConfig = computed<ChartConfig>(() => ({
  expenses: { label: "Gastos", color: barColor.value },
}));

// `expenses` carries the formatted text for the tooltip; `value` drives the bar height.
const chartData = computed(() =>
  trend.value.points.map((point) => ({
    ...point,
    value: point.expenses,
    expenses: `${point.description}: ${formatCurrency(point.expenses)}`,
  }))
);

const peak = computed(() =>
  trend.value.points.reduce((best, point) => (point.expenses > best.expenses ? point : best), {
    expenses: 0,
    description: "",
  })
);

const summary = computed(() =>
  hasData.value
    ? `Gastos ${granularityLabel.value}: total de ${formatCurrency(total.value)}. Maior gasto em ${peak.value.description}, ${formatCurrency(peak.value.expenses)}.`
    : "Nenhum gasto registrado neste período."
);

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const yTick = (value: number) => compact.format(currencyStore.convert(value));
const xTick = (index: number) => trend.value.points[index]?.label ?? "";

const tooltipTriggers = computed(() => ({
  [GroupedBar.selectors.bar]: componentToString(chartConfig.value, ChartTooltipContent, {
    hideLabel: true,
    class: "min-w-[10rem] px-3 py-2",
  }) as (data: unknown, x: number | Date) => string,
}));
</script>

<template>
  <section
    class="min-w-0 overflow-hidden rounded-xl border bg-card p-4 sm:p-6"
    aria-labelledby="trend-title"
  >
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 id="trend-title" class="text-lg font-semibold">Gastos no período</h2>
        <p class="text-sm text-muted-foreground">
          {{ hasData ? `${formatCurrency(total)} ${granularityLabel}` : "Sem gastos neste período" }}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        class="min-h-11"
        :aria-pressed="showTable"
        @click="showTable = !showTable"
      >
        {{ showTable ? "Ver gráfico" : "Ver como tabela" }}
      </Button>
    </div>

    <p
      v-if="!hasData"
      class="mt-6 rounded-lg bg-muted/50 p-6 text-center text-sm text-muted-foreground"
    >
      Quando você registrar despesas neste período, a evolução aparece aqui.
    </p>

    <template v-else>
      <figure
        v-show="!showTable"
        class="mt-4"
        aria-label="Gráfico de gastos ao longo do período"
      >
        <div role="img" :aria-label="summary">
          <ChartContainer :config="chartConfig" class="h-56 w-full min-w-0">
            <VisXYContainer :data="chartData" :height="224" :margin="{ top: 8, left: 4, right: 4 }">
              <VisGroupedBar
                :x="(_: unknown, index: number) => index"
                :y="(row: { value: number }) => row.value"
                :color="barColor"
                :rounded-corners="3"
                :bar-padding="0.25"
              />
              <VisAxis
                type="x"
                :tick-format="xTick"
                :num-ticks="Math.min(chartData.length, 8)"
                :grid-line="false"
                :domain-line="false"
              />
              <VisAxis type="y" :tick-format="yTick" :num-ticks="4" :domain-line="false" />
              <ChartTooltip :triggers="tooltipTriggers" />
            </VisXYContainer>
          </ChartContainer>
        </div>
        <figcaption class="sr-only">{{ summary }}</figcaption>
      </figure>

      <div v-show="showTable" class="mt-4 max-h-72 overflow-auto rounded-lg border">
        <table class="w-full text-left text-sm">
          <caption class="sr-only">
            Gastos {{ granularityLabel }}
          </caption>
          <thead class="sticky top-0 bg-card">
            <tr>
              <th scope="col" class="px-3 py-2 font-semibold">Período</th>
              <th scope="col" class="px-3 py-2 text-right font-semibold">Gastos</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="point in trend.points" :key="point.key" class="border-t">
              <th scope="row" class="px-3 py-2 font-normal">{{ point.description }}</th>
              <td class="px-3 py-2 text-right tabular-nums">{{ formatCurrency(point.expenses) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>
