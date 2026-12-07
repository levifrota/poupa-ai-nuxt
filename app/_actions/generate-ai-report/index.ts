import { useCurrentUser } from "vuefire";
import type { GenerateAiReportSchema } from "./schema.ts";
import { generateAiReportSchema } from "./schema.js";

const generateAiReport = async ({ startDate, endDate }: GenerateAiReportSchema) => {
  const validatedData = generateAiReportSchema.parse({ startDate, endDate });

  const user = useCurrentUser();
  if (!user.value) {
    throw new Error("Usuário não autenticado");
  }

  try {
    const token = await user.value.getIdToken();
    const response = await $fetch<{ report: string }>("/api/ai/report", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: { ...validatedData, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    });

    return response.report;
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 429) {
      throw new Error("Limite de relatórios atingido. Tente novamente em alguns minutos.");
    }
    if (status === 400) {
      throw new Error("Período inválido. O relatório aceita no máximo 1 ano.");
    }
    throw new Error("Não foi possível gerar o relatório. Tente novamente.");
  }
};

export default generateAiReport;
