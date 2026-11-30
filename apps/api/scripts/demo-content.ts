import { siteCreateSchema, type SiteCreate } from "@portal/contracts";

const pages = [
  [
    "sobre-a-prefeitura",
    "Conheça a prefeitura",
    "Conheça os canais oficiais, os serviços municipais e as equipes responsáveis por orientar quem mora na cidade.",
  ],
  [
    "historia",
    "História do município",
    "A cidade de demonstração nasceu ao redor de uma praça e cresceu com a chegada de pequenas comunidades rurais.",
    "sobre-a-prefeitura",
  ],
  [
    "atendimento",
    "Atendimento ao cidadão",
    "O balcão de atendimento orienta a população e encaminha pedidos para a secretaria responsável.",
  ],
  [
    "calendario",
    "Calendário municipal",
    "Consulte as datas das atividades comunitárias e os horários especiais de atendimento.",
  ],
  [
    "educacao",
    "Rede municipal de ensino",
    "A matrícula pode ser acompanhada pela família. Veja a Carta de Serviços para consultar etapas e requisitos.",
  ],
  [
    "saude",
    "Unidades de saúde",
    "A rede de atenção básica organiza o atendimento por território. Procure a unidade de referência do seu bairro.",
  ],
  [
    "esporte",
    "Esporte e lazer",
    "A prefeitura oferece atividades em quadras, praças e espaços de convivência.",
  ],
  [
    "meio-ambiente",
    "Coleta e meio ambiente",
    "A coleta domiciliar e os pontos de entrega de recicláveis fazem parte do cuidado com os espaços públicos.",
  ],
  [
    "tributos",
    "IPTU e tributos municipais",
    "Os serviços de segunda via do IPTU e emissão de certidão estão reunidos na Carta de Serviços.",
  ],
  [
    "participacao",
    "Participação da comunidade",
    "Acompanhe os encontros de bairro e as atividades abertas à participação de moradores.",
  ],
] as const;
const news = [
  [
    "atendimento-ao-cidadao",
    "Atendimento ao cidadão",
    "Serviços",
    "O balcão central ampliou o atendimento para orientar residentes sobre protocolos e emissão de documentos.",
  ],
  [
    "reforma-da-praca",
    "Praça do bairro recebe melhorias",
    "Obras",
    "A equipe municipal iniciou a revitalização do espaço de convivência com novos bancos e iluminação.",
  ],
  [
    "rota-da-coleta",
    "Nova rota de coleta seletiva",
    "Meio ambiente",
    "A coleta seletiva passa a atender dois bairros de demonstração em dias alternados.",
  ],
  [
    "encontro-de-artesaos",
    "Feira reúne artesãos no fim de semana",
    "Cultura",
    "A praça central recebe uma feira de artesanato com exposição de produtos feitos pela comunidade.",
  ],
  [
    "orientacao-iptu",
    "Equipe orienta sobre segunda via do IPTU",
    "Serviços",
    "A Secretaria de Finanças reúne na Carta de Serviços o passo a passo para emitir a segunda via.",
  ],
  [
    "hortas-escolares",
    "Estudantes cultivam hortas comunitárias",
    "Educação",
    "A ação integra atividades de ciências e cuidado com o ambiente na rede municipal.",
  ],
  [
    "vacinas-na-rede",
    "Unidades lançam campanha de vacinação",
    "Saúde",
    "As equipes de atenção básica organizam ações de orientação sobre a atualização da caderneta.",
  ],
  [
    "oficinas-de-esporte",
    "Programação de esporte chega às praças",
    "Esporte",
    "Turmas de recreação e caminhada orientada integram a programação comunitária.",
  ],
  [
    "encontro-de-bairro",
    "Moradores participam de encontro comunitário",
    "Participação",
    "O encontro reúne propostas sobre manutenção das vias e cuidado das áreas de convivência.",
  ],
  [
    "biblioteca-aberta",
    "Biblioteca abre novas turmas de leitura",
    "Cultura",
    "O projeto oferece encontros semanais de leitura para diferentes faixas etárias.",
  ],
  [
    "matricula-escolar",
    "Rede municipal divulga orientações para matrícula",
    "Educação",
    "As famílias podem consultar a Carta de Serviços para preparar a documentação e acompanhar o pedido.",
  ],
  [
    "oficinas-culturais",
    "Inscrições para oficinas culturais",
    "Cultura",
    "O centro cultural abre vagas para oficinas livres de música, artes visuais e artesanato.",
  ],
] as const;
const units = [
  ["administracao", "Secretaria de Administração", "Equipe de Gestão", "Centro Administrativo"],
  ["financas", "Secretaria de Finanças", "Equipe de Finanças", "Balcão de Tributos"],
  ["educacao", "Secretaria de Educação", "Equipe da Rede Municipal", "Centro Pedagógico"],
  ["saude", "Secretaria de Saúde", "Equipe de Atenção Básica", "Central de Saúde"],
  [
    "assistencia-social",
    "Secretaria de Assistência Social",
    "Equipe de Referência",
    "Centro de Atendimento Social",
  ],
  ["obras", "Secretaria de Obras", "Equipe de Manutenção", "Central de Serviços Urbanos"],
  ["meio-ambiente", "Secretaria de Meio Ambiente", "Equipe Ambiental", "Centro de Reciclagem"],
  ["cultura-e-esporte", "Secretaria de Cultura e Esporte", "Equipe de Cultura", "Centro Cultural"],
] as const;
const services = [
  [
    "segunda-via-iptu",
    "2ª via do IPTU",
    "Número da inscrição imobiliária e documento do titular.",
    "Informe a inscrição no balcão e confira os dados da guia.",
    "No mesmo atendimento",
    "Balcão de Tributos",
  ],
  [
    "nota-fiscal",
    "Nota fiscal eletrônica",
    "Cadastro municipal e documento do responsável.",
    "Solicite orientação de acesso e confirme o cadastro da atividade.",
    "Até 2 dias úteis",
    "Balcão de Tributos",
  ],
  [
    "certidao-negativa",
    "Certidão negativa municipal",
    "Número do cadastro e documento de identificação.",
    "Solicite a consulta de débitos e receba a certidão se estiver regular.",
    "Até 2 dias úteis",
    "Balcão de Tributos",
  ],
  [
    "matricula-escolar",
    "Matrícula escolar",
    "Documento do estudante, do responsável e comprovante de endereço.",
    "Escolha uma unidade e entregue os documentos no período de matrícula.",
    "Conforme calendário da rede",
    "Secretaria da escola",
  ],
  [
    "transporte-escolar",
    "Transporte escolar",
    "Comprovante de matrícula e endereço.",
    "Registre o pedido na escola e aguarde a confirmação da rota.",
    "Até 10 dias úteis",
    "Secretaria da escola",
  ],
  [
    "agendar-consulta",
    "Agendar consulta",
    "Documento de identificação e cartão do SUS.",
    "Procure a unidade de referência e confirme a data disponível.",
    "Conforme agenda da unidade",
    "Unidade básica de saúde",
  ],
  [
    "vacinacao",
    "Vacinação",
    "Documento e caderneta de vacinação.",
    "Apresente a caderneta para avaliação da equipe.",
    "Por ordem de chegada",
    "Sala de vacinação",
  ],
  [
    "cadastro-social",
    "Orientação sobre Cadastro Único",
    "Documentos da família e comprovante de endereço, se disponível.",
    "Agende a entrevista com a equipe de referência.",
    "Conforme agenda de atendimento",
    "Centro de Atendimento Social",
  ],
  [
    "iluminacao-publica",
    "Solicitar reparo de iluminação",
    "Localização do poste e descrição da falha.",
    "Registre a solicitação e acompanhe o protocolo.",
    "Triagem em até 3 dias úteis",
    "Central de Serviços Urbanos",
  ],
  [
    "manutencao-de-vias",
    "Solicitar manutenção de via",
    "Endereço e descrição da ocorrência.",
    "Registre a demanda para vistoria da equipe.",
    "Triagem em até 5 dias úteis",
    "Central de Serviços Urbanos",
  ],
  [
    "coleta-seletiva",
    "Consultar coleta seletiva",
    "Nome do bairro ou endereço.",
    "Consulte a rota e o dia da coleta no atendimento.",
    "No mesmo atendimento",
    "Central de Reciclagem",
  ],
  [
    "descarte-de-volumosos",
    "Orientação para descarte de volumosos",
    "Descrição e quantidade dos materiais.",
    "Consulte a equipe sobre o ponto de entrega.",
    "No mesmo atendimento",
    "Central de Reciclagem",
  ],
  [
    "oficinas-culturais",
    "Inscrever-se em oficina cultural",
    "Documento pessoal e idade mínima conforme a oficina.",
    "Consulte as vagas e confirme a inscrição.",
    "Conforme calendário das oficinas",
    "Centro Cultural",
  ],
  [
    "biblioteca-municipal",
    "Cadastro na biblioteca municipal",
    "Documento de identificação e comprovante de endereço.",
    "Apresente os documentos no balcão para criar o cadastro.",
    "No mesmo atendimento",
    "Biblioteca Municipal",
  ],
  [
    "protocolo-geral",
    "Acompanhar protocolo municipal",
    "Número do protocolo e documento do solicitante.",
    "Informe o número e consulte o andamento do pedido.",
    "No mesmo atendimento",
    "Balcão de Atendimento",
  ],
] as const;

function body(message: string) {
  return {
    type: "doc" as const,
    content: [
      { type: "paragraph" as const, content: [{ type: "text" as const, text: message }] },
      {
        type: "paragraph" as const,
        content: [
          { type: "text" as const, text: "Conteúdo fictício do Portal Municipal de Demonstração." },
        ],
      },
    ],
  };
}

export type DemoEntry = SiteCreate & { parentSlug?: string };

export const primaryEntries: DemoEntry[] = [
  ...pages.map(([slug, title, message, parentSlug]) => ({
    ...siteCreateSchema.parse({ slug, payload: { kind: "page", title, body: body(message) } }),
    parentSlug,
  })),
  ...news.map(([slug, title, category, message]) =>
    siteCreateSchema.parse({
      slug,
      payload: { kind: "news", title, category, body: body(message) },
    }),
  ),
  ...units.map(([slug, title, responsible, address]) =>
    siteCreateSchema.parse({
      slug,
      payload: {
        kind: "org-unit",
        title,
        responsible,
        address: address + " (endereço fictício)",
        hours: "De segunda a sexta, das 8h às 16h.",
        contact: "Atendimento presencial na unidade de demonstração.",
      },
    }),
  ),
  ...services.map(([slug, title, requirements, steps, deadline, channel]) =>
    siteCreateSchema.parse({
      slug,
      payload: {
        kind: "service",
        title,
        requirements,
        steps,
        deadline,
        channel,
        cost: "Gratuito neste exemplo fictício.",
      },
    }),
  ),
];

export const secondaryEntries: DemoEntry[] = [
  // Deliberately reuse a public URL with different content to show the host boundary.
  siteCreateSchema.parse({
    slug: "sobre-a-prefeitura",
    payload: {
      kind: "page",
      title: "Conheça o município de teste",
      body: body("Página exclusiva do segundo órgão fictício."),
    },
  }),
  siteCreateSchema.parse({
    slug: "atendimento-ao-cidadao",
    payload: {
      kind: "news",
      title: "Boletim exclusivo do órgão de teste",
      category: "Demonstração",
      body: body("Esta notícia só aparece no domínio do segundo órgão."),
    },
  }),
];
