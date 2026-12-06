<script setup lang="ts">
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "~/components/ui/dialog/index.js";
import { Button } from "~/components/ui/button/index.js";
import { Input } from "~/components/ui/input/index.js";
import { MoneyInput } from "~/components/ui/money-input/index.js";
import { DatePicker } from "~/components/ui/date-picker/index.js";
import { ScrollArea } from "~/components/ui/scroll-area/index.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select/index.js";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "~/components/ui/table/index.js";
import { ref, computed } from "vue";
import { useCurrentUser } from "vuefire";
import type { TransactionCategory } from "~/constants/transactions.js";
import {
  TRANSACTION_CATEGORY_OPTIONS,
  TransactionType,
  TransactionPaymentMethod,
} from "~/constants/transactions.js";
import { filterInvoiceLines, type ParsedInvoiceTransaction } from "~/lib/parseInvoiceTransaction.js";
import { addTransaction } from "~/service/transactionService.js";

interface EditableInvoiceRow {
  key: string;
  name: string;
  amount: number;
  date: Date;
  category: TransactionCategory;
  selected: boolean;
}

const props = defineProps<{ isOpen: boolean }>();
const emits = defineEmits<{
  (e: "update:isOpen", value: boolean): void;
  (e: "imported"): void;
}>();

const user = useCurrentUser();

const step = ref<"select" | "password" | "review">("select");
const rows = ref<EditableInvoiceRow[]>([]);
const errorMessage = ref<string | null>(null);
const passwordInput = ref("");
const isProcessing = ref(false);
const isImporting = ref(false);

const {
  isExtracting,
  needsPassword,
  passwordError,
  extractText,
  submitPassword,
  reset: resetExtractor,
} = usePdfTextExtractor();

const selectedCount = computed(() => rows.value.filter((row) => row.selected).length);
const allSelected = computed(
  () => rows.value.length > 0 && rows.value.every((row) => row.selected)
);

function resetAll() {
  step.value = "select";
  rows.value = [];
  errorMessage.value = null;
  passwordInput.value = "";
  isProcessing.value = false;
  isImporting.value = false;
  resetExtractor();
}

function handleOpenChange(value: boolean) {
  emits("update:isOpen", value);
  if (!value) resetAll();
}

function handleCancel() {
  emits("update:isOpen", false);
  resetAll();
}

async function processPages(pages: string[]) {
  const rawText = pages.join("\n");
  const filteredText = filterInvoiceLines(rawText);

  if (!filteredText.trim()) {
    errorMessage.value = "Não encontramos lançamentos reconhecíveis nessa fatura.";
    step.value = "select";
    return;
  }

  isProcessing.value = true;
  errorMessage.value = null;

  try {
    const token = await user.value?.getIdToken();
    if (!token) {
      errorMessage.value = "Usuário não autenticado.";
      step.value = "select";
      return;
    }

    const response = await $fetch<{
      transactions: ParsedInvoiceTransaction[];
      invalidCount: number;
    }>("/api/invoices/parse", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: { text: filteredText },
    });

    rows.value = response.transactions.map((transaction, index) => ({
      key: `${index}-${transaction.name}`,
      name: transaction.name,
      amount: transaction.amount,
      date: new Date(`${transaction.date}T00:00:00`),
      category: transaction.category,
      selected: true,
    }));

    if (rows.value.length === 0) {
      errorMessage.value = "Não conseguimos identificar lançamentos nessa fatura.";
      step.value = "select";
      return;
    }

    step.value = "review";
  } catch (err) {
    console.error("Erro ao processar fatura:", err);
    errorMessage.value = "Erro ao processar a fatura. Tente novamente.";
    step.value = "select";
  } finally {
    isProcessing.value = false;
  }
}

async function handleFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = "";
  if (!file) return;

  errorMessage.value = null;
  const pages = await extractText(file);

  if (needsPassword.value) {
    step.value = "password";
    return;
  }

  if (pages) {
    await processPages(pages);
  } else {
    errorMessage.value = "Não foi possível ler o PDF. Verifique se o arquivo não está corrompido.";
  }
}

async function handlePasswordSubmit() {
  const pages = await submitPassword(passwordInput.value);
  passwordInput.value = "";

  if (pages) {
    await processPages(pages);
  }
}

function toggleSelectAll(value: boolean) {
  rows.value = rows.value.map((row) => ({ ...row, selected: value }));
}

function handleSelectAllChange(event: Event) {
  toggleSelectAll((event.target as HTMLInputElement).checked);
}

async function handleConfirmImport() {
  if (!user.value?.uid) {
    errorMessage.value = "Usuário não autenticado.";
    return;
  }

  const selectedRows = rows.value.filter((row) => row.selected);
  if (selectedRows.length === 0) return;

  isImporting.value = true;
  errorMessage.value = null;

  try {
    const userId = user.value.uid;
    for (const row of selectedRows) {
      await addTransaction(userId, {
        name: row.name,
        amount: row.amount,
        type: TransactionType.EXPENSE,
        category: row.category,
        paymentMethod: TransactionPaymentMethod.CREDIT_CARD,
        date: row.date,
      });
    }

    emits("imported");
    emits("update:isOpen", false);
    resetAll();
  } catch (err) {
    console.error("Erro ao importar transações da fatura:", err);
    errorMessage.value = "Erro ao salvar as transações. Tente novamente.";
  } finally {
    isImporting.value = false;
  }
}
</script>

<template>
  <Dialog :open="props.isOpen" @update:open="handleOpenChange">
    <DialogContent class="w-[90%] pt-12 sm:pt-6 sm:w-full min-w-fit sm:min-w-3xl">
      <DialogHeader>
        <DialogTitle>Importar fatura de cartão de crédito</DialogTitle>
        <DialogDescription>
          Envie o PDF da fatura para extrair os lançamentos automaticamente. O arquivo original
          nunca é enviado ou armazenado — apenas o texto das linhas de lançamento é analisado por
          IA, e você revisa tudo antes de confirmar.
        </DialogDescription>
      </DialogHeader>

      <div v-if="errorMessage" role="alert" class="text-sm text-red-500">
        {{ errorMessage }}
      </div>

      <div v-if="step === 'select'" class="space-y-4">
        <label class="block" for="invoice-file-input">
          <span class="mb-2 block text-sm font-medium">Arquivo PDF da fatura</span>
          <input
            id="invoice-file-input"
            type="file"
            accept="application/pdf,.pdf"
            aria-label="Selecionar arquivo PDF da fatura"
            class="block w-full rounded-md border border-input bg-background text-sm file:mr-4 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-secondary-foreground"
            :disabled="isExtracting || isProcessing"
            @change="handleFileChange"
          />
        </label>

        <output v-if="isExtracting || isProcessing" class="block text-sm text-muted-foreground">
          {{ isExtracting ? "Lendo o PDF..." : "Analisando lançamentos com IA..." }}
        </output>
      </div>

      <div v-else-if="step === 'password'" class="space-y-4">
        <p class="text-sm">Esta fatura está protegida por senha.</p>
        <label class="block" for="invoice-password-input">
          <span class="mb-2 block text-sm font-medium">Senha do PDF</span>
          <Input
            id="invoice-password-input"
            v-model="passwordInput"
            type="password"
            autocomplete="off"
            :disabled="isExtracting"
          />
        </label>
        <div v-if="passwordError" role="alert" class="text-sm text-red-500">
          {{ passwordError }}
        </div>
        <Button :disabled="isExtracting || !passwordInput" @click="handlePasswordSubmit">
          {{ isExtracting ? "Verificando..." : "Confirmar senha" }}
        </Button>
      </div>

      <div v-else class="space-y-4">
        <p v-if="rows.length > 0" class="text-sm text-muted-foreground">
          Revise os lançamentos abaixo antes de importar. Nenhuma transação é salva sem sua
          confirmação.
        </p>

        <ScrollArea v-if="rows.length > 0" class="h-[350px] rounded-md border pr-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead class="w-10">
                  <input
                    type="checkbox"
                    aria-label="Selecionar todos os lançamentos"
                    :checked="allSelected"
                    @change="handleSelectAllChange"
                  />
                </TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead class="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="row in rows" :key="row.key">
                <TableCell>
                  <input
                    v-model="row.selected"
                    type="checkbox"
                    :aria-label="`Incluir lançamento ${row.name}`"
                  />
                </TableCell>
                <TableCell>
                  <DatePicker v-model="row.date" />
                </TableCell>
                <TableCell>
                  <Input v-model="row.name" class="min-w-40" :aria-label="`Nome do lançamento ${row.name}`" />
                </TableCell>
                <TableCell>
                  <Select v-model="row.category">
                    <SelectTrigger class="w-40" :aria-label="`Categoria do lançamento ${row.name}`">
                      <SelectValue placeholder="Categoria" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem
                        v-for="option in TRANSACTION_CATEGORY_OPTIONS"
                        :key="option.value"
                        :value="option.value"
                      >
                        {{ option.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell class="text-right">
                  <MoneyInput
                    class="w-32"
                    :model-value="row.amount"
                    @update:model-value="(value) => (row.amount = value ?? 0)"
                  />
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </ScrollArea>
      </div>

      <DialogFooter v-if="step !== 'password'">
        <Button variant="outline" :disabled="isImporting" @click="handleCancel">
          Cancelar
        </Button>
        <Button
          v-if="step === 'review'"
          :disabled="isImporting || selectedCount === 0"
          @click="handleConfirmImport"
        >
          {{ isImporting ? "Importando..." : `Importar (${selectedCount})` }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
