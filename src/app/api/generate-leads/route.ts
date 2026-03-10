import { NextRequest, NextResponse } from "next/server";
import {
  runGoogleMapsActor,
  waitForRun,
  getDatasetItems,
  GoogleMapsPlace,
} from "@/lib/apify-client";
import { generateSearchQueries } from "@/lib/search-queries";
import { processLeads } from "@/lib/process-leads";
import { generateExcel } from "@/lib/generate-excel";

// Configuração de runtime - Netlify tem limite de 10s (free) ou 26s (pro)
// Para operações longas, considere usar Background Functions
export const maxDuration = 60;

export interface GenerateLeadsRequest {
  productName: string;
  productCategory: string;
  productDescription: string;
  targetClientProfile: string;
  leadsCount: number;
  region: string;
}

export async function POST(request: NextRequest) {
  try {
    // Verificar token da API antes de processar
    if (!process.env.APIFY_API_TOKEN) {
      console.error("❌ APIFY_API_TOKEN não configurado");
      return NextResponse.json(
        { error: "Configuração do servidor incompleta. APIFY_API_TOKEN não encontrado." },
        { status: 500 }
      );
    }

    const body: GenerateLeadsRequest = await request.json();

    // Validação básica
    if (
      !body.productName ||
      !body.productCategory ||
      !body.productDescription ||
      !body.targetClientProfile ||
      !body.leadsCount ||
      !body.region
    ) {
      return NextResponse.json(
        { error: "Todos os campos são obrigatórios" },
        { status: 400 }
      );
    }

    if (body.leadsCount < 10 || body.leadsCount > 100) {
      return NextResponse.json(
        { error: "Quantidade de leads deve ser entre 10 e 100" },
        { status: 400 }
      );
    }

    console.log("🚀 Starting lead generation for:", body.productName);

    // 1. Gerar queries de busca
    const searchQueries = generateSearchQueries({
      productName: body.productName,
      productCategory: body.productCategory,
      productDescription: body.productDescription,
      targetClientProfile: body.targetClientProfile,
      region: body.region,
      leadsCount: body.leadsCount,
    });

    console.log("🔍 Search queries:", searchQueries);

    // 2. Executar Google Maps Scraper
    console.log("📍 Starting Google Maps scraper...");
    const runId = await runGoogleMapsActor(
      searchQueries,
      body.leadsCount * 2 // Buscar mais para ter margem após filtros
    );

    console.log("⏳ Waiting for Google Maps results...", runId);
    // Timeout reduzido para evitar 502 no Netlify (funções serverless têm limite de tempo)
    const datasetId = await waitForRun(runId, 55);

    // 3. Obter resultados
    console.log("📥 Getting dataset items...");
    const places = await getDatasetItems<GoogleMapsPlace>(datasetId);

    console.log(`✅ Got ${places.length} places from Google Maps`);

    // 4. Processar e filtrar leads
    const leads = processLeads({
      places,
      productName: body.productName,
      productDescription: body.productDescription,
      targetClientProfile: body.targetClientProfile,
      maxLeads: body.leadsCount,
    });

    console.log(`📊 Processed ${leads.length} qualified leads`);

    if (leads.length === 0) {
      return NextResponse.json(
        {
          error:
            "Não foi possível encontrar leads com os critérios especificados. Tente ampliar a região ou categoria.",
        },
        { status: 404 }
      );
    }

    // 5. Gerar Excel
    console.log("📝 Generating Excel file...");
    const excelBuffer = await generateExcel(leads);

    // 6. Retornar arquivo
    const today = new Date().toISOString().split("T")[0];
    // Sanitizar filename - remover emojis e caracteres especiais
    const safeCategory = body.productCategory
      .replace(/[\u{1F600}-\u{1F6FF}]/gu, "") // Remover emojis
      .replace(/[\u{2600}-\u{26FF}]/gu, "")   // Remover símbolos
      .replace(/[\u{2700}-\u{27BF}]/gu, "")   // Remover dingbats
      .replace(/[^\w\s-]/g, "")               // Manter apenas letras, números, espaços e hífens
      .replace(/\s+/g, "_")                   // Espaços para underscore
      .substring(0, 50)                       // Limitar tamanho
      || "leads";
    
    const filename = `leads_${safeCategory}_${today}.xlsx`;

    // Convert Buffer to Uint8Array for NextResponse
    const uint8Array = new Uint8Array(excelBuffer);

    return new NextResponse(uint8Array, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Leads-Count": leads.length.toString(),
      },
    });
  } catch (error) {
    console.error("❌ Error generating leads:", error);

    let errorMessage = "Erro desconhecido";
    let statusCode = 500;

    if (error instanceof Error) {
      errorMessage = error.message;
      
      // Identificar tipos específicos de erro
      if (errorMessage.includes("Timeout")) {
        errorMessage = "O processo demorou muito. Tente com menos leads ou região menor.";
        statusCode = 504;
      } else if (errorMessage.includes("APIFY_API_TOKEN")) {
        errorMessage = "Configuração do servidor incompleta. Entre em contato com o suporte.";
      } else if (errorMessage.includes("401")) {
        errorMessage = "Token de API inválido. Entre em contato com o suporte.";
      }
    }

    return NextResponse.json(
      { error: `Erro ao gerar leads: ${errorMessage}` },
      { status: statusCode }
    );
  }
}
