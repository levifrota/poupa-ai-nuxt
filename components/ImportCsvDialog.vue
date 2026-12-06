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
import {
  TRANSACTION_CATEGORY_OPTIONS,
  TRANSACTION_TYPE_OPTIONS,
  type TransactionCategory,
  type TransactionPaymentMethod,
  type TransactionType,
} from "~/constants/transactions.js";
import {
  MAX_CSV_FILE_BYTES,
  MAX_CSV_ROWS,
  buildImportRows,
  detectFormat,
  detectMapping,
  findDuplicateRows,
  missingRequiredFields,
  parseCsvText,
  type CsvField,
  type CsvFormat,
  type CsvMapping,
  type CsvTable,
} from "~/lib/importTransactions.js";
import { addTransactionsBatch } from "~/service/transactionService.js";
import { useTransactionsStore } from "~/stores/transactions.js";
import { useFormatCurrency } from "~/composables/useFormatCurrency.js";

interface EditableCsvRow {
  rowNumber: number;
  name: string;
  amount: number;
  type: TransactionType;
  category: TransactionCategory;
  paymentMethod: TransactionPaymentMethod;
  date: string;
  tags: string[];
  warnings: string[];
  isDuplicate: boolean;
  selected: boolean;
}

const props = defineProps<{ isOpen: boolean }>();
const emits = defineEmits<{
  (e: "update:isOpen", value: boolean): void;
  (e: "imported"): void;
}>();

const FIELD_LABELS: Record<CsvField, string> = {
  date: "Data",
  name: "Nome / descrição",
  amount: "Valor",
  type: "Tipo (opcional)",
  category: "Categoria (opcional)",
  paymentMethod: "Método de pagamento (opcional)",
  tags: "Tags (opcional)",
};
const NONE = "none";

const user = useCurrentUser();
const transactionsStore = useTransactionsStore();
const { formatCurrency } = useFormatCurrency();

const step = ref<"select" | "mapping" | "review">("select");
const table = ref<CsvTable | null>(null);
const format = ref<CsvFormat>("generic");
const mapping = ref<CsvMapping>({});
const rows = ref<EditableCsvRow[]>([]);
const errorMessage = ref<string | null>(null);
const noticeMessage = ref<string | null>(null);
const isImporting = ref(false);

const missingFields = computed(() => missingRequiredFields(mapping.value));
const selectedCount = computed(() => rows.value.filter((row) => row.selected).length);
const allSelected = computed(() => rows.value.length > 0 && rows.value.every((row) => row.selected));

function resetAll() {
  step.value = "select";
  table.value = null;
  mapping.value = {};
  rows.value = [];
  errorMessage.value = null;
  noticeMessage.value = null;
  isImporting.value = false;
}

function handleOpenChange(value: boolean) {
  emits("update:isOpen", value);
  if (!value) resetAll();
}

function buildReview() {
  if (!table.value) return;

  const result = buildImportRows(table.value, mapping.value, format.value);
  if (result.rows.length === 0) {
    errorMessage.value =
      result.errors.length > 0
        ? `Nenhuma linha válida. Primeiro erro: linha ${result.errors[0].rowNumber}, ${result.errors[0].message}.`
        : "Nenhuma linha válida encontrada no arquivo.";
    return;
  }

  const duplicates = findDuplicateRows(result.rows, transactionsStore.transactions);
  rows.value = result.rows.map((row) => ({
    ...row,
    isDuplicate: duplicates.has(row.rowNumber),
    selected: !duplicates.has(row.rowNumber),
  }));

  const notes: string[] = [];
  if (result.errors.length > 0) {
    notes.push(
      `${result.errors.length} linha(s) com erro foram ignoradas (${result.errors
        .slice(0, 3)
        .map((error) => `linha ${error.rowNumber}: ${error.message}`)
        .join("; ")}${result.errors.length > 3 ? "; ..." : ""}).`
    );
  }
  if (result.ignoredCount > 0) {
    notes.push(`${result.ignoredCount} linha(s) de pagamento ou estorno foram ignoradas.`);
  }
  if (table.value.rows.length > MAX_CSV_ROWS) {
    notes.push(`Apenas as primeiras ${MAX_CSV_ROWS} linhas foram lidas.`);
  }
  noticeMessage.value = notes.join(" ") || null;
  errorMessage.value = null;
  step.value = "review";
}

async function handleFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = "";
  if (!file) return;

  errorMessage.value = null;

  if (file.size > MAX_CSV_FILE_BYTES) {
    errorMessage.value = "O arquivo é grande demais. O limite é de 5 MB.";
    return;
  }

  try {
    const parsed = parseCsvText(await file.text());
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      errorMessage.value = "O arquivo está vazio ou não tem linhas de dados.";
      return;
    }

    table.value = parsed;
    format.value = detectFormat(parsed.headers);
    mapping.value = detectMapping(parsed.headers);

    if (missingRequiredFields(mapping.value).length === 0) {
      buildReview();
    } else {
      step.value = "mapping";
    }
  } catch {
    errorMessage.value = "Não foi possível ler o arquivo CSV.";
  }
}

function setMapping(field: CsvField, value: string) {
  const { [field]: _removed, ...rest } = mapping.value;
  mapping.value = value === NONE ? rest : { ...rest, [field]: Number(value) };
}

function handleSelectAllChange(event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  rows.value = rows.value.map((row) => ({ ...row, selected: checked }));
}

async function handleConfirmImport() {
  if (!user.value?.uid) {
    errorMessage.value = "Usuário não autenticado.";
    return;
  }

  const selected = rows.value.filter((row) => row.selected);
  if (selected.length === 0) return;

  isImporting.value = true;
  errorMessage.value = null;

  try {
    const result = await addTransactionsBatch(
      user.value.uid,
      selected.map((row) => ({
        name: row.name.trim() || "Sem nome",
        amount: row.amount,
        type: row.type,
        category: row.category,
        paymentMethod: row.paymentMethod,
        date: new Date(`${row.date}T00:00:00`),
        ...(row.tags.length > 0 && { tags: row.tags }),
      }))
    );

    if (result.failed) {
      errorMessage.value = `Foram salvas ${result.saved} de ${selected.length} transações antes de um erro. Confira a lista antes de tentar novamente.`;
      if (result.saved > 0) emits("imported");
      return;
    }

    emits("imported");
    emits("update:isOpen", false);
    resetAll();
  } finally {
    isImporting.value = false;
  }
}
</script>

<template>
  <Dialog :open="props.isOpen" @update:open="handleOpenChange">
    <DialogContent class="w-[90%] pt-12 sm:pt-6 sm:w-full min-w-fit sm:min-w-3xl">
      <DialogHeader>
        <DialogTitle>Importar transações de um CSV</DialogTitle>
        <DialogDescription>
          Aceita o CSV exportado pelo app, o extrato do cartão Nubank e arquivos genéricos com
          colunas de data, descrição e valor. O arquivo é lido no seu navegador e você revisa tudo
          antes de importar.
        </DialogDescription>
      </DialogHeader>

      <div v-if="errorMessage" role="alert" class="text-sm text-red-500">
        {{ errorMessage }}
      </div>
      <output v-if="noticeMessage" class="block text-sm text-muted-foreground">
        {{ noticeMessage }}
      </output>

      <div v-if="step === 'select'" class="space-y-4">
        <label class="block" for="csv-file-input">
          <span class="mb-2 block text-sm font-medium">Arquivo CSV (até 5 MB e {{ MAX_CSV_ROWS }} linhas)</span>
          <input
            id="csv-file-input"
            type="file"
            accept=".csv,text/csv"
            class="block w-full rounded-md border border-input bg-background text-sm file:mr-4 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-secondary-foreground"
            @change="handleFileChange"
          />
        </label>
      </div>

      <div v-else-if="step === 'mapping' && table" class="space-y-4">
        <p class="text-sm">
          Não reconhecemos todas as colunas. Indique qual coluna do arquivo corresponde a cada
          campo.
        </p>
        <div class="grid gap-3 sm:grid-cols-2">
          <label v-for="(label, field) in FIELD_LABELS" :key="field" class="block text-sm">
            <span class="mb-1 block font-medium">{{ label }}</span>
            <Select
              :model-value="mapping[field] === undefined ? NONE : String(mapping[field])"
              @update:model-value="(value) => setMapping(field, String(value))"
            >
              <SelectTrigger :aria-label="`Coluna para ${label}`">
                <SelectValue placeholder="Escolha uma coluna" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem :value="NONE">Nenhuma</SelectItem>
                <SelectItem
                  v-for="(header, index) in table.headers"
                  :key="index"
                  :value="String(index)"
                >
                  {{ header || `Coluna ${index + 1}` }}
                </SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>
        <p v-if="missingFields.length > 0" role="alert" class="text-sm text-red-500">
          Falta escolher: {{ missingFields.map((field) => FIELD_LABELS[field]).join(", ") }}.
        </p>
        <Button :disabled="missingFields.length > 0" @click="buildReview">Continuar</Button>
      </div>

      <div v-else-if="step === 'review'" class="space-y-4">
        <p class="text-sm text-muted-foreground">
          Revise os lançamentos. Possíveis duplicados vêm desmarcados. Nada é salvo sem sua
          confirmação.
        </p>

        <ScrollArea class="h-[350px] rounded-md border pr-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead class="w-10">
                  <input
                    type="checkbox"
                    aria-label="Selecionar todas as linhas"
                    :checked="allSelected"
                    @change="handleSelectAllChange"
                  />
                </TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead class="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="row in rows" :key="row.rowNumber">
                <TableCell>
                  <input
                    v-model="row.selected"
                    type="checkbox"
                    :aria-label="`Incluir linha ${row.rowNumber}: ${row.name}`"
                  />
                </TableCell>
                <TableCell>{{ row.date.split("-").reverse().join("/") }}</TableCell>
                <TableCell>
                  <Input
                    v-model="row.name"
                    class="min-w-40"
                    :aria-label="`Nome da linha ${row.rowNumber}`"
                  />
                  <p v-if="row.isDuplicate" class="mt-1 text-xs text-amber-600">
                    Possível duplicado
                  </p>
                  <p v-for="warning in row.warnings" :key="warning" class="mt-1 text-xs text-muted-foreground">
                    {{ warning }}
                  </p>
                </TableCell>
                <TableCell>
                  <Select v-model="row.type">
                    <SelectTrigger class="w-36" :aria-label="`Tipo da linha ${row.rowNumber}`">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem
                        v-for="option in TRANSACTION_TYPE_OPTIONS"
                        :key="option.value"
                        :value="option.value"
                      >
                        {{ option.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Select v-model="row.category">
                    <SelectTrigger class="w-40" :aria-label="`Categoria da linha ${row.rowNumber}`">
                      <SelectValue />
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
                <TableCell class="text-right">{{ formatCurrency(row.amount) }}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </ScrollArea>
      </div>

      <DialogFooter>
        <Button variant="outline" :disabled="isImporting" @click="handleOpenChange(false)">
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
