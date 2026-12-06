export type LegalBlock =
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] };

export interface LegalSection {
  id: string;
  title: string;
  /** Legal reference shown under the title, e.g. "(Art. 18 da LGPD)". */
  reference?: string;
  blocks: LegalBlock[];
}

export interface LegalDocumentContent {
  title: string;
  version: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
}

/** Bracketed values are placeholders the project owner must fill before publishing. */
export const LEGAL_OWNER = "[NOME COMPLETO DO RESPONSÁVEL]";
export const LEGAL_CONTACT_EMAIL = "[E-MAIL DE CONTATO]";
export const LEGAL_VENUE = "[CIDADE/UF DO FORO]";

export const LEGAL_VERSION = "2.0.0";
export const LEGAL_UPDATED_AT = "6 de dezembro de 2026";

export const PRIVACY_POLICY: LegalDocumentContent = {
  title: "Política de Privacidade",
  version: LEGAL_VERSION,
  updatedAt: LEGAL_UPDATED_AT,
  intro:
    "Esta política explica, em linguagem direta, quais dados o Poupa.ai trata, por quê, com quem os compartilha e como você controla tudo isso, conforme a Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018).",
  sections: [
    {
      id: "quem-somos",
      title: "1. Quem é o responsável pelos seus dados",
      reference: "(Art. 5º, VI e VIII, LGPD)",
      blocks: [
        {
          type: "p",
          text: "O Poupa.ai é um projeto acadêmico, desenvolvido como Trabalho de Conclusão de Curso (TCC). Ainda não existe uma empresa por trás dele (não há CNPJ). Por isso, a pessoa física responsável é quem decide como os dados são tratados (controlador) e também atua como encarregado pelo tratamento de dados.",
        },
        {
          type: "ul",
          items: [
            `Responsável: ${LEGAL_OWNER}`,
            `Contato para assuntos de privacidade: ${LEGAL_CONTACT_EMAIL}`,
            "Quando a empresa for constituída, esta política será atualizada com a razão social e o CNPJ, e você será avisado.",
          ],
        },
      ],
    },
    {
      id: "dados-tratados",
      title: "2. Quais dados tratamos",
      reference: "(Art. 6º, III, LGPD: só o necessário)",
      blocks: [
        {
          type: "ul",
          items: [
            "Conta: nome, e-mail e, se você entrar com o Google, a foto do perfil.",
            "Dados financeiros que você cadastra: transações (nome ou descrição que você escreve, valor, data, categoria, método de pagamento, tags), contas, metas de economia, orçamentos, contas a pagar e transações recorrentes.",
            "Preferências: tema, fonte, tamanho do texto, moeda de exibição e se você concluiu o tour guiado.",
            "Integração com o Telegram (opcional): o identificador do seu chat, o vínculo com a sua conta e o conteúdo das mensagens de texto ou áudio que você envia ao bot para registrar transações.",
            "Uso do app (somente se você permitir analytics): páginas visitadas e eventos de uso, via Google Analytics.",
            "Dados técnicos: endereço IP e informações do navegador, que os provedores de hospedagem, autenticação e APIs recebem em qualquer conexão.",
          ],
        },
        {
          type: "p",
          text: "Não pedimos dados bancários de acesso (agência, conta, senha do banco), CPF nem números de cartão. Não é preciso informar nada disso para usar o app.",
        },
      ],
    },
    {
      id: "importacoes",
      title: "3. Importação de fatura em PDF e de arquivos CSV",
      blocks: [
        {
          type: "p",
          text: "A leitura da fatura em PDF e do CSV acontece inteiramente no seu navegador. O arquivo, a senha do PDF e o texto lido não são enviados a nenhum servidor nem a serviços de inteligência artificial. Linhas que contêm CPF, número de cartão ou palavras como titular e endereço são descartadas na leitura.",
        },
        {
          type: "p",
          text: "Só as transações que você revisar e confirmar são salvas na sua conta. Cancelar a importação descarta tudo.",
        },
      ],
    },
    {
      id: "finalidades",
      title: "4. Para que usamos os dados",
      reference: "(Art. 6º, I e II, LGPD)",
      blocks: [
        {
          type: "ul",
          items: [
            "Prestar o serviço de gestão financeira pessoal: registrar e mostrar suas transações, contas, metas e orçamentos.",
            "Gerar o relatório com inteligência artificial, quando você clica em gerar.",
            "Registrar transações pelo Telegram, quando você vincula o bot.",
            "Permitir orçamentos compartilhados com pessoas que você convida.",
            "Manter a segurança da conta e prevenir abusos (por exemplo, limitar quantos relatórios de IA cada conta gera por hora).",
            "Medir o uso do app e melhorá-lo, se você permitir analytics.",
            "Fins acadêmicos do TCC, sempre com dados agregados e sem identificar você.",
          ],
        },
      ],
    },
    {
      id: "bases-legais",
      title: "5. Em que base legal nos apoiamos",
      reference: "(Art. 7º, LGPD)",
      blocks: [
        {
          type: "ul",
          items: [
            "Execução do serviço que você pediu (Art. 7º, V): conta, transações, contas, metas, orçamentos, importações.",
            "Consentimento (Art. 7º, I): analytics, funcionalidade (lembrar moeda e tour), integração com o Telegram e envio de dados ao Google Gemini no relatório de IA. Você pode retirar o consentimento quando quiser.",
            "Legítimo interesse (Art. 7º, IX): segurança, prevenção de fraude e abuso.",
          ],
        },
        {
          type: "p",
          text: "A aplicação de bases legais próprias para atividades de pesquisa acadêmica depende de análise do orientador ou de assessoria jurídica. [REVISAR COM ORIENTADOR/ASSESSORIA JURÍDICA ANTES DE PUBLICAR]",
        },
      ],
    },
    {
      id: "compartilhamento",
      title: "6. Com quem compartilhamos",
      reference: "(Art. 7º, §5º e Art. 9º, V, LGPD)",
      blocks: [
        {
          type: "p",
          text: "Não vendemos nem alugamos seus dados. Eles passam apenas pelos serviços abaixo, necessários para o app funcionar:",
        },
        {
          type: "table",
          headers: ["Serviço", "Para quê", "O que recebe"],
          rows: [
            [
              "Google Firebase (Authentication e Firestore)",
              "Login e armazenamento dos seus dados",
              "Dados da conta e todos os dados financeiros que você cadastra",
            ],
            [
              "Google Gemini API",
              "Relatório de IA e leitura de mensagens do bot do Telegram",
              "Relatório: apenas data, valor, tipo e categoria das transações do período, sem nomes nem tags. Telegram: o texto ou o áudio que você enviar",
            ],
            [
              "Telegram",
              "Bot opcional para registrar transações",
              "As mensagens trocadas com o bot e seu identificador de chat",
            ],
            [
              "Google Analytics",
              "Estatísticas de uso (somente com sua permissão)",
              "Páginas visitadas, eventos e identificadores de navegador",
            ],
            [
              "open.er-api.com",
              "Taxas de câmbio, só se você escolher uma moeda diferente do real",
              "Apenas os dados técnicos de uma conexão comum (como o IP). Nenhum dado financeiro",
            ],
            [
              "Provedor de hospedagem (Netlify ou Vercel)",
              "Entregar o app e executar as funções do servidor",
              "Dados técnicos de conexão",
            ],
          ],
        },
        {
          type: "p",
          text: "Sobre o Gemini: pelos termos do Google, no plano gratuito da API o conteúdo enviado pode ser usado para melhorar produtos do Google e lido por revisores humanos; no plano pago isso não ocorre. Por isso enviamos o mínimo possível e nunca texto livre das suas transações no relatório. Não escreva dados pessoais, senhas ou números de documentos nas mensagens do bot.",
        },
        {
          type: "p",
          text: "Em orçamentos compartilhados, as pessoas que você convida veem os limites e o andamento desse orçamento, e não as suas outras transações.",
        },
      ],
    },
    {
      id: "seguranca",
      title: "7. Segurança",
      reference: "(Art. 46, LGPD)",
      blocks: [
        {
          type: "ul",
          items: [
            "Conexões protegidas por TLS e dados criptografados em repouso pelo Firebase.",
            "Regras de acesso para que cada conta leia apenas os próprios dados.",
            "Chaves de IA guardadas apenas no servidor, nunca no navegador.",
            "O relatório de IA exige login, tem limite de uso por conta e envia somente dados estruturados.",
            "Mensagens do Telegram são validadas por um segredo e nenhuma transação é salva sem a sua confirmação no bot.",
          ],
        },
        {
          type: "p",
          text: "Nenhum sistema é totalmente imune a falhas. Em caso de incidente que possa causar risco relevante a você, avisaremos você e a ANPD, conforme o Art. 48 da LGPD.",
        },
      ],
    },
    {
      id: "retencao",
      title: "8. Por quanto tempo guardamos",
      reference: "(Art. 15 e 16, LGPD)",
      blocks: [
        {
          type: "ul",
          items: [
            "Dados da conta e financeiros: enquanto a conta existir.",
            "Ao pedir a exclusão da conta, apagamos seus dados em até 30 dias, salvo obrigação legal de guardar algo.",
            "Registros temporários do bot do Telegram: apagados quando você confirma ou cancela a transação e, se ficarem sem resposta, removidos depois de 24 horas.",
            "Códigos de vínculo do Telegram: expiram em 10 minutos.",
            "Registro da sua escolha de cookies: guardado no seu navegador até você apagá-lo.",
            "Cópias mantidas por provedores (como backups e logs) seguem os prazos deles e podem levar mais tempo para desaparecer.",
          ],
        },
      ],
    },
    {
      id: "direitos",
      title: "9. Seus direitos",
      reference: "(Art. 18, LGPD)",
      blocks: [
        {
          type: "p",
          text: "Você pode pedir a qualquer momento, de graça, pelo contato da seção 1:",
        },
        {
          type: "ul",
          items: [
            "confirmar que tratamos seus dados e acessá-los;",
            "corrigir dados incompletos, inexatos ou desatualizados;",
            "anonimizar, bloquear ou eliminar dados desnecessários, excessivos ou tratados em desacordo com a LGPD;",
            "levar seus dados a outro serviço (portabilidade). A exportação em CSV já está disponível na tela de transações;",
            "eliminar os dados tratados com base no seu consentimento;",
            "saber com quais entidades públicas e privadas compartilhamos seus dados;",
            "saber que pode não dar consentimento e quais são as consequências disso. Por exemplo, sem permitir funcionalidade, a moeda volta para o real a cada visita;",
            "retirar o consentimento, o que também pode ser feito em Configurações, em Privacidade e cookies;",
            "se opor a um tratamento feito sem consentimento que descumpra a LGPD.",
          ],
        },
        {
          type: "p",
          text: "Respondemos o mais rápido possível e, para o pedido de confirmação ou acesso, em até 15 dias (Art. 19, II). Se não ficar satisfeito, você pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).",
        },
        {
          type: "p",
          text: "O relatório de IA é um resumo informativo e não toma decisões automatizadas sobre você.",
        },
      ],
    },
    {
      id: "cookies",
      title: "10. Cookies e armazenamento no navegador",
      blocks: [
        {
          type: "p",
          text: "Dividimos em três categorias. Você escolhe no aviso inicial e muda depois em Configurações. Se desligar uma categoria, apagamos o que ela tinha guardado.",
        },
        {
          type: "table",
          headers: ["Nome", "Para quê", "Categoria", "Duração"],
          rows: [
            ["Sessão do Firebase / VueFire", "Manter você logado", "Essencial", "Até o logout ou expirar"],
            ["theme, fontFamily, fontSize", "Tema, fonte e tamanho do texto escolhidos por você (acessibilidade)", "Essencial", "1 ano"],
            ["poupa-ai-cookie-consent", "Guardar sua escolha de cookies e a versão desta política", "Essencial", "Até você apagar"],
            ["Cache do app (PWA)", "Abrir o app mais rápido e funcionar offline", "Essencial", "Até atualizar"],
            ["onboarding-completed", "Lembrar que você concluiu o tour guiado", "Funcionalidade", "1 ano"],
            ["poupa-ai:selected-currency", "Lembrar a moeda de exibição", "Funcionalidade", "Até você apagar"],
            ["_ga, _ga_*", "Estatísticas de uso do Google Analytics", "Analytics", "Até 2 anos"],
          ],
        },
        {
          type: "p",
          text: "Tema, fonte e tamanho do texto são essenciais porque você os escolhe para conseguir usar o app, e o app não deveria perder essas escolhas a cada visita.",
        },
      ],
    },
    {
      id: "transferencia",
      title: "11. Transferência para fora do Brasil",
      reference: "(Art. 33, LGPD)",
      blocks: [
        {
          type: "p",
          text: "Google, Telegram e os provedores de hospedagem têm servidores em outros países, como os Estados Unidos. Os dados podem ser tratados nesses locais com base nas cláusulas contratuais e nas garantias oferecidas por esses provedores e, quando for o caso, no seu consentimento específico, que você dá ao usar o relatório de IA ou o bot do Telegram.",
        },
      ],
    },
    {
      id: "menores",
      title: "12. Crianças e adolescentes",
      reference: "(Art. 14, LGPD)",
      blocks: [
        {
          type: "p",
          text: "O Poupa.ai é destinado a maiores de 18 anos. Não coletamos dados de crianças e adolescentes de propósito. Se identificarmos uma conta de menor, vamos encerrá-la e apagar os dados. Se você é responsável por um menor e acha que isso ocorreu, escreva para o contato da seção 1.",
        },
      ],
    },
    {
      id: "alteracoes",
      title: "13. Mudanças nesta política",
      blocks: [
        {
          type: "p",
          text: "Sempre que mudarmos algo relevante, atualizamos a versão e a data no topo, avisamos no app e, se a mudança afetar cookies, pedimos sua escolha de novo.",
        },
        {
          type: "ul",
          items: [
            "2.0.0 (6 de dezembro de 2026): texto reescrito para o projeto acadêmico, importações feitas no navegador, relatório de IA movido para o servidor, chat de IA removido, cookies separados em categorias reais.",
            "1.0.0 (31 de agosto de 2026): primeira versão.",
          ],
        },
      ],
    },
  ],
};

export const TERMS_OF_USE: LegalDocumentContent = {
  title: "Termos de Uso",
  version: LEGAL_VERSION,
  updatedAt: LEGAL_UPDATED_AT,
  intro:
    "Estes termos explicam as regras para usar o Poupa.ai. Ao criar uma conta você declara que leu e concorda com eles e com a Política de Privacidade.",
  sections: [
    {
      id: "sobre",
      title: "1. Sobre o Poupa.ai",
      blocks: [
        {
          type: "p",
          text: `O Poupa.ai é um projeto acadêmico (Trabalho de Conclusão de Curso) mantido por ${LEGAL_OWNER}. É oferecido de graça, sem fins lucrativos e em fase de desenvolvimento, por isso pode mudar, ficar indisponível ou ser encerrado.`,
        },
      ],
    },
    {
      id: "requisitos",
      title: "2. Quem pode usar",
      blocks: [
        {
          type: "p",
          text: "Pessoas com 18 anos ou mais e plena capacidade civil. Uma pessoa pode ter uma conta, e as informações do cadastro devem ser verdadeiras.",
        },
      ],
    },
    {
      id: "conta",
      title: "3. Sua conta",
      blocks: [
        {
          type: "p",
          text: "Você é responsável por manter sua senha em segredo e por tudo o que acontece na sua conta. Avise-nos se suspeitar de acesso indevido.",
        },
      ],
    },
    {
      id: "uso",
      title: "4. Como usar o app",
      blocks: [
        {
          type: "p",
          text: "É proibido:",
        },
        {
          type: "ul",
          items: [
            "tentar acessar dados de outras pessoas ou burlar a segurança do app;",
            "usar scripts ou automações que sobrecarreguem o serviço ou driblem os limites de uso;",
            "enviar conteúdo ilegal ou dados de terceiros sem autorização;",
            "usar o app para lavagem de dinheiro, fraude ou qualquer atividade ilícita.",
          ],
        },
      ],
    },
    {
      id: "dados",
      title: "5. Seus dados e importações",
      blocks: [
        {
          type: "p",
          text: "Os dados que você cadastra continuam sendo seus. Ao importar uma fatura em PDF ou um CSV, você declara ter o direito de usar esses arquivos. A leitura é automática e pode errar ou deixar linhas de fora, então revise tudo antes de confirmar. Recomendamos exportar um CSV de vez em quando como cópia de segurança.",
        },
      ],
    },
    {
      id: "ia",
      title: "6. Inteligência artificial e integrações",
      blocks: [
        {
          type: "ul",
          items: [
            "O relatório de IA pode conter erros e não é recomendação de investimento nem aconselhamento financeiro, contábil ou jurídico.",
            "Cada conta pode gerar um número limitado de relatórios por hora e por períodos de até 1 ano.",
            "O bot do Telegram só salva uma transação depois que você confirma no próprio bot.",
            "Integrações dependem de terceiros (Google, Telegram) e seguem os termos deles.",
          ],
        },
      ],
    },
    {
      id: "planos",
      title: "7. Planos",
      blocks: [
        {
          type: "p",
          text: "Todas as funcionalidades são gratuitas. A tela de planos é apenas uma demonstração: nenhuma cobrança é feita e nenhum dado de pagamento é coletado.",
        },
      ],
    },
    {
      id: "compartilhados",
      title: "8. Orçamentos compartilhados",
      blocks: [
        {
          type: "p",
          text: "Quem cria o orçamento compartilhado é responsável por convidar apenas pessoas que concordam em participar. Os membros enxergam os limites e o andamento desse orçamento. Sair ou ser removido encerra o acesso.",
        },
      ],
    },
    {
      id: "responsabilidade",
      title: "9. Disponibilidade e responsabilidade",
      blocks: [
        {
          type: "p",
          text: "O serviço é oferecido no estado em que está, sem garantia de funcionamento contínuo ou livre de erros. Na extensão permitida pela lei, o responsável não responde por perdas indiretas, falhas de terceiros ou decisões financeiras tomadas com base nas informações do app. Isso não afasta direitos que a lei, inclusive o Código de Defesa do Consumidor, garanta a você.",
        },
      ],
    },
    {
      id: "propriedade",
      title: "10. Propriedade intelectual",
      blocks: [
        {
          type: "p",
          text: "O nome, a marca, o design e o código do Poupa.ai pertencem ao responsável pelo projeto. Seus dados continuam sendo seus.",
        },
      ],
    },
    {
      id: "encerramento",
      title: "11. Encerramento",
      blocks: [
        {
          type: "p",
          text: "Você pode pedir o encerramento da conta e a exclusão dos seus dados a qualquer momento. Podemos suspender contas que violem estes termos ou coloquem o serviço em risco. A exclusão segue os prazos da Política de Privacidade.",
        },
      ],
    },
    {
      id: "mudancas",
      title: "12. Mudanças nos termos",
      blocks: [
        {
          type: "p",
          text: "Podemos atualizar estes termos. Mudanças relevantes são avisadas no app antes de valerem. Continuar usando depois do aviso significa que você aceitou a nova versão; se não concordar, pode encerrar a conta.",
        },
      ],
    },
    {
      id: "lei",
      title: "13. Lei aplicável e contato",
      blocks: [
        {
          type: "p",
          text: `Valem as leis do Brasil. Para resolver conflitos, fica eleito o foro de ${LEGAL_VENUE}, ressalvado o direito do consumidor de ajuizar ação no foro do seu domicílio. Dúvidas: ${LEGAL_CONTACT_EMAIL}.`,
        },
      ],
    },
  ],
};
