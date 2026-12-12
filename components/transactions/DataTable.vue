<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useWindowSize } from "@vueuse/core";
import type { ColumnDef } from "@tanstack/vue-table";
import type { Transaction } from "~/components/transactions/columns";
import {
  TRANSACTION_CATEGORY_OPTIONS,
  TRANSACTION_PAYMENT_METHOD_OPTIONS,
  TRANSACTION_TYPE_OPTIONS,
} from "~/constants/transactions";
import {
  EMPTY_FILTERS,
  countActiveFilters,
  filterTransactions,
  groupByDay,
  type TransactionFilters,
} from "~/lib/transactionFilters";

const props = defineProps<{
  // The list is specific to Transaction rows (see columns.ts), the only consumer.
  columns: ColumnDef<Transaction, unknown>[];
  data: Transaction[];
}>();

const emit = defineEmits<{ (e: "filtered", ids: string[]): void }>();

const PAGE_SIZE = 50;

const filters = ref<TransactionFilters>({ ...EMPTY_FILTERS });
const visibleCount = ref(PAGE_SIZE);

// Breakpoint aligned with Tailwind "lg": below it touch-friendly cards replace the table.
const { width } = useWindowSize();
const isMobile = computed(() => width.value < 1024);
const { formatCurrency } = useFormatCurrency();

const categoryOptions = [...TRANSACTION_CATEGORY_OPTIONS].sort((a, b) =>
  a.label.localeCompare(b.label, "pt-BR")
);

const filteredData = computed(() => filterTransactions(props.data, filters.value));
const activeFilters = computed(() => countActiveFilters(filters.value));
const pagedData = computed(() => filteredData.value.slice(0, visibleCount.value));
const groups = computed(() => groupByDay(pagedData.value));
const hasMore = computed(() => filteredData.value.length > visibleCount.value);

const resultSummary = computed(() => {
  const total = filteredData.value.length;
  if (total === 0) return "Nenhuma transação encontrada";
  const noun = total === 1 ? "transação encontrada" : "transações encontradas";
  return `${total} ${noun}${hasMore.value ? `, mostrando ${pagedData.value.length}` : ""}`;
});

watch(
  filters,
  () => {
    visibleCount.value = PAGE_SIZE;
  },
  { deep: true }
);

watch(
  filteredData,
  (rows) => {
    emit(
      "filtered",
      rows.map((row) => row.id)
    );
  },
  { immediate: true }
);

function clearFilters() {
  filters.value = { ...EMPTY_FILTERS };
}

function groupTotal(total: number) {
  return `Saldo do dia: ${formatCurrency(total)}`;
}

const fieldClass =
  "h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
</script>

<template>
  <div>
    <form
      class="space-y-3 py-4"
      role="search"
      aria-label="Filtrar transações"
      @submit.prevent
      @reset.prevent="clearFilters"
    >
      <div>
        <label for="search-transactions" class="sr-only">Buscar transações</label>
        <Input
          id="search-transactions"
          v-model="filters.search"
          type="search"
          class="h-11 max-w-md"
          placeholder="Buscar por nome, categoria, tag ou data"
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label for="filter-type" class="mb-1 block text-xs font-medium text-muted-foreground">Tipo</label>
          <select id="filter-type" v-model="filters.type" :class="fieldClass">
            <option value="">Todos</option>
            <option v-for="option in TRANSACTION_TYPE_OPTIONS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </div>
        <div>
          <label for="filter-category" class="mb-1 block text-xs font-medium text-muted-foreground">Categoria</label>
          <select id="filter-category" v-model="filters.category" :class="fieldClass">
            <option value="">Todas</option>
            <option v-for="option in categoryOptions" :key="option.value" :value="option.label">
              {{ option.label }}
            </option>
          </select>
        </div>
        <div>
          <label for="filter-payment" class="mb-1 block text-xs font-medium text-muted-foreground">Pagamento</label>
          <select id="filter-payment" v-model="filters.paymentMethod" :class="fieldClass">
            <option value="">Todos</option>
            <option v-for="option in TRANSACTION_PAYMENT_METHOD_OPTIONS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </div>
        <div>
          <label for="filter-from" class="mb-1 block text-xs font-medium text-muted-foreground">De</label>
          <input id="filter-from" v-model="filters.from" type="date" :max="filters.to || undefined" :class="fieldClass" />
        </div>
        <div>
          <label for="filter-to" class="mb-1 block text-xs font-medium text-muted-foreground">Até</label>
          <input id="filter-to" v-model="filters.to" type="date" :min="filters.from || undefined" :class="fieldClass" />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <p role="status" aria-live="polite" class="text-sm text-muted-foreground">
          {{ resultSummary }}
        </p>
        <Button v-if="activeFilters > 0" type="reset" variant="outline" size="sm" class="min-h-11">
          Limpar filtros ({{ activeFilters }})
        </Button>
      </div>
    </form>

    <!-- Tabela (desktop) -->
    <TransactionsTable v-if="!isMobile" :columns="columns" :data="filteredData" :visible-count="visibleCount" />

    <!-- Cards agrupados por dia (mobile) -->
    <div v-else class="space-y-5">
      <section v-for="group in groups" :key="group.key" :aria-labelledby="`day-${group.key}`">
        <div class="mb-2 flex items-baseline justify-between gap-2">
          <h2 :id="`day-${group.key}`" class="text-base! font-semibold first-letter:uppercase">{{ group.label }}</h2>
          <p class="text-xs tabular-nums text-muted-foreground">{{ groupTotal(group.total) }}</p>
        </div>
        <div role="list" :aria-label="`Transações de ${group.label}`">
          <TransactionCard v-for="transaction in group.items" :key="transaction.id" :transaction="transaction" />
        </div>
      </section>
      <p v-if="!groups.length" class="py-8 text-center text-sm text-muted-foreground">
        Nenhuma transação encontrada.
      </p>
    </div>

    <div v-if="hasMore" class="mt-4 flex justify-center">
      <Button variant="outline" class="min-h-11" @click="visibleCount += PAGE_SIZE">
        Mostrar mais {{ Math.min(PAGE_SIZE, filteredData.length - visibleCount) }}
      </Button>
    </div>
  </div>
</template>
