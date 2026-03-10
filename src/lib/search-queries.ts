// Categorias de negócios e suas variações para buscas
const CATEGORY_VARIATIONS: Record<string, string[]> = {
  restaurantes: [
    "restaurantes",
    "lanchonetes",
    "pizzarias",
    "bares",
    "cafeterias",
    "padarias",
    "food trucks",
    "delivery de comida",
  ],
  clinicas: [
    "clínicas médicas",
    "consultórios médicos",
    "clínicas odontológicas",
    "dentistas",
    "clínicas de estética",
    "laboratórios",
    "fisioterapia",
  ],
  advocacia: [
    "escritórios de advocacia",
    "advogados",
    "escritórios jurídicos",
  ],
  contabilidade: [
    "escritórios de contabilidade",
    "contadores",
    "consultoria contábil",
  ],
  imobiliarias: [
    "imobiliárias",
    "corretores de imóveis",
    "construtoras",
    "incorporadoras",
  ],
  academias: [
    "academias",
    "crossfit",
    "estúdios de pilates",
    "personal trainers",
    "centros esportivos",
  ],
  saloes: [
    "salões de beleza",
    "barbearias",
    "estúdios de estética",
    "clínicas de estética",
    "spas",
  ],
  oficinas: [
    "oficinas mecânicas",
    "auto center",
    "concessionárias",
    "lava rápido",
    "autopeças",
  ],
  lojas: [
    "lojas de roupas",
    "boutiques",
    "lojas de calçados",
    "lojas de acessórios",
    "comércio varejista",
  ],
  educacao: [
    "escolas",
    "cursos",
    "escolas de idiomas",
    "cursos profissionalizantes",
    "escolas de música",
  ],
  tecnologia: [
    "empresas de tecnologia",
    "startups",
    "agências digitais",
    "empresas de software",
    "consultorias de TI",
  ],
  industria: [
    "indústrias",
    "fábricas",
    "metalúrgicas",
    "manufatura",
  ],
  outros: [],
};

// Inferência de categoria baseada no produto/serviço do usuário
function inferTargetCategories(
  productDescription: string,
  productCategory: string
): string[] {
  const desc = productDescription.toLowerCase();
  const cat = productCategory.toLowerCase();
  
  // Se a categoria já está mapeada, usar as variações
  for (const [key, variations] of Object.entries(CATEGORY_VARIATIONS)) {
    if (cat.includes(key) || key.includes(cat)) {
      return variations.length > 0 ? variations : [cat];
    }
  }
  
  // Inferência baseada em palavras-chave do produto
  const inferences: string[] = [];
  
  if (desc.includes("pdv") || desc.includes("caixa") || desc.includes("vendas")) {
    inferences.push(...CATEGORY_VARIATIONS.restaurantes);
    inferences.push(...CATEGORY_VARIATIONS.lojas);
  }
  
  if (desc.includes("gestão") || desc.includes("erp") || desc.includes("sistema")) {
    inferences.push(...CATEGORY_VARIATIONS.industria);
    inferences.push(...CATEGORY_VARIATIONS.tecnologia);
  }
  
  if (desc.includes("agendamento") || desc.includes("agenda")) {
    inferences.push(...CATEGORY_VARIATIONS.clinicas);
    inferences.push(...CATEGORY_VARIATIONS.saloes);
  }
  
  if (desc.includes("estoque") || desc.includes("inventário")) {
    inferences.push(...CATEGORY_VARIATIONS.lojas);
    inferences.push(...CATEGORY_VARIATIONS.industria);
  }
  
  if (desc.includes("marketing") || desc.includes("redes sociais")) {
    // Marketing pode servir qualquer negócio
    inferences.push("empresas", "negócios locais", "comércios");
  }
  
  // Se não conseguiu inferir, usar a categoria diretamente
  if (inferences.length === 0) {
    return [productCategory];
  }
  
  return [...new Set(inferences)]; // Remove duplicatas
}

export interface SearchQueryInput {
  productName: string;
  productCategory: string;
  productDescription: string;
  targetClientProfile: string;
  region: string;
  leadsCount: number;
}

export function generateSearchQueries(input: SearchQueryInput): string[] {
  const {
    productCategory,
    productDescription,
    targetClientProfile,
    region,
    leadsCount,
  } = input;

  // Inferir categorias alvo baseado no produto e perfil do cliente
  const targetCategories = inferTargetCategories(
    productDescription + " " + targetClientProfile,
    productCategory
  );

  // Limitar número de queries baseado na quantidade de leads
  // Mais leads = mais variações de busca
  const maxQueries = Math.min(Math.ceil(leadsCount / 20), 10);
  const selectedCategories = targetCategories.slice(0, maxQueries);

  // Gerar queries combinando categorias com região
  const queries: string[] = [];

  for (const category of selectedCategories) {
    queries.push(`${category} em ${region}`);
  }

  // Se ainda há espaço, adicionar variações
  if (queries.length < maxQueries && region.toLowerCase() !== "brasil") {
    // Adicionar busca mais ampla
    queries.push(`${productCategory} ${region}`);
  }

  return queries;
}

export function generateGoogleSearchQueries(input: SearchQueryInput): string[] {
  const { productCategory, region } = input;
  
  // Queries complementares para Google Search
  return [
    `${productCategory} ${region} contato`,
    `lista ${productCategory} ${region}`,
    `melhores ${productCategory} ${region}`,
  ];
}

export function inferPossibleService(
  leadCategory: string,
  productName: string,
  productDescription: string,
  targetClientProfile: string = ""
): string {
  // Inferir qual serviço o lead pode precisar baseado no produto do usuário
  const desc = productDescription.toLowerCase();
  const profile = targetClientProfile.toLowerCase();
  const combined = desc + " " + profile;

  if (combined.includes("pdv") || combined.includes("caixa")) {
    return `Sistema de PDV / Automação de vendas`;
  }

  if (combined.includes("gestão") || combined.includes("erp")) {
    return `Sistema de gestão empresarial`;
  }

  if (combined.includes("agendamento") || combined.includes("agenda")) {
    return `Sistema de agendamento online`;
  }

  if (combined.includes("estoque") || combined.includes("inventário")) {
    return `Controle de estoque e inventário`;
  }

  if (combined.includes("marketing") || combined.includes("redes sociais")) {
    return `Marketing digital e redes sociais`;
  }

  if (combined.includes("site") || combined.includes("website")) {
    return `Criação de site / presença digital`;
  }

  if (combined.includes("app") || combined.includes("aplicativo")) {
    return `Desenvolvimento de aplicativo`;
  }

  if (combined.includes("consultoria")) {
    return `Consultoria especializada`;
  }

  // Se há um perfil de cliente definido, usar como base
  if (targetClientProfile && targetClientProfile.length > 10) {
    return `${productName} - ${targetClientProfile.slice(0, 50)}...`;
  }

  // Fallback: usar o nome do produto
  return productName;
}
