<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useCurrentUser } from "vuefire";
import { Button } from "~/components/ui/button/index.js";
import { MoneyInput } from "~/components/ui/money-input/index.js";
import { TRANSACTION_CATEGORY_OPTIONS, type TransactionCategory } from "~/constants/transactions.js";
import { getBudgets, setBudget } from "~/service/budgetService.js";
import { useBudgetsStore } from "~/stores/budgets.js";

const user = useCurrentUser();
const budgetsStore = useBudgetsStore();

const isLoading = ref(false);
const isSaving = ref(false);
const loadError = ref<string | null>(null);
const saveError = ref<string | null>(null);
const savedMessage = ref<string | null>(null);

// Edits stay in a draft until the user presses "Salvar", so typing never writes to the database.
const draft = ref<Record<string, number>>({});

function syncDraft() {
  draft.value = Object.fromEntries(
    TRANSACTION_CATEGORY_OPTIONS.map((option) => [option.value, budgetsStore.getBudgetFor(option.value) ?? 0])
  );
}

const changedCategories = computed(() =>
  TRANSACTION_CATEGORY_OPTIONS.map((option) => option.value).filter(
    (category) => (draft.value[category] ?? 0) !== (budgetsStore.getBudgetFor(category) ?? 0)
  )
);
const hasChanges = computed(() => changedCategories.value.length > 0);

async function fetchBudgets() {
  if (!user.value?.uid) return;

  try {
    isLoading.value = true;
    loadError.value = null;
    budgetsStore.setBudgets(await getBudgets(user.value.uid));
    syncDraft();
  } catch (error) {
    console.error("Erro ao carregar orçamentos:", error);
    loadError.value = "Não foi possível carregar seus orçamentos. Atualize a página para tentar de novo.";
  } finally {
    isLoading.value = false;
  }
}

async function handleSave() {
  if (!user.value?.uid || !hasChanges.value) return;
  const uid = user.value.uid;

  isSaving.value = true;
  saveError.value = null;
  savedMessage.value = null;

  const results = await Promise.allSettled(
    changedCategories.value.map(async (category: TransactionCategory) => {
      const limit = draft.value[category] ?? 0;
      await setBudget(uid, category, limit);
      budgetsStore.setBudget(category, limit);
    })
  );

  const failed = results.filter((result) => result.status === "rejected").length;
  if (failed > 0) {
    console.error("Erro ao salvar orçamentos:", results);
    saveError.value = `${failed} orçamento(s) não foram salvos. Tente de novo.`;
  } else {
    savedMessage.value = "Orçamentos salvos.";
  }
  isSaving.value = false;
}

watch(draft, () => (savedMessage.value = null), { deep: true });
onMounted(fetchBudgets);
</script>

<template>
  <section class="bg-card rounded-lg p-4 sm:p-6 shadow-sm mb-4 sm:mb-6" aria-labelledby="budgets-title">
    <h2 id="budgets-title" class="text-xl font-semibold mb-2">Orçamentos por categoria</h2>
    <p class="text-sm text-muted-foreground mb-4">
      Defina um limite mensal para cada categoria de despesa. Você será alertado quando estiver
      perto de ultrapassar o limite. As mudanças só valem depois de salvar.
    </p>

    <div v-if="isLoading" class="flex items-center gap-2" role="status" aria-live="polite">
      <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-primary" />
      <span>Carregando orçamentos...</span>
    </div>

    <p v-else-if="loadError" role="alert" class="text-sm text-error-text">{{ loadError }}</p>

    <form v-else class="space-y-4" @submit.prevent="handleSave">
      <div
        v-for="option in TRANSACTION_CATEGORY_OPTIONS"
        :key="option.value"
        class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <label :for="`budget-${option.value}`" class="text-sm font-medium">
          {{ option.label }}
        </label>
        <MoneyInput
          :id="`budget-${option.value}`"
          class="h-11 w-full sm:w-40"
          inputmode="numeric"
          :model-value="draft[option.value] ?? 0"
          :aria-label="`Limite mensal para ${option.label}`"
          @update:model-value="(value) => (draft[option.value] = value)"
        />
      </div>

      <div class="flex flex-wrap items-center gap-3 pt-2">
        <Button type="submit" class="min-h-11" :disabled="!hasChanges || isSaving">
          {{ isSaving ? "Salvando..." : "Salvar orçamentos" }}
        </Button>
        <Button
          v-if="hasChanges && !isSaving"
          type="button"
          variant="outline"
          class="min-h-11"
          @click="syncDraft"
        >
          Descartar mudanças
        </Button>
        <output v-if="savedMessage" class="text-sm text-muted-foreground">{{ savedMessage }}</output>
        <p v-if="saveError" role="alert" class="text-sm text-error-text">{{ saveError }}</p>
      </div>
    </form>
  </section>
</template>
