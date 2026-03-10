const APIFY_API_TOKEN = process.env.APIFY_API_TOKEN;
const BASE_URL = "https://api.apify.com/v2";

function getApiToken(): string {
  if (!APIFY_API_TOKEN) {
    throw new Error(
      "APIFY_API_TOKEN não configurado. Configure a variável de ambiente no Netlify Dashboard."
    );
  }
  return APIFY_API_TOKEN;
}

interface ApifyRunResponse {
  data: {
    id: string;
    defaultDatasetId: string;
    status: string;
  };
}

interface ApifyStatusResponse {
  data: {
    id: string;
    status: "READY" | "RUNNING" | "SUCCEEDED" | "FAILED" | "TIMED-OUT" | "ABORTED";
    defaultDatasetId: string;
  };
}

export interface GoogleMapsPlace {
  title: string;
  categoryName?: string;
  address?: string;
  street?: string;
  city?: string;
  postalCode?: string;
  state?: string;
  phone?: string;
  phoneUnformatted?: string;
  website?: string;
  email?: string;
  url?: string;
}

export interface GoogleSearchResult {
  organicResults?: Array<{
    title: string;
    url: string;
    description?: string;
  }>;
}

async function apifyFetch(endpoint: string, options: RequestInit = {}) {
  const token = getApiToken();
  const url = `${BASE_URL}${endpoint}`;
  const headers: HeadersInit = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    ...options.headers,
  };

  console.log(`📡 Apify request: ${endpoint}`);
  
  const response = await fetch(url, { ...options, headers });
  
  if (!response.ok) {
    const errorText = await response.text();
    console.error(`❌ Apify error: ${response.status}`, errorText);
    throw new Error(`Apify API error: ${response.status} - ${errorText}`);
  }

  return response.json();
}

export async function runGoogleMapsActor(
  searchQueries: string[],
  maxResults: number = 50
): Promise<string> {
  const input = {
    searchStringsArray: searchQueries,
    maxCrawledPlacesPerSearch: Math.ceil(maxResults / searchQueries.length),
    language: "pt-BR",
    deeperCityScrape: false,
    skipClosedPlaces: true,
  };

  const response: ApifyRunResponse = await apifyFetch(
    "/acts/compass~crawler-google-places/runs",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );

  return response.data.id;
}

export async function runGoogleSearchActor(
  queries: string[]
): Promise<string> {
  const input = {
    queries: queries.join("\n"),
    maxPagesPerQuery: 1,
    resultsPerPage: 10,
    languageCode: "pt",
    countryCode: "br",
  };

  const response: ApifyRunResponse = await apifyFetch(
    "/acts/apify~google-search-scraper/runs",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );

  return response.data.id;
}

export async function waitForRun(
  runId: string,
  maxWaitSeconds: number = 300
): Promise<string> {
  const startTime = Date.now();
  const maxWaitMs = maxWaitSeconds * 1000;

  while (Date.now() - startTime < maxWaitMs) {
    const response: ApifyStatusResponse = await apifyFetch(
      `/actor-runs/${runId}?waitForFinish=30`
    );

    const status = response.data.status;

    if (status === "SUCCEEDED") {
      return response.data.defaultDatasetId;
    }

    if (status === "FAILED" || status === "TIMED-OUT" || status === "ABORTED") {
      throw new Error(`Actor run ${status}: ${runId}`);
    }

    // Small delay before next check
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  throw new Error(`Timeout waiting for run ${runId}`);
}

export async function getDatasetItems<T>(datasetId: string): Promise<T[]> {
  const token = getApiToken();
  console.log(`📥 Getting dataset: ${datasetId}`);
  
  const response = await fetch(
    `${BASE_URL}/datasets/${datasetId}/items?format=json`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error(`❌ Dataset error: ${response.status}`, errorText);
    throw new Error(`Failed to get dataset items: ${response.status} - ${errorText}`);
  }

  return response.json();
}

export async function runActorAndGetResults<T>(
  actorId: string,
  input: Record<string, unknown>,
  maxWaitSeconds: number = 300
): Promise<T[]> {
  // Start the actor
  const runResponse: ApifyRunResponse = await apifyFetch(
    `/acts/${actorId}/runs`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );

  const runId = runResponse.data.id;

  // Wait for completion
  const datasetId = await waitForRun(runId, maxWaitSeconds);

  // Get results
  return getDatasetItems<T>(datasetId);
}
