<script setup lang="ts">
import { handleLogout } from "../app/_data/global.js";

const router = useRouter();
const isDialogOpen = ref(false);

// The aria-labels are targeted by the onboarding tour; keep them stable.
const links = [
  { to: "/", label: "Painel", name: "Navegar para o Painel" },
  { to: "/transactions", label: "Transações", name: "Navegar para Transações" },
  { to: "/settings", label: "Configurações", name: "Navegar para Configurações" },
];
</script>

<template>
  <header class="border-b bg-background">
    <nav
      aria-label="Navegação do site"
      class="mx-auto flex max-w-7xl items-center justify-center px-4 py-3 md:justify-between md:px-8"
    >
      <div class="flex items-center gap-8">
        <NuxtLink to="/" class="inline-flex min-h-11 items-center rounded-md" aria-label="Poupa.ai, ir para o Painel">
          <BrandLogo />
        </NuxtLink>

        <div class="hidden items-center gap-1 md:flex">
          <NuxtLink
            v-for="link in links"
            :key="link.to"
            :to="link.to"
            :aria-label="link.name"
            class="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-secondary aria-[current=page]:font-bold aria-[current=page]:text-foreground"
          >
            {{ link.label }}
          </NuxtLink>
        </div>
      </div>

      <div class="hidden md:block">
        <Menubar>
          <MenubarMenu>
            <MenubarTrigger aria-label="Menu do usuário" class="min-h-11 min-w-11 justify-center">
              <Icon name="lucide:user" aria-hidden="true" />
            </MenubarTrigger>
            <MenubarContent align="end">
              <MenubarItem @click="isDialogOpen = true">
                <Icon name="lucide:user" class="mr-2" />
                Gerenciar Perfil
              </MenubarItem>
              <MenubarSeparator />
              <MenubarItem @click="handleLogout(router)">
                <Icon name="lucide:log-out" class="mr-2" />
                Sair
              </MenubarItem>
            </MenubarContent>
          </MenubarMenu>
        </Menubar>
      </div>
    </nav>
  </header>

  <UserButton v-model:is-open="isDialogOpen" />
</template>
