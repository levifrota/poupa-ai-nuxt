<script setup lang="ts">
import type { LegalDocumentContent } from "~/constants/legal";

defineProps<{ document: LegalDocumentContent }>();

/** Splits text so [PLACEHOLDERS] can be highlighted for the owner to fill in. */
function splitPlaceholders(text: string): { text: string; placeholder: boolean }[] {
  return text
    .split(/(\[[^\]]+\])/g)
    .filter(Boolean)
    .map((part) => ({ text: part, placeholder: /^\[[^\]]+\]$/.test(part) }));
}
</script>

<template>
  <div class="min-h-screen bg-background text-foreground">
    <div class="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <NuxtLink
        to="/"
        class="mb-6 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        Voltar ao app
      </NuxtLink>

      <article class="rounded-lg bg-card p-5 shadow-sm sm:p-8">
        <header class="mb-6 border-b border-border pb-5">
          <h1 class="text-2xl font-bold">{{ document.title }}</h1>
          <p class="mt-1 text-sm text-muted-foreground">
            Poupa.ai · versão {{ document.version }} · atualizada em {{ document.updatedAt }}
          </p>
        </header>

        <p class="mb-6 max-w-prose leading-relaxed">{{ document.intro }}</p>

        <nav aria-label="Índice do documento" class="mb-8 rounded-lg bg-muted/50 p-4">
          <h2 class="mb-2 text-base font-semibold">Neste documento</h2>
          <ol class="space-y-1 text-sm">
            <li v-for="section in document.sections" :key="section.id">
              <a :href="`#${section.id}`" class="text-primary underline-offset-4 hover:underline">
                {{ section.title }}
              </a>
            </li>
          </ol>
        </nav>

        <div class="space-y-8">
          <section
            v-for="section in document.sections"
            :id="section.id"
            :key="section.id"
            :aria-labelledby="`${section.id}-title`"
            class="scroll-mt-4"
          >
            <h2 :id="`${section.id}-title`" class="text-xl font-semibold">{{ section.title }}</h2>
            <p v-if="section.reference" class="mt-1 text-sm text-muted-foreground">
              {{ section.reference }}
            </p>

            <template v-for="(block, index) in section.blocks" :key="index">
              <p v-if="block.type === 'p'" class="mt-3 max-w-prose leading-relaxed">
                <template v-for="(part, partIndex) in splitPlaceholders(block.text)" :key="partIndex">
                  <mark v-if="part.placeholder" class="rounded bg-yellow-200 px-1 text-black">{{ part.text }}</mark>
                  <template v-else>{{ part.text }}</template>
                </template>
              </p>

              <ul v-else-if="block.type === 'ul'" class="mt-3 max-w-prose list-disc space-y-2 pl-6 leading-relaxed">
                <li v-for="item in block.items" :key="item">
                  <template v-for="(part, partIndex) in splitPlaceholders(item)" :key="partIndex">
                    <mark v-if="part.placeholder" class="rounded bg-yellow-200 px-1 text-black">{{ part.text }}</mark>
                    <template v-else>{{ part.text }}</template>
                  </template>
                </li>
              </ul>

              <div v-else class="mt-3 overflow-x-auto">
                <table class="w-full border-collapse text-left text-sm">
                  <caption class="sr-only">
                    {{ section.title }}
                  </caption>
                  <thead>
                    <tr>
                      <th
                        v-for="header in block.headers"
                        :key="header"
                        scope="col"
                        class="border-b border-border px-3 py-2 font-semibold"
                      >
                        {{ header }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex" class="align-top">
                      <th scope="row" class="border-b border-border px-3 py-2 font-medium">{{ row[0] }}</th>
                      <td
                        v-for="(cell, cellIndex) in row.slice(1)"
                        :key="cellIndex"
                        class="border-b border-border px-3 py-2"
                      >
                        {{ cell }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </template>
          </section>
        </div>

        <footer class="mt-10 border-t border-border pt-4 text-sm text-muted-foreground">
          Poupa.ai, projeto acadêmico. Documento sem valor de aconselhamento jurídico.
        </footer>
      </article>
    </div>
  </div>
</template>
