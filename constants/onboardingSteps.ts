export interface OnboardingStep {
  title: string;
  description: string;
  icon: string;
  route: string;
  targetSelector: string;
  position: "top" | "bottom" | "left" | "right";
  tips?: string[];
  /** Target lives in the mobile footer nav, so the card must sit above the footer. */
  footerTarget?: boolean;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    title: "Bem-vindo ao Poupa.ai! 👋",
    description:
      "Vamos fazer um tour rápido para você conhecer as principais funcionalidades.",
    icon: "lucide:rocket",
    route: "/",
    targetSelector: "body",
    position: "top",
    tips: [
      "Você pode pular ou pausar a qualquer momento",
      "Pode refazer o tour nas configurações",
      "Use as setas do teclado ou Tab para navegar pelos passos",
    ],
  },
  {
    title: "Adicionar Transação",
    description: "Clique aqui para adicionar suas receitas, despesas e investimentos.",
    icon: "lucide:plus-circle",
    route: "/",
    targetSelector: '[aria-label="Adicionar transação"]',
    position: "right",
    tips: [
      "Registre receitas, despesas e investimentos",
      "Categorize suas transações e adicione tags livres (ex: 'viagem-2026')",
      "Marque como recorrente ou como conta a pagar, se necessário",
    ],
  },
  {
    title: "Adicionar por Voz",
    description:
      "Registre uma transação apenas falando, sem precisar preencher formulários.",
    icon: "lucide:mic",
    route: "/",
    targetSelector: '[aria-label="Adicionar transação por voz"]',
    position: "right",
    tips: [
      'Diga algo como "gastei 50 reais em mercado"',
      "Revise e confirme antes de salvar",
      "Recurso de acessibilidade para quem prefere ou precisa usar a voz",
    ],
  },
  {
    title: "Transações Recorrentes",
    description:
      "Marque transações como semanais, mensais ou anuais e confirme as próximas ocorrências por aqui.",
    icon: "lucide:repeat",
    route: "/",
    targetSelector: '[aria-label="Transações recorrentes pendentes"]',
    position: "bottom",
    tips: [
      "Aparece somente quando há ocorrências pendentes de confirmação",
      "Confirme ou pule cada ocorrência",
      "Economize tempo com lançamentos que se repetem",
    ],
  },
  {
    title: "Contas a Pagar",
    description: "Acompanhe lembretes de contas com vencimento próximo.",
    icon: "lucide:calendar-clock",
    route: "/",
    targetSelector: '[aria-label="Contas a pagar próximas do vencimento"]',
    position: "bottom",
    tips: [
      "Aparece somente quando há contas próximas do vencimento",
      "Marque como paga diretamente pelo lembrete",
      "Você também recebe uma notificação do navegador",
    ],
  },
  {
    title: "Contas e Carteiras",
    description:
      "Organize suas finanças em múltiplas contas: conta corrente, cartão de crédito, dinheiro, etc.",
    icon: "lucide:wallet",
    route: "/",
    targetSelector: '[aria-label="Saldo por conta"]',
    position: "right",
    tips: [
      "Veja o saldo individual de cada conta",
      "Associe transações a uma conta específica",
      "Some tudo no saldo global do resumo financeiro",
    ],
  },
  {
    title: "Resumo Financeiro",
    description: "Acompanhe seu saldo, receitas, despesas e investimentos em tempo real.",
    icon: "lucide:wallet",
    route: "/",
    targetSelector: '[aria-label*="Resultado do período"]',
    position: "bottom",
    tips: [
      "Veja seu saldo atual",
      "Acompanhe receitas e despesas",
      "Monitore seus investimentos",
      "Exiba os valores na moeda de sua preferência (configurável em Configurações)",
    ],
  },
  {
    title: "Metas de Economia",
    description: "Crie metas com valor alvo e prazo, e acompanhe o progresso.",
    icon: "lucide:piggy-bank",
    route: "/",
    targetSelector: '[aria-label="Metas de economia"]',
    position: "left",
    tips: [
      "Defina um valor alvo e um prazo",
      "Acompanhe o progresso com uma barra visual",
      "Receba um aviso quando o prazo estiver se aproximando",
    ],
  },
  {
    title: "Orçamentos por Categoria",
    description:
      "Veja seus gastos por categoria e o quanto ainda resta do limite mensal definido.",
    icon: "lucide:bar-chart-3",
    route: "/",
    targetSelector: '[aria-label="Gastos e orçamentos por categoria"]',
    position: "left",
    tips: [
      "Defina os limites mensais em Configurações",
      "Alerta visual quando o gasto se aproxima do limite",
      "Alerta quando o limite é ultrapassado",
    ],
  },
  {
    title: "Gráficos e Análises",
    description: "Veja como seus gastos evoluíram ao longo do período e para onde o dinheiro foi.",
    icon: "lucide:chart-column",
    route: "/",
    targetSelector: '[aria-label="Gráfico de gastos ao longo do período"]',
    position: "right",
    tips: [
      "Barras por dia, semana ou mês, conforme o período",
      "Use \"Ver como tabela\" para ler os valores exatos",
      "Compare com o período anterior nos cartões do resumo",
    ],
  },
  {
    title: "Lista de Transações",
    description: "Acesse todas as suas transações com filtros e busca.",
    icon: "lucide:arrow-left-right",
    route: "/transactions",
    targetSelector: '[aria-label="Navegar para Transações"]',
    position: "top",
    footerTarget: true,
    tips: [
      "Busque transações específicas",
      "Edite ou exclua registros",
      "Ordene por data, valor ou tipo",
      "Filtre também por tags",
    ],
  },
  {
    title: "Exportar e importar CSV",
    description:
      "Exporte suas transações para uma planilha (CSV) ou importe um CSV e a fatura do cartão em PDF.",
    icon: "lucide:download",
    route: "/transactions",
    targetSelector: '[aria-label="Exportar transações para CSV"]',
    position: "bottom",
    tips: [
      "Útil para levar seus dados a uma planilha ou contador",
      "A importação lê o arquivo no seu navegador e pede sua revisão antes de salvar",
      "Fica desabilitado quando não há transações para exportar",
    ],
  },
  {
    title: "Relatório com IA",
    description:
      "Gere relatórios inteligentes sobre suas finanças com análises e dicas personalizadas.",
    icon: "lucide:bot",
    route: "/",
    targetSelector: '[aria-label="Abrir diálogo de relatório de IA"]',
    position: "right",
    tips: [
      "Análise inteligente das suas finanças",
      "Dicas personalizadas de economia",
      "Exporte em PDF ou ouça o relatório em voz alta",
    ],
  },
  {
    title: "Configurações",
    description:
      "Personalize temas, fontes, moeda de exibição e gerencie orçamentos compartilhados.",
    icon: "lucide:settings",
    route: "/settings",
    targetSelector: '[aria-label="Navegar para Configurações"]',
    position: "top",
    footerTarget: true,
    tips: [
      "Temas para daltonismo e alto contraste",
      "Ajuste de tamanho de fonte e fonte para dislexia",
      "Moeda de exibição e orçamentos compartilhados",
    ],
  },
  {
    title: "Moeda de Exibição",
    description:
      "Escolha em qual moeda os valores devem ser exibidos em todo o aplicativo.",
    icon: "lucide:coins",
    route: "/settings",
    targetSelector: "#currency-label",
    position: "bottom",
    tips: [
      "Disponível em real, dólar, euro e libra",
      "Os valores são convertidos automaticamente com taxas de câmbio",
      "Os dados continuam armazenados em reais (BRL)",
    ],
  },
  {
    title: "Orçamentos Compartilhados",
    description:
      "Convide outras pessoas por e-mail para acompanhar um orçamento em conjunto.",
    icon: "lucide:users",
    route: "/settings",
    targetSelector: '[aria-label="Orçamentos compartilhados"]',
    position: "top",
    tips: [
      "Defina limites mensais por categoria para o orçamento compartilhado",
      "Convites são enviados por e-mail e aceitos pelo convidado",
      "Aparece somente depois de criar ou aceitar um orçamento compartilhado",
    ],
  },
  {
    title: "Perfil do Usuário",
    description: "Gerencie suas informações pessoais e preferências da conta.",
    icon: "lucide:user",
    route: "/",
    targetSelector: '[aria-label="Menu do usuário"]',
    position: "bottom",
    footerTarget: true,
    tips: [
      "Atualize seus dados pessoais",
      "Altere sua senha",
      "Faça logout quando necessário",
    ],
  },
];
