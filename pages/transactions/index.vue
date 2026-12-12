<template>
  <div class="mx-auto w-full max-w-7xl p-0 sm:p-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <h1 class="text-2xl font-bold">Transações</h1>
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div class="order-2 grid grid-cols-3 gap-2 sm:order-none sm:flex">
          <Button
            variant="outline"
            class="h-auto min-h-11 whitespace-normal px-2 text-xs sm:px-4 sm:text-sm"
            aria-label="Exportar CSV das transações"
            :disabled="formattedTransactions.length === 0"
            @click="handleExportCsv"
          >
            Exportar CSV
          </Button>
          <Button
            variant="outline"
            class="h-auto min-h-11 whitespace-normal px-2 text-xs sm:px-4 sm:text-sm"
            @click="isImportCsvDialogOpen = true"
          >
            Importar CSV
          </Button>
          <Button
            variant="outline"
            class="h-auto min-h-11 whitespace-normal px-2 text-xs sm:px-4 sm:text-sm"
            @click="isImportInvoiceDialogOpen = true"
          >
            Importar fatura
          </Button>
        </div>
        <ImportCsvDialog
          :is-open="isImportCsvDialogOpen"
          @update:is-open="(value) => (isImportCsvDialogOpen = value)"
          @imported="fetchTransactions"
        />
        <ImportInvoiceDialog
          :is-open="isImportInvoiceDialogOpen"
          @update:is-open="(value) => (isImportInvoiceDialogOpen = value)"
          @imported="fetchTransactions"
        />
        <UpsertTransactionDialog
          :is-open="isUpsertTransactionDialogOpen"
          :transaction-id="selectedTransaction?.id"
          @update:is-open="handleDialogClose"
          @submit="handleSubmit"
        >
          <DialogTrigger as-child>
            <Button class="min-h-11">Adicionar transação</Button>
          </DialogTrigger>
        </UpsertTransactionDialog>
      </div>
    </div>
    <div v-if="isLoading" class="flex justify-center items-center h-40">
      <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      <span class="ml-2">Carregando transações...</span>
    </div>
    <div v-else-if="error" role="alert" class="text-error-text text-center p-4">
      {{ error }}
    </div>
    <DataTable
      v-else
      :columns="columns"
      :data="formattedTransactions"
      @filtered="(ids) => (visibleIds = ids)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from 'vue';
import DataTable from '@/components/transactions/DataTable.vue';
import UpsertTransactionDialog from '~/components/UpsertTransactionDialog.vue';
import ImportInvoiceDialog from '~/components/ImportInvoiceDialog.vue';
import ImportCsvDialog from '~/components/ImportCsvDialog.vue';
import { Button } from '~/components/ui/button/index.js';
import { DialogTrigger } from '~/components/ui/dialog/index.js';
import { columns, type Transaction } from '~/components/transactions/columns.js';
import { useTransactionsStore } from '~/stores/transactions.js';
import {
  TRANSACTION_CATEGORY_LABELS,
  type Transaction as StoreTransaction,
  type TransactionCategory,
} from '~/constants/transactions.js';
import { deleteTransaction, getTransactions } from '~/service/transactionService.js';
import { useCurrentUser } from 'vuefire';
import { downloadTransactionsCsv } from '~/lib/exportTransactions.js';

const isUpsertTransactionDialogOpen = ref(false);
const isImportInvoiceDialogOpen = ref(false);
const isImportCsvDialogOpen = ref(false);
const selectedTransaction = ref<Transaction | null>(null);
const isLoading = ref(false);
const error = ref<string | null>(null);

definePageMeta({
  middleware: 'auth'
})

useHead({ title: "Transações — Poupa.ai" });

const transactionStore = useTransactionsStore();
const user = useCurrentUser();

async function fetchTransactions() {
  if (!user.value?.uid) {
    error.value = "Usuário não autenticado";
    return;
  }


  try {
    isLoading.value = true;
    error.value = null;
    const transaction = await getTransactions(user.value.uid);
    transactionStore.setTransactions(transaction);
  } catch (err) {
    console.error(err);
    error.value = "Erro ao carregar transações";
  } finally {
    isLoading.value = false;
  }
}

function handleSubmit(data: StoreTransaction) {
  if (data.id) {
    transactionStore.updateTransaction(data);
  } else {
    transactionStore.addTransaction(data);
  }
  fetchTransactions();
}

function handleDialogClose(isOpen: boolean) {
  isUpsertTransactionDialogOpen.value = isOpen;
  if (!isOpen) {
    selectedTransaction.value = null;
  }
}

// Função para lidar com edição de transação
function handleEditTransaction(event: Event) {
  const { transaction } = (event as CustomEvent<{ transaction: Transaction }>).detail;
  selectedTransaction.value = transaction;
  isUpsertTransactionDialogOpen.value = true;
}

// Função para lidar com exclusão de transação
async function handleDeleteTransaction(event: Event) {
  const { transaction } = (event as CustomEvent<{ transaction: Transaction }>).detail;

  if (confirm(`Tem certeza que deseja excluir a transação "${transaction.name}"?`)) {
    try {
      if (!user.value?.uid) {
        console.error("Usuário não autenticado");
        return;
      }

      await deleteTransaction(user.value.uid, transaction.id);
      transactionStore.deleteTransaction(transaction.id);
    } catch (error) {
      console.error("Erro ao excluir transação:", error);
      alert("Erro ao excluir transação. Tente novamente.");
    }
  }
}

// Adicionar event listeners
onMounted(() => {
  window.addEventListener('edit-transaction', handleEditTransaction);
  window.addEventListener('delete-transaction', handleDeleteTransaction);

  fetchTransactions();
});

// Remover event listeners
onUnmounted(() => {
  window.removeEventListener('edit-transaction', handleEditTransaction);
  window.removeEventListener('delete-transaction', handleDeleteTransaction);
});

const formattedTransactions = computed<Transaction[]>(() => {
  if (!transactionStore.transactions) {
    return [];
  }
  return transactionStore.transactions.map((item) => ({
    id: item.id,
    date: item.date,
    name: item.name,
    type: item.type,
    category: TRANSACTION_CATEGORY_LABELS[item.category as TransactionCategory] || item.category,
    paymentMethod: item.paymentMethod,
    amount: item.type === 'EXPENSE' ? -Math.abs(item.amount) : Math.abs(item.amount),
    tags: item.tags,
  }));
});

const visibleIds = ref<string[] | null>(null);

function handleExportCsv() {
  // Exports what the filters currently show, so the file matches the screen.
  const ids = visibleIds.value ? new Set(visibleIds.value) : null;
  downloadTransactionsCsv(
    ids ? transactionStore.transactions.filter((item) => ids.has(item.id)) : transactionStore.transactions
  );
}
</script>

<style scoped>
/* Estilos específicos para esta página podem ser adicionados aqui */
</style>
