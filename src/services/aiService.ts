import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function transcribeAndSummarize(audioBase64: string, mimeType: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          inlineData: {
            mimeType,
            data: audioBase64,
          },
        },
        {
          text: "Transcrave esta reunião palavra por palavra em português. Depois, cria um resumo executivo com os pontos principais, decisões tomadas e tarefas pendentes. Estrutura o resumo em Markdown.",
        },
      ],
    });

    const text = response.text || '';
    
    // Simple split if model returns transcription and summary together
    // In a more robust version, we could use structured output or two separate calls
    const transcriptionMatch = text.match(/Transcrição:?([\s\S]*?)(?=Resumo:?|$)/i);
    const summaryMatch = text.match(/Resumo:?([\s\S]*)/i);

    return {
      transcription: transcriptionMatch ? transcriptionMatch[1].trim() : text,
      summary: summaryMatch ? summaryMatch[1].trim() : text,
      raw: text
    };
  } catch (error) {
    console.error("AI Service Error:", error);
    throw error;
  }
}

export async function generateQuickSummary(text: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Resume esta reunião em português: ${text}`,
    });
    return response.text;
  } catch (error) {
    console.error("AI Summary Error:", error);
    throw error;
  }
}
