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

export const maxDuration = 300; // 5 minutes max for Vercel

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

    if (body.leadsCount < 10 || body.leadsCount > 500) {
      return NextResponse.json(
        { error: "Quantidade de leads deve ser entre 10 e 500" },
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
    const datasetId = await waitForRun(runId, 300);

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
    const filename = `leads_${body.productCategory.replace(/\s+/g, "_")}_${today}.xlsx`;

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

    const errorMessage =
      error instanceof Error ? error.message : "Erro desconhecido";

    return NextResponse.json(
      { error: `Erro ao gerar leads: ${errorMessage}` },
      { status: 500 }
    );
  }
}
