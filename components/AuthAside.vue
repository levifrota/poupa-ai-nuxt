<template>
  <aside
    aria-labelledby="auth-aside-title"
    class="hidden h-screen flex-col justify-center gap-8 bg-primary p-12 text-primary-foreground lg:flex"
  >
    <h2 id="auth-aside-title" class="max-w-md text-4xl font-bold leading-tight tracking-tight">
      Suas finanças, claras para todo mundo.
    </h2>
    <ul class="max-w-md space-y-5 text-lg" role="list">
      <li class="flex gap-3">
        <Icon name="lucide:eye" class="mt-1 h-6 w-6 shrink-0" aria-hidden="true" />
        <span>Temas para daltonismo, alto contraste e fonte para dislexia, em todas as telas.</span>
      </li>
      <li class="flex gap-3">
        <Icon name="lucide:shield-check" class="mt-1 h-6 w-6 shrink-0" aria-hidden="true" />
        <span>Faturas em PDF e arquivos CSV são lidos no seu navegador, sem envio a servidores.</span>
      </li>
      <li class="flex gap-3">
        <Icon name="lucide:arrow-left-right" class="mt-1 h-6 w-6 shrink-0" aria-hidden="true" />
        <span>Registre por voz, pelo Telegram ou importando um arquivo, e confirme antes de salvar.</span>
      </li>
    </ul>
  </aside>
</template>
