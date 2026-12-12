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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select/index.js";
import { ref, computed } from "vue";
import { useCurrentUser } from "vuefire";
import type { TransactionCategory } from "~/constants/transactions.js";
import {
  TRANSACTION_CATEGORY_OPTIONS,
  TransactionType,
  TransactionPaymentMethod,
} from "~/constants/transactions.js";
import { MAX_INVOICE_FILE_BYTES, parseInvoiceText } from "~/lib/parseInvoiceTransaction.js";
import { addTransactionsBatch } from "~/service/transactionService.js";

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
const noticeMessage = ref<string | null>(null);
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

// Bumped on every reset or new extraction so results from a superseded one are ignored.
let sessionId = 0;

function resetAll() {
  sessionId += 1;
  step.value = "select";
  rows.value = [];
  errorMessage.value = null;
  noticeMessage.value = null;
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
  isProcessing.value = true;
  errorMessage.value = null;
  noticeMessage.value = null;

  try {
    // Everything stays in the browser: no invoice text is sent to any server.
    const result = parseInvoiceText(pages.join("\n"));

    rows.value = result.transactions.map((transaction, index) => ({
      key: `${index}-${transaction.name}`,
      name: transaction.name,
      amount: transaction.amount,
      date: new Date(`${transaction.date}T00:00:00`),
      category: transaction.category,
      selected: true,
    }));

    if (rows.value.length === 0) {
      errorMessage.value = "Não encontramos lançamentos reconhecíveis nessa fatura.";
      step.value = "select";
      return;
    }

    const skipped = result.invalidCount + result.ignoredCount;
    if (skipped > 0) {
      noticeMessage.value = `${skipped} linha(s) foram ignoradas (pagamentos, estornos, totais ou linhas ilegíveis). Confira se nada importante ficou de fora.`;
    }

    step.value = "review";
  } catch (err) {
    console.error("Erro ao processar fatura:", err instanceof Error ? err.message : err);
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

  if (file.size > MAX_INVOICE_FILE_BYTES) {
    errorMessage.value = "O PDF é grande demais. O limite é de 10 MB.";
    return;
  }

  const session = ++sessionId;
  const pages = await extractText(file);
  if (session !== sessionId) return;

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
  const session = ++sessionId;
  const pages = await submitPassword(passwordInput.value);
  if (session !== sessionId) return;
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
    const result = await addTransactionsBatch(
      userId,
      selectedRows.map((row) => ({
        name: row.name,
        amount: row.amount,
        type: TransactionType.EXPENSE,
        category: row.category,
        paymentMethod: TransactionPaymentMethod.CREDIT_CARD,
        date: row.date,
      }))
    );

    if (result.failed) {
      errorMessage.value = `Foram salvas ${result.saved} de ${selectedRows.length} transações antes de um erro. Revise a lista de transações antes de tentar novamente.`;
      if (result.saved > 0) emits("imported");
      return;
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
    <DialogContent
      class="flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] flex-col gap-4 p-4 sm:max-h-[90dvh] sm:max-w-3xl sm:p-6"
    >
     <div class="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
      <DialogHeader class="pr-10 text-left">
        <DialogTitle>Importar fatura de cartão de crédito</DialogTitle>
        <DialogDescription>
          Envie o PDF da fatura para extrair os lançamentos. Tudo é processado no seu
          navegador: o arquivo e o texto da fatura não são enviados nem armazenados em nenhum
          servidor, e você revisa tudo antes de confirmar.
        </DialogDescription>
      </DialogHeader>

      <div v-if="errorMessage" role="alert" class="text-sm text-error-text">
        {{ errorMessage }}
      </div>
      <output v-if="noticeMessage" class="block text-sm text-muted-foreground">
        {{ noticeMessage }}
      </output>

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
          {{ isExtracting ? "Lendo o PDF..." : "Identificando lançamentos..." }}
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
        <div v-if="passwordError" role="alert" class="text-sm text-error-text">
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

        <label v-if="rows.length > 0" class="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            class="size-5 accent-primary"
            :checked="allSelected"
            @change="handleSelectAllChange"
          />
          Selecionar todos os lançamentos
        </label>

        <div v-if="rows.length > 0" role="list" aria-label="Lançamentos encontrados na fatura" class="space-y-3">
          <div
            v-for="row in rows"
            :key="row.key"
            role="listitem"
            class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-md border p-3 md:grid-cols-[auto_10rem_minmax(0,1fr)_11rem_8.5rem]"
          >
            <input
              v-model="row.selected"
              type="checkbox"
              class="size-5 accent-primary md:order-1"
              :aria-label="`Incluir lançamento ${row.name}`"
            />
            <Input v-model="row.name" class="md:order-3" :aria-label="`Nome do lançamento ${row.name}`" />
            <div class="col-span-2 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 md:contents">
              <DatePicker v-model="row.date" class="w-full min-w-0 md:order-2 sm:w-full" />
              <Select v-model="row.category">
                <SelectTrigger class="w-full md:order-4" :aria-label="`Categoria do lançamento ${row.name}`">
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
              <MoneyInput
                class="min-[400px]:col-span-2 md:order-5 md:col-span-1"
                :aria-label="`Valor do lançamento ${row.name}`"
                :model-value="row.amount"
                @update:model-value="(value) => (row.amount = value ?? 0)"
              />
            </div>
          </div>
        </div>
      </div>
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
