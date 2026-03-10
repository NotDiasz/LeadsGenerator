"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sparkles,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
  FileSpreadsheet,
  Users,
} from "lucide-react";

type Status = "idle" | "searching" | "processing" | "generating" | "done" | "error";

const CATEGORIES = [
  { value: "restaurantes", label: "Restaurantes e Alimentação" },
  { value: "clinicas", label: "Clínicas e Saúde" },
  { value: "advocacia", label: "Advocacia e Jurídico" },
  { value: "contabilidade", label: "Contabilidade" },
  { value: "imobiliarias", label: "Imobiliárias e Construção" },
  { value: "academias", label: "Academias e Esportes" },
  { value: "saloes", label: "Salões e Beleza" },
  { value: "oficinas", label: "Oficinas e Automotivo" },
  { value: "lojas", label: "Lojas e Varejo" },
  { value: "educacao", label: "Educação e Cursos" },
  { value: "tecnologia", label: "Tecnologia e Software" },
  { value: "industria", label: "Indústria e Manufatura" },
  { value: "outros", label: "Outros (especificar)" },
];

const STATUS_MESSAGES: Record<Status, string> = {
  idle: "",
  searching: "Pesquisando leads na internet...",
  processing: "Processando e filtrando dados...",
  generating: "Gerando planilha Excel...",
  done: "Leads gerados com sucesso!",
  error: "Ocorreu um erro ao gerar leads",
};

const STATUS_PROGRESS: Record<Status, number> = {
  idle: 0,
  searching: 33,
  processing: 66,
  generating: 90,
  done: 100,
  error: 0,
};

export default function Home() {
  const [formData, setFormData] = useState({
    productName: "",
    productCategory: "restaurantes",
    customCategory: "",
    productDescription: "",
    targetClientProfile: "",
    leadsCount: 50,
    region: "São Paulo",
  });

  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>("");
  const [leadsGenerated, setLeadsGenerated] = useState<number>(0);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setStatus("searching");

    try {
      const category =
        formData.productCategory === "outros"
          ? formData.customCategory
          : formData.productCategory;

      // 1. Iniciar a busca (retorna imediatamente)
      const startResponse = await fetch("/api/generate-leads/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName: formData.productName,
          productCategory: category,
          productDescription: formData.productDescription,
          targetClientProfile: formData.targetClientProfile,
          leadsCount: formData.leadsCount,
          region: formData.region,
        }),
      });

      if (!startResponse.ok) {
        const errorData = await startResponse.json();
        throw new Error(errorData.error || "Erro ao iniciar busca");
      }

      const startData = await startResponse.json();
      const runId = startData.runId;

      console.log("🚀 Busca iniciada, runId:", runId);
      setStatus("processing");

      // 2. Polling para verificar status
      const checkStatus = async (): Promise<void> => {
        const params = new URLSearchParams({
          runId,
          productName: formData.productName,
          productDescription: formData.productDescription,
          targetClientProfile: formData.targetClientProfile,
          productCategory: category,
          leadsCount: formData.leadsCount.toString(),
        });

        const statusResponse = await fetch(
          `/api/generate-leads/status?${params.toString()}`
        );

        // Se for um arquivo Excel (status completed)
        const contentType = statusResponse.headers.get("Content-Type");
        if (contentType?.includes("spreadsheet")) {
          setStatus("generating");

          const leadsCount = parseInt(
            statusResponse.headers.get("X-Leads-Count") || "0",
            10
          );
          setLeadsGenerated(leadsCount);

          // Baixar arquivo
          const blob = await statusResponse.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;

          const contentDisposition =
            statusResponse.headers.get("Content-Disposition");
          const filenameMatch = contentDisposition?.match(/filename="(.+)"/);
          a.download = filenameMatch ? filenameMatch[1] : "leads.xlsx";

          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);

          setStatus("done");
          return;
        }

        // Se for JSON (ainda processando ou erro)
        const statusData = await statusResponse.json();

        if (statusData.status === "processing") {
          // Continuar polling a cada 5 segundos
          await new Promise((resolve) => setTimeout(resolve, 5000));
          return checkStatus();
        }

        if (statusData.status === "error") {
          throw new Error(statusData.error || "Erro desconhecido");
        }
      };

      await checkStatus();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Erro desconhecido");
    }
  };

  const resetForm = () => {
    setStatus("idle");
    setError("");
    setLeadsGenerated(0);
  };

  const isLoading = ["searching", "processing", "generating"].includes(status);

  return (
    <main className="min-h-screen py-12 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <Sparkles className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Gerador de Leads
          </h1>
          <p className="text-gray-600">
            Encontre leads qualificados para o seu negócio automaticamente
          </p>
        </div>

        {/* Main Card */}
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-5 h-5" />
              Configure sua busca
            </CardTitle>
            <CardDescription>
              Descreva seu produto e o tipo de cliente que você procura
            </CardDescription>
          </CardHeader>

          <CardContent>
            {status === "idle" || status === "error" ? (
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Product Name */}
                <div className="space-y-2">
                  <Label htmlFor="productName">
                    Nome do seu Produto/Serviço *
                  </Label>
                  <Input
                    id="productName"
                    name="productName"
                    placeholder="Ex: Sistema de Gestão, Consultoria de Marketing..."
                    value={formData.productName}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                {/* Category */}
                <div className="space-y-2">
                  <Label htmlFor="productCategory">
                    Categoria de Clientes que você Busca *
                  </Label>
                  <Select
                    id="productCategory"
                    name="productCategory"
                    value={formData.productCategory}
                    onChange={handleInputChange}
                    required
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </Select>

                  {formData.productCategory === "outros" && (
                    <Input
                      name="customCategory"
                      placeholder="Digite a categoria desejada"
                      value={formData.customCategory}
                      onChange={handleInputChange}
                      required
                      className="mt-2"
                    />
                  )}
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label htmlFor="productDescription">
                    Descreva o que vocês fazem *
                  </Label>
                  <Textarea
                    id="productDescription"
                    name="productDescription"
                    placeholder="Ex: Desenvolvemos sistemas de PDV e automação de vendas para pequenos e médios negócios..."
                    value={formData.productDescription}
                    onChange={handleInputChange}
                    rows={4}
                    required
                  />
                </div>

                {/* Target Client Profile */}
                <div className="space-y-2">
                  <Label htmlFor="targetClientProfile">
                    Perfil do Cliente Ideal *
                  </Label>
                  <Textarea
                    id="targetClientProfile"
                    name="targetClientProfile"
                    placeholder="Ex: Restaurantes pequenos que ainda não têm sistema automatizado, estabelecimentos que precisam de controle de estoque, negócios que querem modernizar o atendimento..."
                    value={formData.targetClientProfile}
                    onChange={handleInputChange}
                    rows={3}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Descreva o tipo de cliente que você quer encontrar e suas necessidades
                  </p>
                </div>

                {/* Region */}
                <div className="space-y-2">
                  <Label htmlFor="region">Cidade/Região *</Label>
                  <Input
                    id="region"
                    name="region"
                    placeholder="Ex: São Paulo, Rio de Janeiro, Brasil..."
                    value={formData.region}
                    onChange={handleInputChange}
                    required
                  />
                </div>

                {/* Leads Count */}
                <div className="space-y-2">
                  <Label htmlFor="leadsCount">
                    Quantidade de Leads (10-100) *
                  </Label>
                  <Input
                    id="leadsCount"
                    name="leadsCount"
                    type="number"
                    min={10}
                    max={100}
                    value={formData.leadsCount}
                    onChange={handleInputChange}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Quanto mais leads, mais tempo de processamento
                  </p>
                </div>

                {/* Error Message */}
                {error && (
                  <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <p className="text-sm">{error}</p>
                  </div>
                )}

                {/* Submit Button */}
                <Button type="submit" className="w-full" size="lg">
                  <Search className="w-4 h-4 mr-2" />
                  Gerar Leads
                </Button>
              </form>
            ) : (
              <div className="space-y-6 py-4">
                {/* Progress Section */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      {STATUS_MESSAGES[status]}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {STATUS_PROGRESS[status]}%
                    </span>
                  </div>
                  <Progress value={STATUS_PROGRESS[status]} />
                </div>

                {/* Status Icon */}
                <div className="flex flex-col items-center justify-center py-8">
                  {isLoading && (
                    <>
                      <Loader2 className="w-16 h-16 text-primary animate-spin mb-4" />
                      <p className="text-muted-foreground text-center">
                        Isso pode levar alguns minutos...
                        <br />
                        <span className="text-sm">
                          Estamos buscando leads de qualidade para você
                        </span>
                      </p>
                    </>
                  )}

                  {status === "done" && (
                    <>
                      <CheckCircle2 className="w-16 h-16 text-green-500 mb-4" />
                      <p className="text-lg font-medium text-center mb-2">
                        {leadsGenerated} leads gerados com sucesso!
                      </p>
                      <p className="text-muted-foreground text-center text-sm mb-6">
                        O download da planilha Excel foi iniciado automaticamente
                      </p>

                      <div className="flex gap-4">
                        <Button onClick={resetForm} variant="outline">
                          Gerar Novos Leads
                        </Button>
                      </div>
                    </>
                  )}
                </div>

                {/* Steps Indicator */}
                {isLoading && (
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div
                      className={`p-2 rounded ${
                        status === "searching"
                          ? "bg-primary/10 text-primary"
                          : ["processing", "generating", "done"].includes(status)
                          ? "bg-green-50 text-green-600"
                          : "bg-gray-100"
                      }`}
                    >
                      <Search className="w-4 h-4 mx-auto mb-1" />
                      Pesquisando
                    </div>
                    <div
                      className={`p-2 rounded ${
                        status === "processing"
                          ? "bg-primary/10 text-primary"
                          : ["generating", "done"].includes(status)
                          ? "bg-green-50 text-green-600"
                          : "bg-gray-100"
                      }`}
                    >
                      <Users className="w-4 h-4 mx-auto mb-1" />
                      Processando
                    </div>
                    <div
                      className={`p-2 rounded ${
                        status === "generating"
                          ? "bg-primary/10 text-primary"
                          : status === "done"
                          ? "bg-green-50 text-green-600"
                          : "bg-gray-100"
                      }`}
                    >
                      <FileSpreadsheet className="w-4 h-4 mx-auto mb-1" />
                      Gerando Excel
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Footer */}
        <p className="text-center text-xs text-muted-foreground mt-8">
          Os dados são obtidos de fontes públicas na internet.
          <br />
          Use com responsabilidade e respeite a LGPD.
        </p>
      </div>
    </main>
  );
}
