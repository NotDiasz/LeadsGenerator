import { GoogleMapsPlace } from "./apify-client";
import { inferPossibleService } from "./search-queries";

export interface ProcessedLead {
  nome: string;
  categoria: string;
  possivelServico: string;
  email: string;
  telefone: string;
  website: string;
  endereco: string;
  cidade: string;
}

export interface ProcessLeadsInput {
  places: GoogleMapsPlace[];
  productName: string;
  productDescription: string;
  targetClientProfile: string;
  maxLeads: number;
}

function normalizePhone(phone: string | undefined): string {
  if (!phone) return "";
  // Remove caracteres não numéricos exceto +
  return phone.replace(/[^\d+]/g, "");
}

function normalizeEmail(email: string | undefined): string {
  if (!email) return "";
  return email.toLowerCase().trim();
}

function hasUsefulContact(place: GoogleMapsPlace): boolean {
  // Lead precisa ter pelo menos telefone ou email
  return !!(place.phone || place.phoneUnformatted || place.email);
}

function createLeadKey(place: GoogleMapsPlace): string {
  // Criar uma chave única para deduplicação
  const phone = normalizePhone(place.phone || place.phoneUnformatted);
  const name = place.title?.toLowerCase().trim() || "";
  
  // Usar telefone como chave primária, ou nome se não tiver telefone
  if (phone) {
    return `phone:${phone}`;
  }
  if (place.email) {
    return `email:${normalizeEmail(place.email)}`;
  }
  return `name:${name}`;
}

export function processLeads(input: ProcessLeadsInput): ProcessedLead[] {
  const { places, productName, productDescription, targetClientProfile, maxLeads } = input;

  // 1. Filtrar leads sem contato útil
  const withContact = places.filter(hasUsefulContact);

  // 2. Deduplicar por telefone/email/nome
  const seen = new Set<string>();
  const unique: GoogleMapsPlace[] = [];

  for (const place of withContact) {
    const key = createLeadKey(place);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(place);
    }
  }

  // 3. Mapear para formato de saída
  const leads: ProcessedLead[] = unique.map((place) => ({
    nome: place.title || "N/A",
    categoria: place.categoryName || "N/A",
    possivelServico: inferPossibleService(
      place.categoryName || "",
      productName,
      productDescription,
      targetClientProfile
    ),
    email: place.email || "",
    telefone: place.phone || place.phoneUnformatted || "",
    website: place.website || "",
    endereco: formatAddress(place),
    cidade: place.city || "",
  }));

  // 4. Limitar ao número solicitado
  return leads.slice(0, maxLeads);
}

function formatAddress(place: GoogleMapsPlace): string {
  if (place.address) {
    return place.address;
  }

  const parts = [place.street, place.city, place.state, place.postalCode].filter(
    Boolean
  );

  return parts.join(", ");
}

export function mergeLeads(
  primaryLeads: ProcessedLead[],
  secondaryLeads: ProcessedLead[],
  maxLeads: number
): ProcessedLead[] {
  const seen = new Set<string>();
  const merged: ProcessedLead[] = [];

  // Adicionar leads primários primeiro
  for (const lead of primaryLeads) {
    const key = lead.telefone || lead.email || lead.nome.toLowerCase();
    if (!seen.has(key) && merged.length < maxLeads) {
      seen.add(key);
      merged.push(lead);
    }
  }

  // Preencher com leads secundários se necessário
  for (const lead of secondaryLeads) {
    const key = lead.telefone || lead.email || lead.nome.toLowerCase();
    if (!seen.has(key) && merged.length < maxLeads) {
      seen.add(key);
      merged.push(lead);
    }
  }

  return merged;
}
