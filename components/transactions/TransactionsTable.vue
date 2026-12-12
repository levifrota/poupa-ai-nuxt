<script setup lang="ts" generic="TData, TValue">
import type { ColumnDef, SortingState } from "@tanstack/vue-table";
import {
  FlexRender,
  getCoreRowModel,
  getSortedRowModel,
  useVueTable,
} from "@tanstack/vue-table";

// A busca/filtro é resolvida em DataTable.vue (compartilhada com a
// visualização em cards no mobile), então este componente só cuida da
// ordenação e renderização da tabela para desktop. Recebe todas as linhas
// filtradas e limita a exibição depois de ordenar, para que a ordenação
// considere o conjunto completo e não apenas a primeira página.
const props = defineProps<{
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  visibleCount: number;
}>();

const sorting = ref<SortingState>([{ id: "date", desc: true }]);

const table = useVueTable({
  get data() {
    return props.data;
  },
  get columns() {
    return props.columns;
  },
  getCoreRowModel: getCoreRowModel(),
  getSortedRowModel: getSortedRowModel(),
  state: {
    get sorting() {
      return sorting.value;
    },
  },
  onSortingChange: (updaterOrValue) => {
    sorting.value =
      typeof updaterOrValue === "function"
        ? updaterOrValue(sorting.value)
        : updaterOrValue;
  },
});

const visibleRows = computed(() => table.getRowModel().rows.slice(0, props.visibleCount));

defineExpose({ table });

const ariaSort = (state: false | "asc" | "desc") =>
  state === "asc" ? "ascending" : state === "desc" ? "descending" : "none";

const sortIcon = (state: false | "asc" | "desc") =>
  state === "asc" ? "lucide:arrow-up" : state === "desc" ? "lucide:arrow-down" : "lucide:arrow-up-down";
</script>

<template>
  <div class="border rounded-md">
    <Table>
      <caption class="sr-only">
        Tabela de Transações
      </caption>
      <TableHeader>
        <TableRow v-for="headerGroup in table.getHeaderGroups()" :key="headerGroup.id">
          <TableHead
            v-for="header in headerGroup.headers"
            :key="header.id"
            scope="col"
            :aria-sort="header.column.getCanSort() ? ariaSort(header.column.getIsSorted()) : undefined"
          >
            <template v-if="!header.isPlaceholder">
              <button
                v-if="header.column.getCanSort()"
                type="button"
                class="-mx-2 flex min-h-11 items-center gap-1 rounded-md px-2 font-medium hover:bg-accent"
                @click="header.column.toggleSorting(header.column.getIsSorted() === 'asc')"
              >
                <FlexRender :render="header.column.columnDef.header" :props="header.getContext()" />
                <Icon
                  :name="sortIcon(header.column.getIsSorted())"
                  class="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span class="sr-only">, ordenar</span>
              </button>
              <FlexRender
                v-else
                :render="header.column.columnDef.header"
                :props="header.getContext()"
              />
            </template>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <template v-if="visibleRows.length">
          <TableRow
            v-for="row in visibleRows"
            :key="row.id"
            :data-state="row.getIsSelected() && 'selected'"
          >
            <TableCell v-for="cell in row.getVisibleCells()" :key="cell.id">
              <FlexRender
                :render="cell.column.columnDef.cell"
                :props="cell.getContext()"
              />
            </TableCell>
          </TableRow>
        </template>
        <template v-else>
          <TableRow>
            <TableCell :colspan="columns.length" class="h-24 text-center">
              Nenhuma transação encontrada.
            </TableCell>
          </TableRow>
        </template>
      </TableBody>
    </Table>
  </div>
</template>
