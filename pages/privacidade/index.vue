<script setup lang="ts">
import LegalDocument from "~/components/LegalDocument.vue";
import { PRIVACY_POLICY } from "~/constants/legal";

definePageMeta({
  layout: "auth",
});

useHead({
  title: "Política de Privacidade — Poupa.ai",
  meta: [
    {
      name: "description",
      content:
        "Como o Poupa.ai trata seus dados pessoais, com quem os compartilha e como você exerce seus direitos pela LGPD.",
    },
  ],
});
</script>

<template>
  <LegalDocument :document="PRIVACY_POLICY" />
</template>
