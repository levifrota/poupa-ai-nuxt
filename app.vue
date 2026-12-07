<script setup lang="ts">
import { watch } from "vue";
import { useCurrentUser } from "vuefire";

useThemeStore();
useFontStore();

const currencyStore = useCurrencyStore();
// The exchange-rate API is only contacted when the user views amounts in a foreign currency.
if (import.meta.client && currencyStore.selectedCurrency !== "BRL") {
  currencyStore.loadRates();
}

const onboardingStore = useOnboardingStore();
const user = useCurrentUser();
const { isAllowed } = useCookieConsent();

// Verificar status do onboarding ao carregar (executar antes do watch)
onboardingStore.checkOnboardingStatus();

// Iniciar onboarding para novos usuários. Sem permissão de "funcionalidade" o app não consegue
// lembrar que o tour foi concluído, então ele só abre manualmente (Configurações).
watch(
  user,
  (newUser) => {
    if (
      newUser &&
      !onboardingStore.hasCompletedOnboarding &&
      isAllowed("functionality")
    ) {
      // Aguardar um pouco para garantir que a página carregou
      setTimeout(() => {
        onboardingStore.startOnboarding();
      }, 1000);
    }
  },
  { immediate: true }
);
</script>

<template>
  <NuxtPwaManifest />
  <NuxtRouteAnnouncer />
  <NuxtLayout name="default">
    <NuxtPage />
  </NuxtLayout>
  <ClientOnly>
    <OnboardingTour />
    <CookieConsentBanner />
  </ClientOnly>
</template>
