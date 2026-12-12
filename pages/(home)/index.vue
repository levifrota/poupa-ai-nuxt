<script setup lang="ts">
// O componente TimeSelect só funciona se for chamado aqui
import TimeSelect from "@/components/TimeSelect.vue";
import SavingsGoals from "@/components/SavingsGoals.vue";
import RecurringTransactionReminders from "@/components/RecurringTransactionReminders.vue";
import BillReminders from "@/components/BillReminders.vue";
import AccountsSummary from "@/components/AccountsSummary.vue";
import SummaryCards from "@/components/SummaryCards.vue";
import SpendingTrendChart from "@/components/SpendingTrendChart.vue";
import type { DateRange } from "reka-ui";
import { toDate } from "reka-ui/date";

const user = useCurrentUser();

definePageMeta({
  middleware: "auth",
});

useHead({ title: "Painel — Poupa.ai" });

const firstName = computed(() => user.value?.displayName?.split(" ")[0] ?? "");

const now = new Date();
const selectedStartDate = ref(new Date(now.getFullYear(), now.getMonth(), 1));
const selectedEndDate = ref(new Date(now.getFullYear(), now.getMonth() + 1, 0));

const handleDateRangeUpdate = (dateRange: DateRange) => {
  if (dateRange.start && dateRange.end) {
    selectedStartDate.value = toDate(dateRange.start);
    selectedEndDate.value = toDate(dateRange.end);
  }
};
</script>

<template>
  <div class="mx-auto w-full max-w-7xl space-y-6 sm:px-4 sm:py-2">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold">Olá{{ firstName ? `, ${firstName}` : "" }}</h1>
        <p class="text-sm text-muted-foreground">Painel financeiro</p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <TimeSelect @update:date-range="handleDateRangeUpdate" />
        <AiReportButton :start-date="selectedStartDate" :end-date="selectedEndDate" />
      </div>
    </header>

    <SummaryCards :start-date="selectedStartDate" :end-date="selectedEndDate" />

    <div class="grid gap-6 lg:grid-cols-3">
      <div class="min-w-0 space-y-6 lg:col-span-2">
        <SpendingTrendChart :start-date="selectedStartDate" :end-date="selectedEndDate" />
        <ExpensesPerCategory />
      </div>

      <div class="min-w-0 space-y-6">
        <RecurringTransactionReminders />
        <BillReminders />
        <LastTransactions />
      </div>
    </div>

    <div class="grid min-w-0 gap-6 md:grid-cols-2">
      <AccountsSummary />
      <SavingsGoals />
    </div>
  </div>
</template>
