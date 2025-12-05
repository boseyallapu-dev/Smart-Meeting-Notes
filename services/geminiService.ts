import { GoogleGenAI } from "@google/genai";
import { Template } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Converts a Blob to a Base64 string readable by Gemini.
 */
const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      // Handle data:URL parsing safely
      const base64String = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64String);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

export const generateMeetingNotes = async (
  audioBlob: Blob,
  template: Template,
  onStream: (text: string) => void
): Promise<void> => {
  try {
    const base64Audio = await blobToBase64(audioBlob);

    // Using gemini-2.5-flash for speed and multimodal capabilities
    const model = "gemini-2.5-flash";

    const contents = [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              // Browsers typically record in webm or mp4. webm is the safest hint for raw MediaRecorder blobs.
              mimeType: "audio/webm", 
              data: base64Audio,
            },
          },
          {
            text: template.systemPrompt + "\n\nImportant: Do not summarize the silence. If the audio is empty or unclear, state that.",
          },
        ],
      },
    ];

    const result = await ai.models.generateContentStream({
      model,
      contents,
    });

    for await (const chunk of result) {
      const text = chunk.text;
      if (text) {
        onStream(text);
      }
    }
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};