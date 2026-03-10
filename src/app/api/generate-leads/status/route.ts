import { NextRequest, NextResponse } from "next/server";
import { getDatasetItems, GoogleMapsPlace } from "@/lib/apify-client";
import { processLeads } from "@/lib/process-leads";
import { generateExcel } from "@/lib/generate-excel";

const APIFY_API_TOKEN = process.env.APIFY_API_TOKEN;
const BASE_URL = "https://api.apify.com/v2";

interface ApifyStatusResponse {
  data: {
    id: string;
    status: "READY" | "RUNNING" | "SUCCEEDED" | "FAILED" | "TIMED-OUT" | "ABORTED";
    defaultDatasetId: string;
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const runId = searchParams.get("runId");
    const productName = searchParams.get("productName") || "";
    const productDescription = searchParams.get("productDescription") || "";
    const targetClientProfile = searchParams.get("targetClientProfile") || "";
    const productCategory = searchParams.get("productCategory") || "";
    const leadsCount = parseInt(searchParams.get("leadsCount") || "50", 10);

    console.log("📊 Checking status for runId:", runId);

    if (!runId) {
      return NextResponse.json(
        { error: "runId é obrigatório" },
        { status: 400 }
      );
    }

    if (!APIFY_API_TOKEN) {
      console.error("❌ APIFY_API_TOKEN não configurado");
      return NextResponse.json(
        { error: "APIFY_API_TOKEN não configurado" },
        { status: 500 }
      );
    }

    // Verificar status no Apify
    console.log("🔍 Fetching status from Apify...");
    let statusResponse: Response;
    
    try {
      statusResponse = await fetch(
        `${BASE_URL}/actor-runs/${runId}`,
        {
          headers: {
            Authorization: `Bearer ${APIFY_API_TOKEN}`,
          },
          // Adicionar timeout
          signal: AbortSignal.timeout(10000),
        }
      );
    } catch (fetchError) {
      console.error("❌ Fetch error:", fetchError);
      return NextResponse.json(
        { 
          status: "error", 
          error: `Erro de conexão com Apify: ${fetchError instanceof Error ? fetchError.message : 'fetch failed'}` 
        },
        { status: 500 }
      );
    }

    if (!statusResponse.ok) {
      const errorText = await statusResponse.text();
      console.error("❌ Apify error:", statusResponse.status, errorText);
      return NextResponse.json(
        { status: "error", error: `Erro ao verificar status: ${statusResponse.status} - ${errorText}` },
        { status: 500 }
      );
    }

    const statusData: ApifyStatusResponse = await statusResponse.json();
    const status = statusData.data.status;

    console.log(`📊 Run ${runId} status: ${status}`);

    // Se ainda está rodando
    if (status === "RUNNING" || status === "READY") {
      return NextResponse.json({
        status: "processing",
        message: "Ainda processando...",
        runId,
      });
    }

    // Se falhou
    if (status === "FAILED" || status === "TIMED-OUT" || status === "ABORTED") {
      return NextResponse.json({
        status: "error",
        error: `O processo falhou: ${status}`,
      });
    }

    // Se completou com sucesso
    if (status === "SUCCEEDED") {
      const datasetId = statusData.data.defaultDatasetId;

      console.log("📥 Getting dataset items...");
      const places = await getDatasetItems<GoogleMapsPlace>(datasetId);

      console.log(`✅ Got ${places.length} places from Google Maps`);

      if (places.length === 0) {
        return NextResponse.json({
          status: "error",
          error: "Nenhum resultado encontrado. Tente outra região ou categoria.",
        });
      }

      // Processar leads
      const leads = processLeads({
        places,
        productName,
        productDescription,
        targetClientProfile,
        maxLeads: leadsCount,
      });

      console.log(`📊 Processed ${leads.length} qualified leads`);

      if (leads.length === 0) {
        return NextResponse.json({
          status: "error",
          error: "Não foi possível encontrar leads qualificados.",
        });
      }

      // Gerar Excel
      console.log("📝 Generating Excel file...");
      const excelBuffer = await generateExcel(leads);

      const today = new Date().toISOString().split("T")[0];
      // Sanitizar filename - remover emojis e caracteres especiais
      const safeCategory = productCategory
        .replace(/[\u{1F600}-\u{1F6FF}]/gu, "") // Remover emojis
        .replace(/[\u{2600}-\u{26FF}]/gu, "")   // Remover símbolos
        .replace(/[\u{2700}-\u{27BF}]/gu, "")   // Remover dingbats
        .replace(/[^\w\s-]/g, "")               // Manter apenas letras, números, espaços e hífens
        .replace(/\s+/g, "_")                   // Espaços para underscore
        .substring(0, 50)                       // Limitar tamanho
        || "leads";
      
      const filename = `leads_${safeCategory}_${today}.xlsx`;

      const uint8Array = new Uint8Array(excelBuffer);

      return new NextResponse(uint8Array, {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "X-Leads-Count": leads.length.toString(),
          "X-Status": "completed",
        },
      });
    }

    // Status desconhecido
    return NextResponse.json({
      status: "unknown",
      message: `Status desconhecido: ${status}`,
    });
  } catch (error) {
    console.error("❌ Error checking status:", error);

    const errorMessage =
      error instanceof Error ? error.message : "Erro desconhecido";

    return NextResponse.json(
      { status: "error", error: errorMessage },
      { status: 500 }
    );
  }
}
