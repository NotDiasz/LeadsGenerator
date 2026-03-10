import ExcelJS from "exceljs";
import { ProcessedLead } from "./process-leads";

export async function generateExcel(leads: ProcessedLead[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Gerador de Leads";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Leads", {
    properties: { defaultColWidth: 20 },
  });

  // Definir colunas com headers
  worksheet.columns = [
    { header: "Nome", key: "nome", width: 30 },
    { header: "Categoria", key: "categoria", width: 25 },
    { header: "Possível Serviço", key: "possivelServico", width: 35 },
    { header: "Email", key: "email", width: 30 },
    { header: "Telefone", key: "telefone", width: 20 },
    { header: "Website", key: "website", width: 35 },
    { header: "Endereço", key: "endereco", width: 40 },
    { header: "Cidade", key: "cidade", width: 20 },
  ];

  // Estilizar header
  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF2563EB" }, // Azul primary
  };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };
  headerRow.height = 25;

  // Adicionar dados
  for (const lead of leads) {
    worksheet.addRow({
      nome: lead.nome,
      categoria: lead.categoria,
      possivelServico: lead.possivelServico,
      email: lead.email,
      telefone: lead.telefone,
      website: lead.website,
      endereco: lead.endereco,
      cidade: lead.cidade,
    });
  }

  // Estilizar linhas de dados
  for (let i = 2; i <= leads.length + 1; i++) {
    const row = worksheet.getRow(i);
    row.alignment = { vertical: "middle" };
    
    // Alternar cores de fundo
    if (i % 2 === 0) {
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF1F5F9" }, // Cinza claro
      };
    }
  }

  // Adicionar bordas a todas as células com dados
  const lastRow = leads.length + 1;
  const lastCol = 8;

  for (let row = 1; row <= lastRow; row++) {
    for (let col = 1; col <= lastCol; col++) {
      const cell = worksheet.getCell(row, col);
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    }
  }

  // Auto-ajustar largura das colunas baseado no conteúdo
  worksheet.columns.forEach((column) => {
    if (column.eachCell) {
      let maxLength = 0;
      column.eachCell({ includeEmpty: true }, (cell) => {
        const cellValue = cell.value ? cell.value.toString() : "";
        maxLength = Math.max(maxLength, cellValue.length);
      });
      // Limitar largura máxima
      column.width = Math.min(Math.max(maxLength + 2, 15), 50);
    }
  });

  // Congelar primeira linha (header)
  worksheet.views = [{ state: "frozen", ySplit: 1 }];

  // Gerar buffer
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
