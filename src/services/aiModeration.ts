type ModerationResult = { isSafe: boolean; reason: string | null; medicalFlag: boolean };

type GoogleGenAIType = {
  models: {
    generateContent: (args: any) => Promise<{ text?: string | null }>;
  };
};

let aiClient: GoogleGenAIType | null | undefined;

function getGeminiApiKey(): string | undefined {
  // Vite client env (prefer VITE_* convention, but keep compat).
  const viteEnv = (import.meta as any)?.env;
  const fromVite = viteEnv?.VITE_GEMINI_API_KEY ?? viteEnv?.GEMINI_API_KEY;
  if (typeof fromVite === "string" && fromVite.trim()) return fromVite.trim();

  // Node env (dev server / SSR-like contexts).
  const fromNode = (globalThis as any)?.process?.env?.GEMINI_API_KEY;
  if (typeof fromNode === "string" && fromNode.trim()) return fromNode.trim();

  return undefined;
}

async function getGeminiClient(): Promise<GoogleGenAIType | null> {
  if (aiClient !== undefined) return aiClient;

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    aiClient = null;
    return null;
  }

  // Dynamic import so the app can run without bundling Gemini
  // when no key is configured.
  const mod: any = await import("@google/genai");
  const GoogleGenAI = mod?.GoogleGenAI;
  if (typeof GoogleGenAI !== "function") {
    aiClient = null;
    return null;
  }

  aiClient = new GoogleGenAI({ apiKey }) as GoogleGenAIType;
  return aiClient;
}

export const moderateContent = async (text: string) => {
  const ai = await getGeminiClient();
  if (!ai) {
    // Temporary no-op moderation: allow app to load without an API key.
    return { isSafe: true, reason: null, medicalFlag: false } satisfies ModerationResult;
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Actúa como moderador experimentado para Lumi, una red social profesional para enfermería. 
      Analiza el siguiente contenido para:
      1. Desinformación médica o consejos de salud peligrosos.
      2. Acoso, toxicidad o lenguaje de odio.
      3. Spam o contenido irrelevante.
      
      IMPORTANTE: Si detectas lenguaje técnico de enfermería o dudas profesionales legítimas, NO las marques como inseguras a menos que promuevan prácticas claramente dañinas.
      
      Devuelve un objeto JSON: { "isSafe": boolean, "reason": string | null, "medicalFlag": boolean }. 
      Si medicalFlag es true, significa que el contenido trata sobre temas médicos sensibles pero no es necesariamente inseguro (solo necesita una etiqueta de advertencia).
      
      Contenido: "${text}"`,
      config: {
        responseMimeType: "application/json"
      }
    });

    return JSON.parse(response.text || '{"isSafe": true, "reason": null, "medicalFlag": false}');
  } catch (error) {
    console.error("Moderation error:", error);
    return { isSafe: true, reason: null, medicalFlag: false };
  }
};
