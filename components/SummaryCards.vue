<script setup lang="ts">
import SummaryCard from "~/components/SummaryCard.vue";
import UpsertTransactionDialog from "~/components/UpsertTransactionDialog.vue";
import VoiceTransactionButton from "~/components/VoiceTransactionButton.vue";
import { useTransactionsStore } from "@/stores/transactions";
import { Button } from "~/components/ui/button";
import { DialogTrigger } from "~/components/ui/dialog";
import { useMoney } from "~/composables/useMoney";
import { getTransactions } from "~/service/transactionService";
import type { Transaction } from "~/constants/transactions";
import {
  describeChange,
  percentChange,
  previousPeriod,
  summarizePeriod,
  type PeriodSummary,
} from "~/lib/spendingTrend";

const props = defineProps<{ startDate: Date; endDate: Date }>();

const transactionsStore = useTransactionsStore();
const user = useCurrentUser();
const { formatCurrency } = useFormatCurrency();

const isDialogOpen = ref(false);
const previous = ref<PeriodSummary | null>(null);
const comparisonFailed = ref(false);

function handleSubmit(data: Transaction) {
  if (data.id) transactionsStore.updateTransaction(data);
  else transactionsStore.addTransaction(data);
}

const balanceMoney = useMoney(computed(() => transactionsStore.balance));
const depositsMoney = useMoney(computed(() => transactionsStore.depositsTotal));
const investmentsMoney = useMoney(computed(() => transactionsStore.investmentsTotal));
const expensesMoney = useMoney(computed(() => transactionsStore.expensesTotal));

// The comparison needs the previous period, which the date-filtered store does not hold.
watch(
  () => [props.startDate.getTime(), props.endDate.getTime(), user.value?.uid] as const,
  async () => {
    if (!user.value?.uid) return;
    const range = previousPeriod(props.startDate, props.endDate);
    comparisonFailed.value = false;
    try {
      previous.value = summarizePeriod(await getTransactions(user.value.uid, range.start, range.end));
    } catch (error) {
      console.error("Erro ao carregar o período anterior:", error);
      previous.value = null;
      comparisonFailed.value = true;
    }
  },
  { immediate: true }
);

type Direction = "up" | "down" | "flat" | "none";

function compare(current: number, before: number | undefined) {
  const change = before === undefined ? null : percentChange(current, before);
  const direction: Direction =
    change === null ? "none" : change === 0 ? "flat" : change > 0 ? "up" : "down";
  return { text: describeChange(change), direction };
}

const balanceComparison = computed(() => compare(transactionsStore.balance, previous.value?.balance));

const tiles = computed(() => [
  {
    title: "Receitas",
    value: formatCurrency(transactionsStore.depositsTotal),
    ariaValue: depositsMoney.ariaLabel.value,
    icon: "lucide:piggy-bank",
    ...compare(transactionsStore.depositsTotal, previous.value?.deposits),
  },
  {
    title: "Despesas",
    value: formatCurrency(transactionsStore.expensesTotal),
    ariaValue: expensesMoney.ariaLabel.value,
    icon: "lucide:trending-down",
    ...compare(transactionsStore.expensesTotal, previous.value?.expenses),
  },
  {
    title: "Investido",
    value: formatCurrency(transactionsStore.investmentsTotal),
    ariaValue: investmentsMoney.ariaLabel.value,
    icon: "lucide:trending-up",
    ...compare(transactionsStore.investmentsTotal, previous.value?.investments),
  },
]);

const isPositive = computed(() => transactionsStore.balance >= 0);
</script>

<template>
  <section aria-labelledby="summary-title" class="space-y-3">
    <h2 id="summary-title" class="sr-only">Resumo financeiro do período</h2>

    <div
      role="group"
      :aria-label="`Resultado do período: ${balanceMoney.ariaLabel.value}. ${isPositive ? 'Positivo' : 'Negativo'}. ${balanceComparison.text}`"
      class="rounded-xl border bg-card p-5 sm:p-6"
    >
      <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p class="text-sm text-muted-foreground">Resultado do período</p>
          <p class="mt-1 text-4xl font-bold tabular-nums sm:text-5xl" aria-hidden="true">
            {{ formatCurrency(transactionsStore.balance) }}
          </p>
          <p class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" aria-hidden="true">
            <span class="inline-flex items-center gap-1 font-medium">
              <Icon :name="isPositive ? 'lucide:circle-check' : 'lucide:circle-alert'" class="h-4 w-4" />
              {{ isPositive ? "Positivo" : "Negativo" }}
            </span>
            <span class="text-muted-foreground">{{ balanceComparison.text }}</span>
          </p>
          <p class="mt-2 text-xs text-muted-foreground">
            Receitas menos despesas e investimentos do período selecionado.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <VoiceTransactionButton />
          <UpsertTransactionDialog
            :is-open="isDialogOpen"
            @update:is-open="isDialogOpen = $event"
            @submit="handleSubmit"
          >
            <DialogTrigger as-child>
              <Button class="min-h-11" aria-label="Adicionar transação">
                <Icon name="lucide:plus" class="mr-1 h-4 w-4" aria-hidden="true" />
                Adicionar transação
              </Button>
            </DialogTrigger>
          </UpsertTransactionDialog>
        </div>
      </div>
      <p v-if="comparisonFailed" role="alert" class="mt-3 text-xs text-muted-foreground">
        Não foi possível carregar o período anterior para comparar.
      </p>
    </div>

    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-3 sm:grid-cols-3">
      <SummaryCard
        v-for="tile in tiles"
        :key="tile.title"
        class="last:col-[1/-1] sm:last:col-auto"
        :title="tile.title"
        :value="tile.value"
        :aria-value="tile.ariaValue"
        :icon="tile.icon"
        :change="tile.text"
        :change-direction="tile.direction"
      />
    </div>
  </section>
</template>
