<template>
  <div class="mx-auto max-w-3xl p-0 sm:p-6">
    <h1 class="text-xl sm:text-2xl font-bold mb-3">Configurações</h1>

    <nav aria-label="Seções das configurações" class="mb-4 sm:mb-6">
      <ul class="flex gap-2 overflow-x-auto pb-1">
        <li v-for="section in sections" :key="section.id" class="shrink-0">
          <a
            :href="`#${section.id}`"
            class="inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium hover:bg-accent"
          >
            {{ section.label }}
          </a>
        </li>
      </ul>
    </nav>

    <div id="aparencia" class="scroll-mt-4">
    <div class="bg-card rounded-lg p-4 sm:p-6 shadow-sm mb-4 sm:mb-6">
      <h2 class="text-xl font-semibold mb-4">Tema</h2>

      <div class="space-y-4">
        <div>
          <h3 id="theme-label" class="text-sm font-medium mb-3">Temas Gerais</h3>
          <div class="w-full max-w-xs">
            <Select v-model="themeStore.theme" @update:model-value="handleThemeChange">
              <SelectTrigger class="w-full" aria-labelledby="theme-label">
                <SelectValue placeholder="Selecione um tema" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Temas Gerais</SelectLabel>
                  <SelectItem value="dark">
                    <Icon name="lucide:moon" class="mr-2" />
                    Escuro
                  </SelectItem>
                  <SelectItem value="light">
                    <Icon name="lucide:sun" class="mr-2" />
                    Claro
                  </SelectItem>
                  <SelectItem value="high-contrast">
                    <Icon name="lucide:zap" class="mr-2" />
                    Alto Contraste
                  </SelectItem>
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel>Temas para Daltonismo</SelectLabel>
                  <SelectItem value="colorblind">
                    <Icon name="lucide:eye" class="mr-2" />
                    Geral
                  </SelectItem>
                  <SelectItem value="protanopia">
                    <Icon name="lucide:eye" class="mr-2" />
                    Protanopia
                  </SelectItem>
                  <SelectItem value="deuteranopia">
                    <Icon name="lucide:eye" class="mr-2" />
                    Deuteranopia
                  </SelectItem>
                  <SelectItem value="tritanopia">
                    <Icon name="lucide:eye" class="mr-2" />
                    Tritanopia
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <p class="text-xs text-muted-foreground mt-2">
            Temas otimizados para diferentes tipos de daltonismo: protanopia (deficiência
            de vermelho), deuteranopia (deficiência de verde) e tritanopia (deficiência de
            azul).
          </p>
        </div>
      </div>
    </div>

    <div class="bg-card rounded-lg p-4 sm:p-6 shadow-sm mb-4 sm:mb-6">
      <h2 class="text-xl font-semibold mb-4">Fonte</h2>

      <div class="space-y-6">
        <div>
          <h3 id="font-family-label" class="text-sm font-medium mb-3">Fonte</h3>
          <div class="w-full max-w-xs">
            <Select
              v-model="fontStore.fontFamily"
              @update:model-value="handleFontFamilyChange"
            >
              <SelectTrigger class="w-full" aria-labelledby="font-family-label">
                <SelectValue placeholder="Selecione um tipo de fonte" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">
                  <Icon name="lucide:type" class="mr-2" />
                  Padrão
                </SelectItem>
                <SelectItem value="open-dyslexic">
                  <Icon name="lucide:book-open" class="mr-2" />
                  OpenDyslexic
                </SelectItem>
                <SelectItem value="arial">
                  <Icon name="lucide:type" class="mr-2" />
                  Arial
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div>
          <h3 id="font-size-label" class="text-sm font-medium mb-3">Tamanho da Fonte</h3>
          <div class="w-full max-w-xs">
            <Select
              v-model="fontStore.fontSize"
              @update:model-value="handleFontSizeChange"
            >
              <SelectTrigger class="w-full" aria-labelledby="font-size-label">
                <SelectValue placeholder="Selecione um tamanho de fonte" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="small">
                  <Icon name="lucide:text" class="mr-2" />
                  Pequeno
                </SelectItem>
                <SelectItem value="medium">
                  <Icon name="lucide:text" class="mr-2" />
                  Médio
                </SelectItem>
                <SelectItem value="large">
                  <Icon name="lucide:text" class="mr-2" />
                  Grande
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
    </div>

    <div id="moeda" class="bg-card rounded-lg p-4 sm:p-6 shadow-sm mb-4 sm:mb-6 scroll-mt-4">
      <h2 class="text-xl font-semibold mb-4">Moeda</h2>

      <div class="w-full max-w-xs">
        <h3 id="currency-label" class="text-sm font-medium mb-3">Moeda de exibição</h3>
        <Select
          v-model="currencyStore.selectedCurrency"
          @update:model-value="handleCurrencyChange"
        >
          <SelectTrigger class="w-full" aria-labelledby="currency-label">
            <SelectValue placeholder="Selecione uma moeda" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="option in CURRENCY_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      <p class="text-xs text-muted-foreground mt-2">
        Os valores são convertidos automaticamente para a moeda selecionada usando taxas
        de câmbio aproximadas; os dados continuam armazenados em reais (BRL).
      </p>
    </div>

    <div id="orcamentos" class="scroll-mt-4"><BudgetSettings /></div>

    <div id="compartilhado" class="scroll-mt-4">
      <PendingSharedBudgetInvites />

      <SharedBudgetsSettings />
    </div>

    <div id="telegram" class="scroll-mt-4"><TelegramLinkSettings /></div>

    <div id="privacidade" class="scroll-mt-4"><CookiePreferencesSettings /></div>

    <!-- Seção de Ajuda -->
    <div id="ajuda" class="bg-card rounded-lg p-4 sm:p-6 shadow-sm scroll-mt-4">
      <h2 class="text-xl font-semibold mb-4">Ajuda</h2>
      <div class="space-y-4">
        <div>
          <h3 class="text-sm font-medium mb-2">Tour de Introdução</h3>
          <p class="text-sm text-muted-foreground mb-3">
            Refaça o tour inicial para conhecer as funcionalidades do sistema.
          </p>
          <Button @click="handleRestartOnboarding">
            <Icon name="lucide:help-circle" class="mr-2 h-4 w-4" />
            Refazer Tour
          </Button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Button } from "~/components/ui/button";
import { Icon } from "#components";
import BudgetSettings from "~/components/BudgetSettings.vue";
import PendingSharedBudgetInvites from "~/components/PendingSharedBudgetInvites.vue";
import SharedBudgetsSettings from "~/components/SharedBudgetsSettings.vue";
import TelegramLinkSettings from "~/components/TelegramLinkSettings.vue";
import CookiePreferencesSettings from "~/components/CookiePreferencesSettings.vue";
import { CURRENCY_OPTIONS, CurrencyCode } from "~/constants/currencies";
import type { Theme } from "~/composables/useThemeStore";
import type { FontFamily, FontSize } from "~/composables/useFontStore";

definePageMeta({
  middleware: "auth",
});

useHead({ title: "Configurações — Poupa.ai" });

const themeStore = useThemeStore();
const fontStore = useFontStore();
const currencyStore = useCurrencyStore();
const onboardingStore = useOnboardingStore();
const router = useRouter();

const sections = [
  { id: "aparencia", label: "Aparência" },
  { id: "moeda", label: "Moeda" },
  { id: "orcamentos", label: "Orçamentos" },
  { id: "compartilhado", label: "Compartilhado" },
  { id: "telegram", label: "Telegram" },
  { id: "privacidade", label: "Privacidade" },
  { id: "ajuda", label: "Ajuda" },
];

const handleThemeChange = (value: unknown) => themeStore.setTheme(value as Theme);
const handleFontFamilyChange = (value: unknown) => fontStore.setFontFamily(value as FontFamily);
const handleFontSizeChange = (value: unknown) => fontStore.setFontSize(value as FontSize);

const handleCurrencyChange = (value: unknown) => {
  const currency = value as CurrencyCode;
  currencyStore.setCurrency(currency);
  // Rates come from a third-party API, so they are only requested for foreign currencies.
  if (currency !== CurrencyCode.BRL) currencyStore.loadRates();
};

const handleRestartOnboarding = () => {
  onboardingStore.resetOnboarding();
  router.push("/");
  setTimeout(() => {
    onboardingStore.startOnboarding();
  }, 500);
};
</script>
