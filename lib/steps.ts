// Etapas do pipeline, em ordem. Sem banco: pode ser importado pela interface (client).
export const STEPS = ["research", "script", "voice", "visuals", "render", "thumbnail", "metadata", "quality"] as const;
export type StepId = (typeof STEPS)[number];
export const STEP_LABELS: Record<StepId, string> = {
  research: "Pesquisa",
  script: "Roteiro",
  voice: "Voz",
  visuals: "Imagens",
  render: "Render",
  thumbnail: "Thumbnail",
  metadata: "Metadados",
  quality: "Nota de qualidade",
};
