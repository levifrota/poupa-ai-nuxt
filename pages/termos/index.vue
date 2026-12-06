<script setup lang="ts">
import LegalDocument from "~/components/LegalDocument.vue";
import { TERMS_OF_USE } from "~/constants/legal";

definePageMeta({
  layout: "auth",
});

useHead({
  title: "Termos de Uso — Poupa.ai",
  meta: [
    {
      name: "description",
      content: "Regras de uso do Poupa.ai, projeto acadêmico de finanças pessoais.",
    },
  ],
});
</script>

<template>
  <LegalDocument :document="TERMS_OF_USE" />
</template>
