import { NextRequest, NextResponse } from "next/server";
import { runGoogleMapsActor } from "@/lib/apify-client";
import { generateSearchQueries } from "@/lib/search-queries";

export interface StartLeadsRequest {
  productName: string;
  productCategory: string;
  productDescription: string;
  targetClientProfile: string;
  leadsCount: number;
  region: string;
}

export async function POST(request: NextRequest) {
  try {
    // Verificar token da API
    if (!process.env.APIFY_API_TOKEN) {
      console.error("❌ APIFY_API_TOKEN não configurado");
      return NextResponse.json(
        { error: "APIFY_API_TOKEN não configurado" },
        { status: 500 }
      );
    }

    const body: StartLeadsRequest = await request.json();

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

    // 2. Iniciar Google Maps Scraper (retorna imediatamente)
    console.log("📍 Starting Google Maps scraper...");
    const runId = await runGoogleMapsActor(
      searchQueries,
      Math.min(body.leadsCount * 2, 100) // Limitar para ser mais rápido
    );

    console.log("✅ Actor started with runId:", runId);

    // Retornar runId para o cliente fazer polling
    return NextResponse.json({
      success: true,
      runId,
      message: "Busca iniciada. Use o runId para verificar o status.",
      // Passar dados necessários para o processamento posterior
      metadata: {
        productName: body.productName,
        productCategory: body.productCategory,
        productDescription: body.productDescription,
        targetClientProfile: body.targetClientProfile,
        leadsCount: body.leadsCount,
      },
    });
  } catch (error) {
    console.error("❌ Error starting lead generation:", error);

    const errorMessage =
      error instanceof Error ? error.message : "Erro desconhecido";

    return NextResponse.json(
      { error: `Erro ao iniciar busca: ${errorMessage}` },
      { status: 500 }
    );
  }
}
