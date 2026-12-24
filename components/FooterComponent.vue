<script setup lang="ts">
import { handleLogout } from "../app/_data/global.js";

const router = useRouter();
const isDialogOpen = ref(false);

// The aria-labels are targeted by the onboarding tour; the visible text is part of each name.
const items = [
  { to: "/", label: "Painel", name: "Navegar para o Painel", icon: "lucide:layout-dashboard" },
  { to: "/transactions", label: "Transações", name: "Navegar para Transações", icon: "lucide:arrow-left-right" },
  { to: "/settings", label: "Configurações", name: "Navegar para Configurações", icon: "lucide:settings" },
];

// text-* on the span keeps the global text-size rules from overriding it; wrapping avoids overflow with wide fonts at large sizes.
const labelClasses = "max-w-full text-center text-xs leading-tight [hyphens:auto] [overflow-wrap:anywhere]";

const itemClasses =
  "relative flex min-h-14 min-w-0 flex-auto flex-col items-center justify-center gap-0.5 px-1 py-1 text-xs font-medium text-muted-foreground outline-offset-[-3px] aria-[current=page]:font-bold aria-[current=page]:text-primary aria-[current=page]:after:absolute aria-[current=page]:after:top-0 aria-[current=page]:after:h-1 aria-[current=page]:after:w-10 aria-[current=page]:after:rounded-b aria-[current=page]:after:bg-primary";
</script>

<template>
  <nav
    aria-label="Navegação principal"
    class="sticky bottom-0 z-40 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
  >
    <NuxtLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      :aria-label="item.name"
      :class="itemClasses"
    >
      <Icon :name="item.icon" class="h-6 w-6" aria-hidden="true" />
      <span :class="labelClasses">{{ item.label }}</span>
    </NuxtLink>

    <Menubar class="h-auto min-w-0 flex-auto rounded-none border-0 bg-transparent p-0 shadow-none">
      <MenubarMenu>
        <MenubarTrigger
          aria-label="Menu do usuário"
          class="flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-none px-1 py-1 text-xs font-medium text-muted-foreground"
        >
          <Icon name="lucide:user" class="h-6 w-6" aria-hidden="true" />
          <span :class="labelClasses">Usuário</span>
        </MenubarTrigger>
        <MenubarContent side="top" align="end">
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
  </nav>

  <UserButton v-model:is-open="isDialogOpen" />
</template>
