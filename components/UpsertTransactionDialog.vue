<script setup lang="ts">
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "~/components/ui/dialog/index.js";
import { Button } from "~/components/ui/button/index.js";
import { MoneyInput } from "~/components/ui/money-input/index.js";
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "~/components/ui/form/index.js";
import { Input } from "~/components/ui/input/index.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select/index.js";
import {
  TRANSACTION_CATEGORY_OPTIONS,
  TRANSACTION_PAYMENT_METHOD_OPTIONS,
  TRANSACTION_TYPE_OPTIONS,
  RECURRENCE_FREQUENCY_OPTIONS,
  TransactionCategory,
  TransactionPaymentMethod,
  TransactionType,
  RecurrenceFrequency,
} from "~/constants/transactions.js";
import { DatePicker } from "~/components/ui/date-picker/index.js";
import { useForm } from "vee-validate";
import { toTypedSchema } from "@vee-validate/zod";
import * as z from "zod";
import { computed, watch, watchEffect, ref, onMounted } from "vue";
import { useTransactionsStore } from "~/stores/transactions.js";
import { useAccountsStore } from "~/stores/accounts.js";
import { getAccounts } from "~/service/accountService.js";
import { addTransaction, updateTransaction } from "~/service/transactionService.js";
import { calculateNextOccurrenceDate } from "~/lib/recurrence.js";
import { removeUndefined } from "~/lib/utils.js";
import { useCurrentUser } from "vuefire";

const transactionsStore = useTransactionsStore();
const accountsStore = useAccountsStore();
const user = useCurrentUser();

async function fetchAccounts() {
  if (!user.value?.uid) return;
  try {
    const accounts = await getAccounts(user.value.uid);
    accountsStore.setAccounts(accounts);
  } catch (error) {
    console.error("Erro ao carregar contas:", error);
  }
}

onMounted(fetchAccounts);

const props = defineProps<{
  isOpen: boolean;
  defaultValues?: Partial<FormSchema>;
  transactionId?: string;
}>();

const emits = defineEmits(["update:isOpen", "submit"]);

const validationSchema = z
  .object({
    name: z
      .string({ required_error: "O nome é obrigatório." })
      .trim()
      .min(1, { message: "O nome é obrigatório." }),
    amount: z
      .number({ required_error: "O valor é obrigatório." })
      .positive({ message: "Informe um valor maior que zero." }),
    type: z.nativeEnum(TransactionType, { required_error: "Escolha o tipo." }),
    category: z.nativeEnum(TransactionCategory, {
      required_error: "Escolha a categoria.",
    }),
    paymentMethod: z.nativeEnum(TransactionPaymentMethod, {
      required_error: "Escolha o método de pagamento.",
    }),
    date: z.date({ required_error: "A data é obrigatória." }),
    tags: z.string().optional(),
    isRecurring: z.boolean().optional(),
    recurrenceFrequency: z.nativeEnum(RecurrenceFrequency).optional(),
    isBill: z.boolean().optional(),
    dueDate: z.date().optional(),
    isPaid: z.boolean().optional(),
    accountId: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.isRecurring && !data.recurrenceFrequency) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recurrenceFrequency"],
        message: "Escolha a frequência da recorrência.",
      });
    }
    if (data.isBill && !data.dueDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dueDate"],
        message: "Informe a data de vencimento.",
      });
    }
  });

type FormSchema = z.infer<typeof validationSchema>;

// Fields that live inside "Mais opções"; an error in one of them must reveal the section.
const MORE_FIELDS = [
  "date",
  "paymentMethod",
  "accountId",
  "tags",
  "recurrenceFrequency",
  "dueDate",
  "isPaid",
];

const TYPE_ICONS: Record<string, string> = {
  EXPENSE: "lucide:trending-down",
  DEPOSIT: "lucide:piggy-bank",
  INVESTMENT: "lucide:trending-up",
};

/** Remembered for the current session only, so repeated entries need fewer taps. */
const lastUsed: Partial<Record<TransactionType, Partial<FormSchema>>> = {};

function baseValues(): Partial<FormSchema> {
  return {
    amount: 0,
    type: TransactionType.EXPENSE,
    paymentMethod: TransactionPaymentMethod.OTHER,
    date: new Date(),
    isRecurring: false,
    isBill: false,
  };
}

const { handleSubmit, resetForm, setValues, setFieldValue, values } = useForm({
  validationSchema: toTypedSchema(validationSchema),
  initialValues: baseValues(),
});

const isSubmitting = ref(false);
const submitError = ref<string | null>(null);
const showMore = ref(false);

const isUpdate = computed(() => !!props.transactionId);
const moreOptionsId = "transaction-more-options";

// "Today" must be recomputed on every open; the component can stay mounted across midnight.
watch(
  () => props.isOpen,
  (isOpen) => {
    if (!isOpen) return;
    submitError.value = null;
    if (props.transactionId) return;

    const type = props.defaultValues?.type ?? TransactionType.EXPENSE;
    resetForm({
      values: {
        ...baseValues(),
        type,
        ...lastUsed[type],
        ...props.defaultValues,
        date: props.defaultValues?.date ?? new Date(),
      },
    });
    showMore.value = false;
  }
);

watchEffect(() => {
  if (props.transactionId) {
    const transaction = transactionsStore.transactions.find((t) => t.id === props.transactionId);
    if (transaction) {
      setValues({ ...transaction, tags: (transaction.tags ?? []).join(", ") });
      // Editing: show the section when something in it is already filled in.
      showMore.value = Boolean(
        transaction.isRecurring || transaction.isBill || transaction.tags?.length || transaction.accountId
      );
    }
  } else if (props.defaultValues) {
    setValues(props.defaultValues);
  }
});

const tagList = computed(() =>
  (values.tags ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
);
const tagDraft = ref("");

function setTags(tags: string[]) {
  setFieldValue("tags", tags.join(", "));
}

function commitTags(raw: string) {
  const next = [...tagList.value];
  for (const part of raw.split(",")) {
    const tag = part.trim();
    if (tag && !next.includes(tag)) next.push(tag);
  }
  setTags(next);
}

function addTag() {
  const draft = tagDraft.value;
  tagDraft.value = "";
  commitTags(draft);
}

// A comma typed or pasted into the field closes the tag before it.
watch(tagDraft, (value) => {
  const lastComma = value.lastIndexOf(",");
  if (lastComma === -1) return;
  commitTags(value.slice(0, lastComma));
  tagDraft.value = value.slice(lastComma + 1).trimStart();
});

function removeTag(tag: string) {
  setTags(tagList.value.filter((item) => item !== tag));
}

function handleTagKeydown(event: KeyboardEvent) {
  if (event.key === "Enter" || event.key === ",") {
    event.preventDefault();
    addTag();
  } else if (event.key === "Backspace" && !tagDraft.value && tagList.value.length > 0) {
    removeTag(tagList.value[tagList.value.length - 1]);
  }
}

const onSubmit = handleSubmit(
  async (formValues) => {
    submitError.value = null;
    try {
      isSubmitting.value = true;

      if (!user.value?.uid) {
        submitError.value = "Sua sessão expirou. Entre novamente para salvar.";
        return;
      }

      const userId = user.value.uid;
      addTag();
      const tags = (formValues.tags ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
      const dataToSave = removeUndefined({
        ...formValues,
        tags,
        ...(formValues.isRecurring &&
          formValues.recurrenceFrequency && {
            nextOccurrenceDate: calculateNextOccurrenceDate(
              formValues.date,
              formValues.recurrenceFrequency
            ),
          }),
        ...(formValues.isBill && formValues.dueDate && { isPaid: Boolean(formValues.isPaid) }),
      });

      if (props.transactionId) {
        await updateTransaction(userId, props.transactionId, dataToSave);
      } else {
        await addTransaction(userId, dataToSave);
        lastUsed[formValues.type] = {
          category: formValues.category,
          paymentMethod: formValues.paymentMethod,
          accountId: formValues.accountId,
        };
      }

      emits("submit", { ...dataToSave, id: props.transactionId });
      emits("update:isOpen", false);
      resetForm();
    } catch (error) {
      console.error("Erro ao salvar transação:", error);
      submitError.value = "Não foi possível salvar a transação. Verifique sua conexão e tente de novo.";
    } finally {
      isSubmitting.value = false;
    }
  },
  ({ errors }) => {
    if (Object.keys(errors).some((field) => MORE_FIELDS.includes(field))) showMore.value = true;
  }
);

const toggleFlag = (event: Event, update: ((value: boolean) => void) | undefined) => {
  update?.((event.target as HTMLInputElement).checked);
};

const onIsBillChange = (event: Event, update: ((value: boolean) => void) | undefined) => {
  const checked = (event.target as HTMLInputElement).checked;
  update?.(checked);
  // The picker displays today by default; store it so the saved value matches what is shown.
  if (checked && !values.dueDate) setFieldValue("dueDate", new Date());
};
</script>

<template>
  <Dialog :open="props.isOpen" @update:open="(value) => emits('update:isOpen', value)">
    <slot />
    <DialogContent class="flex max-h-[92dvh] w-[calc(100%-1rem)] flex-col gap-0 p-0 sm:max-w-lg">
      <DialogHeader class="px-5 pb-3 pt-5 text-left">
        <DialogTitle>{{ isUpdate ? "Editar transação" : "Adicionar transação" }}</DialogTitle>
        <DialogDescription>Valor, nome e categoria bastam. O resto é opcional.</DialogDescription>
      </DialogHeader>

      <form class="flex min-h-0 flex-1 flex-col" novalidate @submit="onSubmit">
        <div class="space-y-5 overflow-y-auto px-5 pb-4">
          <FormField v-slot="{ componentField }" name="type">
            <FormItem>
              <fieldset>
                <legend class="mb-2 text-sm font-medium">Tipo</legend>
                <div class="grid grid-cols-3 gap-2">
                  <label v-for="option in TRANSACTION_TYPE_OPTIONS" :key="option.value" class="relative block">
                    <input
                      type="radio"
                      name="transaction-type"
                      class="peer sr-only"
                      :value="option.value"
                      :checked="componentField.modelValue === option.value"
                      @change="componentField['onUpdate:modelValue']?.(option.value)"
                    />
                    <span
                      class="flex min-h-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-input px-1 text-xs font-medium sm:flex-row sm:gap-2 sm:text-sm peer-checked:border-primary peer-checked:bg-primary peer-checked:font-bold peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2"
                    >
                      <Icon :name="TYPE_ICONS[option.value]" class="h-5 w-5" aria-hidden="true" />
                      {{ option.label }}
                    </span>
                  </label>
                </div>
              </fieldset>
              <FormMessage />
            </FormItem>
          </FormField>

          <FormField v-slot="{ componentField }" name="amount">
            <FormItem>
              <FormLabel>Valor</FormLabel>
              <FormControl>
                <MoneyInput
                  class="h-14 text-2xl font-bold tabular-nums"
                  inputmode="numeric"
                  autocomplete="off"
                  :model-value="componentField.modelValue || 0"
                  @update:model-value="componentField['onUpdate:modelValue']"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>

          <FormField v-slot="{ componentField }" name="name">
            <FormItem>
              <FormLabel>Nome</FormLabel>
              <FormControl>
                <Input
                  class="h-11"
                  placeholder="Ex.: Mercado, Salário, Aluguel"
                  autocomplete="off"
                  v-bind="componentField"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>

          <FormField v-slot="{ componentField }" name="category">
            <FormItem>
              <FormLabel>Categoria</FormLabel>
              <Select v-bind="componentField">
                <FormControl>
                  <SelectTrigger class="min-h-11 w-full">
                    <SelectValue placeholder="Escolha a categoria" />
                  </SelectTrigger>
                </FormControl>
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
              <FormMessage />
            </FormItem>
          </FormField>

          <div>
            <button
              type="button"
              class="flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-primary underline-offset-4 hover:underline"
              :aria-expanded="showMore"
              :aria-controls="moreOptionsId"
              @click="showMore = !showMore"
            >
              <Icon
                :name="showMore ? 'lucide:chevron-up' : 'lucide:chevron-down'"
                class="h-4 w-4"
                aria-hidden="true"
              />
              Mais opções
              <span class="font-normal text-muted-foreground">(data, pagamento, tags, recorrência)</span>
            </button>

            <div v-show="showMore" :id="moreOptionsId" class="mt-3 space-y-5 rounded-lg border p-4">
              <FormField v-slot="{ componentField }" name="date">
                <FormItem class="flex flex-col">
                  <FormLabel>Data</FormLabel>
                  <FormControl>
                    <DatePicker
                      class="w-full"
                      :model-value="componentField.modelValue || new Date()"
                      @update:model-value="
                        (value) => componentField['onUpdate:modelValue']?.(value || new Date())
                      "
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              </FormField>

              <FormField v-slot="{ componentField }" name="paymentMethod">
                <FormItem>
                  <FormLabel>Método de pagamento</FormLabel>
                  <Select v-bind="componentField">
                    <FormControl>
                      <SelectTrigger class="min-h-11 w-full">
                        <SelectValue placeholder="Método de pagamento" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem
                        v-for="option in TRANSACTION_PAYMENT_METHOD_OPTIONS"
                        :key="option.value"
                        :value="option.value"
                      >
                        {{ option.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              </FormField>

              <FormField v-if="accountsStore.accounts.length > 0" v-slot="{ componentField }" name="accountId">
                <FormItem>
                  <FormLabel>Conta</FormLabel>
                  <Select v-bind="componentField">
                    <FormControl>
                      <SelectTrigger class="min-h-11 w-full">
                        <SelectValue placeholder="Conta (opcional)" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem v-for="account in accountsStore.accounts" :key="account.id" :value="account.id">
                        {{ account.name }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              </FormField>

              <FormField name="tags">
                <FormItem>
                  <FormLabel for="tag-input">Tags</FormLabel>
                  <div v-if="tagList.length" class="flex flex-wrap gap-2" role="list" aria-label="Tags adicionadas">
                    <span
                      v-for="tag in tagList"
                      :key="tag"
                      role="listitem"
                      class="inline-flex items-center gap-1 rounded-full bg-secondary py-1 pl-3 pr-1 text-sm text-secondary-foreground"
                    >
                      {{ tag }}
                      <button
                        type="button"
                        class="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-background/60"
                        :aria-label="`Remover tag ${tag}`"
                        @click="removeTag(tag)"
                      >
                        <Icon name="lucide:x" class="h-4 w-4" aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                  <Input
                    id="tag-input"
                    v-model="tagDraft"
                    aria-label="Tags"
                    class="h-11"
                    placeholder="Digite e aperte Enter"
                    aria-describedby="tags-hint"
                    autocomplete="off"
                    @keydown="handleTagKeydown"
                    @blur="addTag"
                  />
                  <p id="tags-hint" class="text-sm text-muted-foreground">
                    Enter ou vírgula adiciona a tag.
                  </p>
                </FormItem>
              </FormField>

              <FormField v-slot="{ componentField, value }" name="isRecurring">
                <FormItem class="flex min-h-11 items-center gap-3">
                  <FormControl>
                    <input
                      id="isRecurring"
                      type="checkbox"
                      aria-label="Transação recorrente"
                      class="h-5 w-5 rounded border-input accent-primary"
                      :checked="Boolean(value)"
                      @change="(event) => toggleFlag(event, componentField['onUpdate:modelValue'])"
                    />
                  </FormControl>
                  <FormLabel for="isRecurring" class="mb-0">Transação recorrente</FormLabel>
                </FormItem>
              </FormField>

              <FormField v-if="values.isRecurring" v-slot="{ componentField }" name="recurrenceFrequency">
                <FormItem>
                  <FormLabel>Frequência</FormLabel>
                  <Select v-bind="componentField">
                    <FormControl>
                      <SelectTrigger class="min-h-11 w-full">
                        <SelectValue placeholder="Semanal, mensal ou anual" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem
                        v-for="option in RECURRENCE_FREQUENCY_OPTIONS"
                        :key="option.value"
                        :value="option.value"
                      >
                        {{ option.label }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              </FormField>

              <FormField v-slot="{ componentField, value }" name="isBill">
                <FormItem class="flex min-h-11 items-center gap-3">
                  <FormControl>
                    <input
                      id="isBill"
                      type="checkbox"
                      aria-label="Conta a pagar"
                      class="h-5 w-5 rounded border-input accent-primary"
                      :checked="Boolean(value)"
                      @change="(event) => onIsBillChange(event, componentField['onUpdate:modelValue'])"
                    />
                  </FormControl>
                  <FormLabel for="isBill" class="mb-0">Conta a pagar</FormLabel>
                </FormItem>
              </FormField>

              <FormField v-if="values.isBill" v-slot="{ componentField }" name="dueDate">
                <FormItem class="flex flex-col">
                  <FormLabel>Data de vencimento</FormLabel>
                  <FormControl>
                    <DatePicker
                      class="w-full"
                      :model-value="componentField.modelValue || new Date()"
                      @update:model-value="
                        (value) => componentField['onUpdate:modelValue']?.(value || new Date())
                      "
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              </FormField>

              <FormField v-if="values.isBill" v-slot="{ componentField, value }" name="isPaid">
                <FormItem class="flex min-h-11 items-center gap-3">
                  <FormControl>
                    <input
                      id="isPaid"
                      type="checkbox"
                      class="h-5 w-5 rounded border-input accent-primary"
                      :checked="Boolean(value)"
                      @change="(event) => toggleFlag(event, componentField['onUpdate:modelValue'])"
                    />
                  </FormControl>
                  <FormLabel for="isPaid" class="mb-0">Já paga</FormLabel>
                </FormItem>
              </FormField>
            </div>
          </div>

          <p v-if="submitError" role="alert" class="rounded-md bg-destructive/10 p-3 text-sm text-error-text">
            {{ submitError }}
          </p>
        </div>

        <DialogFooter class="flex-col-reverse gap-2 border-t px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row">
          <DialogClose as-child>
            <Button class="min-h-11" type="button" variant="outline" :disabled="isSubmitting">
              Cancelar
            </Button>
          </DialogClose>
          <Button class="min-h-11" type="submit" :disabled="isSubmitting">
            {{ isSubmitting ? "Salvando..." : isUpdate ? "Salvar alterações" : "Adicionar" }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
