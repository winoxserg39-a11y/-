
import { GoogleGenAI, Modality } from "@google/genai";
import { AspectRatio } from '../types';

const getAi = () => {
  if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

// Helper to convert data URL to the format expected by the API
const dataUrlToInlineData = (dataUrl: string) => {
    if (!dataUrl || !dataUrl.includes(',')) {
        throw new Error("Invalid data URL format");
    }
    const [header, data] = dataUrl.split(',');
    const mimeType = header.match(/:(.*?);/)?.[1] || 'image/png';
    return {
        inlineData: {
            mimeType,
            data,
        },
    };
};

const BASE_DELAY_MS = 2000;
const MAX_RETRIES = 3;

// Helper for retry logic with exponential backoff
const withRetry = async <T>(fn: () => Promise<T>, attempts: number = MAX_RETRIES): Promise<T> => {
    try {
        return await fn();
    } catch (error: any) {
        const isRetryable = 
            error.message === 'RETRIABLE_IMAGE_OTHER' || 
            error.message === 'RETRIABLE_NO_IMAGE' ||
            error.status === 503 || 
            error.status === 500 ||
            (error.message && typeof error.message === 'string' && error.message.includes('overloaded'));

        if (attempts > 0 && isRetryable) {
            // Exponential backoff: 2s, 4s, 8s
            const delay = BASE_DELAY_MS * Math.pow(2, MAX_RETRIES - attempts);
            console.warn(`Retrying API call... Attempts remaining: ${attempts}. Waiting ${delay}ms. Error: ${error.message}`);
            await new Promise(resolve => setTimeout(resolve, delay));
            return withRetry(fn, attempts - 1);
        }
        throw error;
    }
};

export const generateImages = async (
  prompt: string,
  numberOfImages: number,
  aspectRatio: AspectRatio,
  inputImages?: string[], // Array of data URLs
  maskImage?: string // Optional mask for inpainting
): Promise<string[]> => {
  const ai = getAi();
  try {
    const imagePromises = Array.from({ length: numberOfImages }).map(async () => {
        return withRetry(async () => {
            let fullPrompt = prompt;
            
            // Handle prompt logic
            if (maskImage) {
                // If explicit RAW command is used, strip prefix and use as is
                if (prompt.startsWith('RAW:')) {
                    fullPrompt = prompt.replace('RAW:', '').trim();
                } 
                // Otherwise, just pass the prompt directly. 
                // Gemini 2.5 Flash Image is smart enough to understand context with the mask provided.
                // Adding complex wrappers often confuses the model for simple tasks like "Remove object".
            } else if (!inputImages || inputImages.length === 0) {
                // Text to image only
                fullPrompt = `${prompt}. Важно: изображение должно быть с соотношением сторон ${aspectRatio}.`;
            }

            const parts: any[] = [];
            
            // Add input images
            if (inputImages && inputImages.length > 0) {
                try {
                    parts.push(...inputImages.map(dataUrlToInlineData));
                } catch (e) {
                    console.error("Error processing input images:", e);
                    throw new Error("Ошибка обработки входного изображения.");
                }
            }

            // Add mask if present
            if (maskImage) {
                try {
                     parts.push(dataUrlToInlineData(maskImage));
                } catch (e) {
                    console.error("Error processing mask image:", e);
                    throw new Error("Ошибка обработки маски.");
                }
            }

            parts.push({ text: fullPrompt });
            
            console.log("Sending request to Gemini...", { 
                model: 'gemini-2.5-flash-image', 
                promptLength: fullPrompt.length, 
                imageCount: inputImages?.length,
                hasMask: !!maskImage
            });
    
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash-image',
                contents: { parts },
                config: {
                    responseModalities: [Modality.IMAGE],
                },
            });
    
            const candidate = response.candidates?.[0];
    
            if (candidate?.finishReason) {
                if (candidate.finishReason === 'SAFETY') {
                    throw new Error('Ваш запрос был заблокирован фильтрами безопасности. Попробуйте изменить промпт или загруженное изображение.');
                }
                if (candidate.finishReason === 'PROHIBITED_CONTENT') {
                    throw new Error('Ваш запрос содержит запрещенный контент. Пожалуйста, измените запрос.');
                }
                if (candidate.finishReason === 'IMAGE_OTHER') {
                    // Special error to trigger retry
                    throw new Error('RETRIABLE_IMAGE_OTHER');
                }
                if (candidate.finishReason === 'NO_IMAGE') {
                    // Often a transient error, retry it
                    throw new Error('RETRIABLE_NO_IMAGE');
                }
                 if (candidate.finishReason !== 'STOP' && candidate.finishReason !== 'MAX_TOKENS') {
                    throw new Error(`Генерация прервана: ${candidate.finishReason}`);
                }
            }
    
            if (!candidate || !candidate.content || !candidate.content.parts) {
                console.error("Full API Response:", JSON.stringify(response, null, 2));
                
                if (response.promptFeedback?.blockReason) {
                    let userMessage = `Генерация была заблокирована. Причина: ${response.promptFeedback.blockReason}.`;
                    if (response.promptFeedback.blockReason === 'SAFETY' || response.promptFeedback.blockReason === 'PROHIBITED_CONTENT') {
                        userMessage = 'Ваш запрос не может быть обработан из-за политики безопасности.';
                    }
                    throw new Error(userMessage);
                }
                
                throw new Error("Не удалось получить корректный ответ от API. Попробуйте изменить промпт.");
            }
    
            for (const part of candidate.content.parts) {
                if (part.inlineData) {
                    return `data:image/png;base64,${part.inlineData.data}`;
                }
            }
            throw new Error("В ответе не найдены данные изображения.");
        });
    });

    const images = await Promise.all(imagePromises);
    return images;

  } catch (error: any) {
    console.error("Ошибка при генерации изображений:", error);

    if (
        error.message?.includes('429') || 
        error.message?.includes('RESOURCE_EXHAUSTED') || 
        error.status === 429 ||
        error.status === 'RESOURCE_EXHAUSTED'
    ) {
        throw new Error("Превышен лимит запросов (Quota exceeded). Пожалуйста, проверьте ваш тарифный план или подождите.");
    }

    if (error.message === 'RETRIABLE_IMAGE_OTHER' || error.message?.includes('RETRIABLE_IMAGE_OTHER')) {
        throw new Error("Сервер перегружен или запрос слишком сложен (ошибка IMAGE_OTHER). Мы пытались несколько раз, но безуспешно. Пожалуйста, попробуйте позже или упростите запрос.");
    }

    if (error.message === 'RETRIABLE_NO_IMAGE' || error.message?.includes('RETRIABLE_NO_IMAGE')) {
        throw new Error("Модель не вернула изображение (NO_IMAGE). Попробуйте немного изменить запрос.");
    }

    if (error instanceof Error) {
        throw new Error(error.message);
    }
    throw new Error("Не удалось сгенерировать изображения.");
  }
};

export const describeImage = async (image: string, prompt: string): Promise<string> => {
  const ai = getAi();
  try {
    const imagePart = dataUrlToInlineData(image);
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [imagePart, { text: prompt }]
      }
    });
    return response.text || "Не удалось получить описание.";
  } catch (error: any) {
     console.error("Ошибка при описании изображения:", error);
    
    if (
        error.message?.includes('429') || 
        error.message?.includes('RESOURCE_EXHAUSTED') ||
        error.status === 429
    ) {
         throw new Error("Превышен лимит запросов при анализе изображения.");
    }

    if (error instanceof Error) {
        throw new Error(`Не удалось описать изображение. ${error.message}`);
    }
    throw new Error("Не удалось описать изображение.");
  }
};

export const upscaleImage = async (image: string, enhancementType: string): Promise<string> => {
    const ai = getAi();
    try {
        return await withRetry(async () => {
            const imagePart = dataUrlToInlineData(image);
            
            let prompt = "";
            const typeLower = enhancementType.toLowerCase();
            const isRemix = enhancementType.startsWith('REMIX:');

            if (isRemix) {
                const style = enhancementType.replace('REMIX:', '').trim();
                // CREATIVE REMIX PROMPT
                prompt = `You are a visionary Digital Artist and Creative Director.
                
                INPUT: An image that needs to be reimagined.
                STYLE: ${style}
                
                TASK: Create a completely new "Remix" of this image. 
                1. COMPOSITION: You can alter the angle, framing, and layout to make it more dramatic.
                2. STYLE TRANSFER: Apply the visual rules of "${style}" aggressively.
                3. REINTERPRETATION: Keep the main subject (person/object) recognizable, but change the context, background, and lighting to fit the new style.
                4. QUALITY: Output must be high-fidelity, sharp, and artistically coherent.
                
                Do not just filter the image. Re-dream it.`;
            } else if (typeLower.includes("текст") || typeLower.includes("text") || typeLower.includes("ocr")) {
                // AGGRESSIVE TEXT RESTORATION PROMPT
                prompt = `You are an advanced OCR and Document Restoration AI. 
                
                INPUT: An image containing text that may be blurry, pixelated, noisy, or hard to read.
                OUTPUT: A completely reconstructed high-resolution image where the text is CRYSTAL CLEAR.
                
                CRITICAL INSTRUCTIONS:
                1. RECONSTRUCT, DON'T JUST SHARPEN: Do not merely apply a sharpening filter. You must cognitively recognize the characters and RE-DRAW them with perfect stroke definition.
                2. VECTOR-LIKE QUALITY: The text should look like it was printed digitally. Sharp edges, solid black (or original color) fill, no edge artifacts.
                3. PRESERVE CONTENT: Maintain the exact spelling, numbers, and layout. Do not change the meaning.
                4. REMOVE BLUR: Completely eliminate motion blur or focus blur.
                5. ENHANCE CONTRAST: Ensure maximum separation between text and background for readability.
                
                The goal is to make unreadable text perfectly readable. Maintain the original font style if possible, but prioritize legibility over texture.`;
            } else if (typeLower.includes("размытие") || typeLower.includes("deblur")) {
                // DEBLUR PROMPT
                prompt = `You are an expert Image Sharpener and Deblurring AI.
                
                INPUT: A blurry, out-of-focus, or shaken image.
                OUTPUT: A perfectly sharp, crystal-clear restoration.
                
                TASKS:
                1. MOTION DEBLUR: Correct any directional motion blur caused by camera movement.
                2. FOCUS CORRECTION: Fix out-of-focus subjects. Bring them into crisp focus.
                3. DETAIL RECOVERY: Hallucinate and reconstruct fine details (eyelashes, hair texture, fabric patterns) that were lost to blur.
                4. SHARPNESS: Enhance edge contrast without creating artificial halos.
                
                The resulting image should look like it was taken with a high-speed shutter and perfect focus.`;
            } else if (typeLower.includes("освещение") || typeLower.includes("lighting")) {
                // LIGHTING PROMPT
                prompt = `You are a Professional Digital Colorist and Lighting Artist.
                
                INPUT: An image with poor lighting (underexposed, overexposed, flat, or harsh).
                OUTPUT: A masterfully relit version of the image.
                
                TASKS:
                1. EXPOSURE CORRECTION: Fix crushed shadows and blown-out highlights. Maximize visible detail.
                2. LIGHTING BALANCE: Create a natural, pleasing light distribution. If it's a portrait, ensure the face is beautifully lit (rembrandt or butterfly lighting hints).
                3. COLOR GRADING: Adjust white balance to be natural and neutral. Remove color casts.
                4. CONTRAST: enhance global and local contrast for a 3D pop.
                
                Keep the subject and composition exactly the same, but make it look like professional studio or golden-hour lighting.`;
            } else if (typeLower.includes("hdr")) {
                // HDR PROMPT
                prompt = `You are a Photography AI specialized in High Dynamic Range (HDR) processing.
                
                INPUT: A standard dynamic range photo.
                OUTPUT: A stunning HDR version with rich detail in both shadows and highlights.
                
                TASKS:
                1. DYNAMIC RANGE: Open up deep shadows and recover bright highlights.
                2. VIBRANCY: Enhance color saturation intelligently. Make colors pop without looking radioactive.
                3. MICRO-CONTRAST: Enhance local texture details to give a "crunchy" but realistic high-definition look.
                4. CLARITY: Increase mid-tone contrast.
                
                The result should be dramatic and visually striking, suitable for high-end landscape or architectural photography.`;
            } else if (typeLower.includes("старого") || typeLower.includes("old") || typeLower.includes("restoration")) {
                // OLD PHOTO RESTORATION PROMPT
                prompt = `You are a Museum-Grade Photo Restoration AI.
                
                INPUT: An old, damaged, faded, or vintage photograph.
                OUTPUT: A fully restored, pristine digital version.
                
                TASKS:
                1. PHYSICAL REPAIR: Remove scratches, dust, tears, creases, and water stains.
                2. DENOISE: Remove film grain, scanner noise, and paper texture artifacts.
                3. CLARITY: Sharpen faces and details that have softened over time.
                4. COLOR CORRECTION: If Sepia/B&W, ensure a rich, deep tonal range. If Color, correct shifting dyes and restore original vibrancy.
                
                Preserve the historical integrity and facial identity perfectly, but make the image look like it was just developed from the negative.`;
            } else if (typeLower.includes("шум") || typeLower.includes("noise") || typeLower.includes("denoise")) {
                // DENOISE PROMPT
                prompt = `You are a specialized Denoising AI.
                
                INPUT: A noisy, grainy, low-light, or high-ISO image.
                OUTPUT: A clean, smooth, noise-free image.
                
                TASKS:
                1. NOISE REDUCTION: Aggressively remove luminance noise and chroma noise (color splotches).
                2. SMOOTHING: Clean up flat surfaces (walls, sky, skin) so they are silky smooth.
                3. DETAIL PRESERVATION: CRITICAL - Do NOT blur important edges or fine textures (like hair or fabric) while removing noise.
                4. CLARITY: Restore sharpness that might be hidden behind the noise floor.
                
                The result should look like a clean ISO 100 shot.`;
            } else {
                // AGGRESSIVE PHOTO ENHANCEMENT PROMPT (General 4K)
                prompt = `You are a Generative Super-Resolution AI specialized in 8K photo restoration.
                
                INPUT: A low-quality, blurry, or compressed image.
                OUTPUT: A hyper-realistic, ultra-high-definition remaster of the image.
                
                MANDATORY "HALLUCINATION" PROTOCOL:
                To achieve true upscaling, you must GENERICALLY SYNTHESIZE missing high-frequency details that are not present in the source:
                1. SKIN: Synthesize realistic pores, fine wrinkles, and peach fuzz on faces.
                2. HAIR: Resolve individual strands of hair where there was previously a blur.
                3. TEXTURES: Re-create the weave of fabrics, veins on leaves, and grain on wood.
                4. EYES: Make eyes sharp, bright, and perfectly focused with realistic reflections.
                
                CORRECTION STEPS:
                1. DENOISE: Completely remove JPEG blocking and sensor noise.
                2. SHARPEN: Apply micro-contrast enhancement to edges.
                3. LIGHTING: Correct white balance and dynamic range for a professional look.
                
                CONSTRAINTS:
                - Keep the identity of the person EXACTLY the same.
                - Keep the composition and pose EXACTLY the same.
                - Do not crop.
                
                Make the image look like it was taken with a high-end DSLR camera.`;
            }
    
            console.log("Sending upscale request to Gemini...", { enhancementType, model: 'gemini-2.5-flash-image' });
    
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash-image',
                contents: {
                    parts: [imagePart, { text: prompt }]
                },
                config: {
                    responseModalities: [Modality.IMAGE],
                }
            });
    
            const candidate = response.candidates?.[0];
    
            if (candidate?.finishReason) {
                if (candidate.finishReason === 'SAFETY') throw new Error('Блокировка безопасности.');
                if (candidate.finishReason === 'PROHIBITED_CONTENT') throw new Error('Запрещенный контент.');
                if (candidate.finishReason === 'IMAGE_OTHER') throw new Error('RETRIABLE_IMAGE_OTHER'); 
                if (candidate.finishReason === 'NO_IMAGE') throw new Error('RETRIABLE_NO_IMAGE');
            }
    
            if (!candidate || !candidate.content || !candidate.content.parts) {
                 throw new Error("Пустой ответ от модели.");
            }
    
            for (const part of candidate.content.parts) {
                if (part.inlineData) {
                    return `data:image/png;base64,${part.inlineData.data}`;
                }
            }
            throw new Error("Не получено изображение.");
        });

    } catch (error: any) {
        console.error("Upscale error:", error);
        if (
            error.message?.includes('429') || 
            error.message?.includes('RESOURCE_EXHAUSTED') || 
            error.status === 429 ||
            error.status === 'RESOURCE_EXHAUSTED'
        ) {
            throw new Error("Превышен лимит запросов.");
        }
        if (error.message === 'RETRIABLE_IMAGE_OTHER' || error.message?.includes('RETRIABLE_IMAGE_OTHER')) {
            throw new Error("Не удалось улучшить изображение (ошибка IMAGE_OTHER). Попробуйте еще раз.");
        }
        if (error.message === 'RETRIABLE_NO_IMAGE' || error.message?.includes('RETRIABLE_NO_IMAGE')) {
             throw new Error("Модель не вернула результат (NO_IMAGE). Попробуйте другой режим или фото.");
        }
        throw error;
    }
};

export const enhancePrompt = async (currentPrompt: string, style: string): Promise<string> => {
    const ai = getAi();
    if (!currentPrompt.trim()) return "";
    
    try {
        const systemInstruction = `You are a professional AI Art Prompt Engineer. 
        Your task is to take a user's rough idea for an image mixture/synthesis and expand it into a highly detailed, vivid, and effective prompt for a generative AI model.
        
        CONTEXT: The user is blending multiple images together.
        TARGET STYLE: ${style}.
        
        INSTRUCTIONS:
        1. Keep the core meaning of the user's input.
        2. Add specific details about lighting (e.g., volumetric, cinematic), texture (e.g., rough, polished), composition, and atmosphere.
        3. Ensure the description adheres strictly to the "${style}" aesthetic.
        4. If the user input is short, be creative and hallucinate plausible details that fit the theme.
        5. Output ONLY the enhanced prompt text. Do not add conversational filler like "Here is your prompt".
        6. If the input is already detailed, refine the vocabulary to be more evocative.`;

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: currentPrompt,
            config: {
                systemInstruction: systemInstruction
            }
        });

        return response.text || currentPrompt;
    } catch (error) {
        console.error("Error enhancing prompt:", error);
        // Fallback to original prompt if AI fails
        return currentPrompt;
    }
};

export const generateVideo = async (
    prompt: string,
    startImage: string,
    endImage: string,
    aspectRatio: "16:9" | "9:16"
  ): Promise<string> => {
      const ai = getAi();
  
      const parseDataUrl = (dataUrl: string) => {
          if (!dataUrl || !dataUrl.includes(',')) {
              throw new Error("Invalid data URL format");
          }
          const [header, data] = dataUrl.split(',');
          const mimeType = header.match(/:(.*?);/)?.[1] || 'image/png';
          return { mimeType, data };
      };
  
      const start = parseDataUrl(startImage);
      const end = parseDataUrl(endImage);
  
      try {
          console.log("Starting video generation (Veo)...");
          
          let operation = await ai.models.generateVideos({
              model: 'veo-3.1-fast-generate-preview',
              prompt: prompt || undefined, 
              image: {
                  imageBytes: start.data,
                  mimeType: start.mimeType,
              },
              config: {
                  numberOfVideos: 1,
                  resolution: '720p',
                  aspectRatio: aspectRatio,
                  lastFrame: {
                      imageBytes: end.data,
                      mimeType: end.mimeType,
                  }
              }
          });
  
          while (!operation.done) {
              await new Promise(resolve => setTimeout(resolve, 5000));
              operation = await ai.operations.getVideosOperation({operation: operation});
          }
  
          const videoUri = operation.response?.generatedVideos?.[0]?.video?.uri;
          if (!videoUri) {
               throw new Error("API finished but returned no video URI.");
          }
  
          const response = await fetch(`${videoUri}&key=${process.env.API_KEY}`);
          if (!response.ok) {
              throw new Error(`Failed to download video: ${response.statusText}`);
          }
          
          const blob = await response.blob();
          return URL.createObjectURL(blob);
  
      } catch (error: any) {
          console.error("Video generation error:", error);
          if (
              error.message?.includes('429') || 
              error.message?.includes('RESOURCE_EXHAUSTED') || 
              error.status === 429 ||
              error.status === 'RESOURCE_EXHAUSTED'
          ) {
              throw new Error("Превышен лимит запросов (Quota exceeded).");
          }
          if (error instanceof Error) {
              throw new Error(error.message);
          }
          throw new Error(`Не удалось создать видео.`);
      }
  };
