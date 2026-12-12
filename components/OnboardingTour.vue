<template>
  <!-- Dialog de confirmação para pular o tour -->
  <Dialog v-model:open="showSkipDialog">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Pular tour guiado?</DialogTitle>
        <DialogDescription>
          Tem certeza que deseja pular o tour? Você pode refazê-lo depois nas
          configurações.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter class="gap-2">
        <Button variant="outline" @click="showSkipDialog = false">
          Continuar tour
        </Button>
        <Button @click="confirmSkip">Pular tour</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <div
    v-if="onboardingStore.isOnboardingActive"
    class="fixed inset-0 z-50"
    role="dialog"
    aria-modal="true"
    :aria-labelledby="`onboarding-title-${onboardingStore.currentStep}`"
    :aria-describedby="`onboarding-description-${onboardingStore.currentStep}`"
    aria-label="Tour guiado do Poupa.ai"
  >
    <!-- Overlay escuro -->
    <div
      class="absolute inset-0 bg-black/60 transition-opacity"
      aria-hidden="true"
      @click="handleSkip"
    />

    <!-- Spotlight para destacar o elemento -->
    <div
      v-if="currentStepConfig"
      class="absolute transition-all duration-300 motion-reduce:transition-none pointer-events-none"
      :style="spotlightStyle"
      aria-hidden="true"
    >
      <div
        class="absolute inset-0 rounded-lg ring-4 ring-primary ring-offset-4 ring-offset-black/60"
      />
    </div>

    <!-- Anúncio de mudança de passo para leitores de tela -->
    <div role="status" aria-live="polite" aria-atomic="true" class="sr-only">
      {{ currentStepConfig?.title }}. Passo {{ onboardingStore.currentStep + 1 }} de
      {{ steps.length }}. {{ currentStepConfig?.description }}
    </div>

    <!-- Card de instrução -->
    <div
      v-if="currentStepConfig"
      ref="cardRef"
      :class="[
        isMobile
          ? 'w-full rounded-t-2xl border-x-0 border-b-0 pb-[calc(1rem+env(safe-area-inset-bottom))]'
          : 'absolute w-96 max-w-[calc(100vw-2rem)] rounded-lg',
        'bg-card border shadow-2xl p-4 sm:p-6 z-10 transition-[top,left] duration-300 motion-reduce:transition-none',
      ]"
      :style="cardStyle"
      role="document"
      tabindex="-1"
    >
      <div class="space-y-3 sm:space-y-4">
        <!-- Header -->
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <div
              class="p-1.5 sm:p-2 bg-primary/10 rounded-lg flex-shrink-0"
              aria-hidden="true"
            >
              <Icon
                :name="currentStepConfig.icon"
                class="h-5 w-5 sm:h-6 sm:w-6 text-primary"
              />
            </div>
            <div class="min-w-0 flex-1">
              <h3
                :id="`onboarding-title-${onboardingStore.currentStep}`"
                class="text-base sm:text-lg font-semibold truncate"
              >
                {{ currentStepConfig.title }}
              </h3>
              <p
                class="text-xs sm:text-sm text-muted-foreground"
                :aria-label="`Progresso: passo ${onboardingStore.currentStep + 1} de ${
                  steps.length
                }`"
              >
                Passo {{ onboardingStore.currentStep + 1 }} de {{ steps.length }}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            class="h-8 w-8 flex-shrink-0"
            aria-label="Fechar tour guiado"
            title="Fechar tour guiado"
            @click="handleSkip"
          >
            <Icon name="lucide:x" class="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <!-- Conteúdo -->
        <div class="space-y-2">
          <p
            :id="`onboarding-description-${onboardingStore.currentStep}`"
            class="text-xs sm:text-sm leading-relaxed"
          >
            {{ currentStepConfig.description }}
          </p>
          <ul
            v-if="currentStepConfig.tips"
            class="text-xs sm:text-sm space-y-1 text-muted-foreground"
            aria-label="Dicas sobre esta funcionalidade"
          >
            <li
              v-for="(tip, index) in currentStepConfig.tips"
              :key="index"
              class="flex items-start gap-2"
            >
              <Icon
                name="lucide:check"
                class="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary mt-0.5 flex-shrink-0"
                aria-hidden="true"
              />
              <span class="flex-1">{{ tip }}</span>
            </li>
          </ul>
        </div>

        <!-- Progress bar -->
        <div class="space-y-2">
          <div
            class="h-1.5 sm:h-2 bg-muted rounded-full overflow-hidden"
            role="progressbar"
            :aria-valuenow="onboardingStore.currentStep + 1"
            aria-valuemin="1"
            :aria-valuemax="steps.length"
            :aria-label="`Progresso do tour: ${onboardingStore.currentStep + 1} de ${
              steps.length
            } passos concluídos`"
          >
            <div
              class="h-full bg-primary transition-all duration-300"
              :style="{
                width: `${((onboardingStore.currentStep + 1) / steps.length) * 100}%`,
              }"
              aria-hidden="true"
            />
          </div>
        </div>

        <!-- Ações -->
        <nav
          class="flex items-center justify-between gap-2"
          aria-label="Navegação do tour guiado"
        >
          <Button
            variant="ghost"
            size="sm"
            class="h-8 text-xs sm:text-sm"
            :disabled="onboardingStore.currentStep === 0"
            aria-label="Voltar para o passo anterior"
            :aria-disabled="onboardingStore.currentStep === 0"
            @click="onboardingStore.previousStep()"
          >
            <Icon
              name="lucide:arrow-left"
              class="mr-1 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4"
              aria-hidden="true"
            />
            <span class="hidden sm:inline">Anterior</span>
            <span class="sm:hidden">Ant.</span>
          </Button>

          <div class="flex gap-2" role="group" aria-label="Ações do tour">
            <Button
              variant="outline"
              size="sm"
              class="h-8 text-xs sm:text-sm"
              aria-label="Pular tour guiado"
              @click="handleSkip"
            >
              Pular
            </Button>
            <Button
              size="sm"
              class="h-8 text-xs sm:text-sm"
              :aria-label="
                isLastStep ? 'Concluir tour guiado' : 'Ir para o próximo passo'
              "
              @click="handleNext"
            >
              <span class="hidden sm:inline">{{
                isLastStep ? "Concluir" : "Próximo"
              }}</span>
              <span class="sm:hidden">{{ isLastStep ? "OK" : "Prox." }}</span>
              <Icon
                v-if="!isLastStep"
                name="lucide:arrow-right"
                class="ml-1 sm:ml-2 h-3.5 w-3.5 sm:h-4 sm:w-4"
                aria-hidden="true"
              />
              <Icon
                v-else
                name="lucide:check"
                class="ml-1 sm:ml-2 h-3.5 w-3.5 sm:h-4 sm:w-4"
                aria-hidden="true"
              />
            </Button>
          </div>
        </nav>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { Button } from "~/components/ui/button/index.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { ONBOARDING_STEPS as steps } from "~/constants/onboardingSteps.js";
import { placeCard, scrollDeltaToReveal } from "~/lib/tourPlacement.js";

// Below this width the card is a bottom sheet (a floating card would cover large targets).
const MOBILE_BREAKPOINT = 1024;
// The footer navigation only exists below this width.
const FOOTER_BREAKPOINT = 768;
const CARD_MARGIN = 16;
const SPOTLIGHT_PADDING = 8;
const MAX_REVEAL_ATTEMPTS = 3;
const FOOTER_SELECTOR = '[aria-label="Navegação principal"]';

const router = useRouter();
const onboardingStore = useOnboardingStore();

const currentStepConfig = computed(() => steps[onboardingStore.currentStep]);
const isLastStep = computed(() => onboardingStore.currentStep === steps.length - 1);

const spotlightStyle = ref<Record<string, string>>({});
const cardStyle = ref<Record<string, string>>({});
const isMobile = ref(false);
const showSkipDialog = ref(false);
const cardRef = ref<HTMLElement | null>(null);
let previouslyFocusedElement: HTMLElement | null = null;
let targetElement: Element | null = null;
let resizeObserver: ResizeObserver | undefined;
let frame = 0;
let updateToken = 0;

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const viewportSize = () => ({
  width: window.visualViewport?.width ?? window.innerWidth,
  height: window.visualViewport?.height ?? window.innerHeight,
});

const checkIsMobile = () => {
  isMobile.value = window.innerWidth < MOBILE_BREAKPOINT;
};

const navigateToStepRoute = async () => {
  if (!onboardingStore.isOnboardingActive) return;
  const step = currentStepConfig.value;
  if (step && router.currentRoute.value.path !== step.route) {
    await router.push(step.route);
    await nextTick();
    // Give the destination page time to render its widgets.
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
};

const usesFooter = () => window.innerWidth < FOOTER_BREAKPOINT;
let lastUsedFooter = false;

const findTarget = (): Element | null => {
  const step = currentStepConfig.value;
  if (!step) return null;

  if (usesFooter() && step.footerTarget) {
    return document.querySelector(FOOTER_SELECTOR)?.querySelector(step.targetSelector) ?? null;
  }
  return document.querySelector(step.targetSelector);
};

const footerHeight = () =>
  usesFooter() ? (document.querySelector(FOOTER_SELECTOR)?.getBoundingClientRect().height ?? 0) : 0;

/** Resolves once the scroll position stops changing (or after `maxMs`). */
const waitForScrollEnd = (maxMs = 1500) =>
  new Promise<void>((resolve) => {
    let last = window.scrollY;
    let still = 0;
    const start = performance.now();
    const tick = () => {
      const elapsed = performance.now() - start;
      still = window.scrollY === last ? still + 1 : 0;
      last = window.scrollY;
      // A smooth scroll can take a few frames to start moving, so ignore early stillness.
      if ((still >= 3 && elapsed > 120) || elapsed > maxMs) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

const isBodyTarget = (element: Element | null) => element?.tagName.toLowerCase() === "body";

/** Measures the card and applies spotlight and card styles without scrolling. */
const positionOnly = () => {
  if (!onboardingStore.isOnboardingActive || !currentStepConfig.value) return;

  const viewport = viewportSize();
  const target = targetElement && document.contains(targetElement) ? targetElement : null;
  const hasSpotlight = target !== null && !isBodyTarget(target);

  if (hasSpotlight) {
    const rect = target.getBoundingClientRect();
    spotlightStyle.value = {
      top: `${rect.top - SPOTLIGHT_PADDING}px`,
      left: `${rect.left - SPOTLIGHT_PADDING}px`,
      width: `${rect.width + SPOTLIGHT_PADDING * 2}px`,
      height: `${rect.height + SPOTLIGHT_PADDING * 2}px`,
    };
  } else {
    spotlightStyle.value = { display: "none" };
  }

  if (isMobile.value) {
    // Bottom sheet above the footer: full width, scrolls internally if the content is tall.
    const offset = footerHeight();
    cardStyle.value = {
      position: "fixed",
      left: "0px",
      right: "0px",
      bottom: `${offset}px`,
      maxHeight: `${Math.max(160, viewport.height - offset - CARD_MARGIN)}px`,
      overflowY: "auto",
    };
    return;
  }

  const card = cardRef.value?.getBoundingClientRect();
  const size = { width: card?.width ?? 384, height: card?.height ?? 320 };

  if (!hasSpotlight) {
    cardStyle.value = {
      top: `${Math.max(CARD_MARGIN, (viewport.height - size.height) / 2)}px`,
      left: `${Math.max(CARD_MARGIN, (viewport.width - size.width) / 2)}px`,
    };
    return;
  }

  const position = placeCard(
    target.getBoundingClientRect(),
    size,
    viewport,
    currentStepConfig.value.position,
    CARD_MARGIN + SPOTLIGHT_PADDING,
    CARD_MARGIN
  );
  cardStyle.value = { top: `${position.top}px`, left: `${position.left}px` };
};

const schedulePosition = () => {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    positionOnly();
  });
};

const observeTarget = () => {
  resizeObserver?.disconnect();
  if (typeof ResizeObserver === "undefined") return;

  resizeObserver = new ResizeObserver(schedulePosition);
  if (cardRef.value) resizeObserver.observe(cardRef.value);
  if (targetElement && !isBodyTarget(targetElement)) resizeObserver.observe(targetElement);
};

/** Extra scroll room so targets at the very end of the page can rise above the bottom sheet. */
const reserveSheetSpace = (height: number) => {
  document.documentElement.style.paddingBottom = height > 0 ? `${height + CARD_MARGIN}px` : "";
};

/** Brings the target into view, clear of the card, then positions everything. */
const updatePositions = async () => {
  if (!onboardingStore.isOnboardingActive || !currentStepConfig.value) return;

  const token = ++updateToken;
  checkIsMobile();
  lastUsedFooter = usesFooter();
  targetElement = findTarget();

  if (!targetElement) {
    console.warn(`Elemento não encontrado: ${currentStepConfig.value.targetSelector}`);
  }

  await nextTick();
  positionOnly();
  observeTarget();
  reserveSheetSpace(isMobile.value ? (cardRef.value?.getBoundingClientRect().height ?? 0) : 0);

  const target = targetElement;
  if (!target || isBodyTarget(target)) {
    if (isBodyTarget(target)) {
      const animate = !prefersReducedMotion() && window.scrollY < viewportSize().height;
      window.scrollTo({ top: 0, behavior: animate ? "smooth" : "auto" });
    }
    return;
  }
  // Footer items are fixed to the bottom of the screen and never need scrolling.
  if (usesFooter() && currentStepConfig.value.footerTarget) return;

  // Smooth scrolling over a long page can outlast the wait, so measure again and correct.
  for (let attempt = 0; attempt < MAX_REVEAL_ATTEMPTS; attempt++) {
    const sheetHeight = isMobile.value ? (cardRef.value?.getBoundingClientRect().height ?? 0) : 0;
    const visibleBottom = viewportSize().height - footerHeight() - sheetHeight;
    const delta = scrollDeltaToReveal(target.getBoundingClientRect(), 0, visibleBottom, CARD_MARGIN);
    if (Math.abs(delta) < 1) break;

    // Long distances jump: a multi-screen smooth scroll is slow and a lot of motion.
    const animate = !prefersReducedMotion() && Math.abs(delta) < viewportSize().height;
    window.scrollBy({ top: delta, behavior: animate ? "smooth" : "auto" });
    await waitForScrollEnd();
    if (token !== updateToken) return;
    positionOnly();
  }
};

const handleNext = () => {
  if (isLastStep.value) {
    onboardingStore.completeOnboarding();
    router.push("/");
  } else {
    onboardingStore.nextStep();
  }
};

const handleSkip = () => {
  showSkipDialog.value = true;
};

const confirmSkip = () => {
  showSkipDialog.value = false;
  onboardingStore.completeOnboarding();
  router.push("/");
};

// Retorna os elementos focáveis visíveis dentro de um container
const getFocusableElements = (container: HTMLElement): HTMLElement[] => {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el.offsetParent !== null);
};

// Aprisiona o foco (Tab/Shift+Tab) dentro do card do tour enquanto ele está ativo
const trapFocus = (event: KeyboardEvent) => {
  if (event.key !== "Tab" || !cardRef.value || showSkipDialog.value) return;

  const focusable = getFocusableElements(cardRef.value);
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
};

// Suporte para navegação por teclado (ESC para fechar, Tab para aprisionar o foco)
const handleKeyDown = (event: KeyboardEvent) => {
  if (!onboardingStore.isOnboardingActive) return;

  if (event.key === "Escape") {
    handleSkip();
    return;
  }

  trapFocus(event);
};

const handleViewportChange = () => {
  if (!onboardingStore.isOnboardingActive) return;
  const wasMobile = isMobile.value;
  checkIsMobile();
  // Crossing a breakpoint changes the layout and the target (footer vs header).
  if (wasMobile !== isMobile.value || lastUsedFooter !== usesFooter()) updatePositions();
  else schedulePosition();
};

onMounted(() => {
  checkIsMobile();
  window.addEventListener("resize", handleViewportChange);
  window.addEventListener("scroll", schedulePosition, { passive: true });
  window.visualViewport?.addEventListener("resize", handleViewportChange);
  window.visualViewport?.addEventListener("scroll", schedulePosition);
  window.addEventListener("keydown", handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener("resize", handleViewportChange);
  window.removeEventListener("scroll", schedulePosition);
  window.visualViewport?.removeEventListener("resize", handleViewportChange);
  window.visualViewport?.removeEventListener("scroll", schedulePosition);
  window.removeEventListener("keydown", handleKeyDown);
  resizeObserver?.disconnect();
  if (frame) cancelAnimationFrame(frame);
  reserveSheetSpace(0);
});

// Mover o foco para o card ao abrir o tour, e devolvê-lo ao elemento
// previamente focado (ex.: botão "Refazer tour") ao fechar/concluir.
watch(
  () => onboardingStore.isOnboardingActive,
  async (isActive: boolean) => {
    if (isActive) {
      previouslyFocusedElement = document.activeElement as HTMLElement | null;
      await nextTick();
      cardRef.value?.focus();
      await updatePositions();
    } else {
      resizeObserver?.disconnect();
      targetElement = null;
      reserveSheetSpace(0);
      if (previouslyFocusedElement) {
        previouslyFocusedElement.focus();
        previouslyFocusedElement = null;
      }
    }
  }
);

// Atualizar posição do spotlight e card quando mudar de passo
watch(
  () => onboardingStore.currentStep,
  async () => {
    await navigateToStepRoute();
    await nextTick();
    // Aguardar um pouco mais para garantir que a página renderizou
    await new Promise((resolve) => setTimeout(resolve, 100));
    await updatePositions();
    // Manter o foco no card entre passos, sem interromper o uso do teclado
    if (onboardingStore.isOnboardingActive && document.activeElement === document.body) {
      cardRef.value?.focus();
    }
  },
  { immediate: true }
);
</script>
