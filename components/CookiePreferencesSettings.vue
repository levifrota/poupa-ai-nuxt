<script setup lang="ts">
import { ref } from "vue";
import { useCookieConsent } from "~/composables/useCookieConsent";
import { Button } from "~/components/ui/button/index.js";

const { preferences, hasConsented, consentedAt, savePreferences } = useCookieConsent();

const analyticsEnabled = ref(preferences.value.analytics);
const functionalityEnabled = ref(preferences.value.functionality);
const saved = ref(false);

function handleSave() {
  savePreferences({
    analytics: analyticsEnabled.value,
    functionality: functionalityEnabled.value,
  });
  saved.value = true;
}
</script>

<template>
  <section
    class="bg-card rounded-lg p-4 sm:p-6 shadow-sm mb-4 sm:mb-6"
    aria-labelledby="cookie-settings-title"
  >
    <h2 id="cookie-settings-title" class="text-xl font-semibold mb-2">Privacidade e cookies</h2>
    <p class="text-sm text-muted-foreground mb-4">
      Você pode mudar a qualquer momento o que o Poupa.ai guarda no seu navegador. Ao desligar uma
      opção, os dados dela são apagados.
      <span v-if="hasConsented && consentedAt">
        Última escolha em {{ new Date(consentedAt).toLocaleDateString("pt-BR") }}.
      </span>
    </p>

    <div class="space-y-3">
      <div class="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
        <div>
          <p id="cookie-essential-label" class="text-sm font-medium">Essenciais</p>
          <p class="text-xs text-muted-foreground">
            Login, segurança e suas escolhas de acessibilidade. Sempre ativos.
          </p>
        </div>
        <Switch :model-value="true" disabled aria-labelledby="cookie-essential-label" />
      </div>

      <div class="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
        <div>
          <p id="cookie-analytics-label" class="text-sm font-medium">Analytics</p>
          <p class="text-xs text-muted-foreground">
            Estatísticas de uso anônimas do Google Analytics para melhorar o app.
          </p>
        </div>
        <Switch v-model="analyticsEnabled" aria-labelledby="cookie-analytics-label" />
      </div>

      <div class="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
        <div>
          <p id="cookie-functionality-label" class="text-sm font-medium">Funcionalidade</p>
          <p class="text-xs text-muted-foreground">
            Lembra a moeda de exibição e que você concluiu o tour guiado.
          </p>
        </div>
        <Switch v-model="functionalityEnabled" aria-labelledby="cookie-functionality-label" />
      </div>
    </div>

    <div class="mt-4 flex items-center gap-3">
      <Button class="min-h-11" @click="handleSave">Salvar preferências</Button>
      <output v-if="saved" class="text-sm text-muted-foreground">Preferências salvas.</output>
    </div>

    <p class="mt-4 text-sm">
      <NuxtLink to="/privacidade" class="text-primary underline underline-offset-4">Política de Privacidade</NuxtLink>
      ·
      <NuxtLink to="/termos" class="text-primary underline underline-offset-4">Termos de Uso</NuxtLink>
    </p>
  </section>
</template>
