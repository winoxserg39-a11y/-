
import React, { useState, useRef, ChangeEvent } from 'react';
import { generateImages, enhancePrompt } from '../services/geminiService';
import { AspectRatio } from '../types';
import { DownloadIcon, UndoIcon, RedoIcon, CopyIcon, PasteIcon, CheckIcon, PuzzleIcon, XMarkIcon, SparklesIcon } from './icons';

const mixingStyles = [
    "Кинематографичный",
    "Фотореализм",
    "Фэнтези",
    "Сюрреализм",
    "Киберпанк",
    "Масляная живопись",
    "Цифровой арт",
    "Аниме",
    "Концепт-арт",
    "Винтаж"
];

const ImageMixer: React.FC = () => {
  // State for 4 image slots
  const [images, setImages] = useState<(string | null)[]>([null, null, null, null]);
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  const [mixingStyle, setMixingStyle] = useState('Кинематографичный');
  const [creativityStrength, setCreativityStrength] = useState(50);
  
  // History for generated results
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  
  const [isLoading, setIsLoading] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  
  // Mobile tab state
  const [mobileTab, setMobileTab] = useState<'settings' | 'result'>('settings');

  const currentResult = history[historyIndex] || null;
  const fileInputRefs = useRef<(HTMLInputElement | null)[]>([null, null, null, null]);

  const handleImageUpload = (index: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const newImages = [...images];
        newImages[index] = reader.result as string;
        setImages(newImages);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = (index: number) => {
    const newImages = [...images];
    newImages[index] = null;
    setImages(newImages);
    // Reset file input value so selecting the same file works
    if (fileInputRefs.current[index]) {
        fileInputRefs.current[index]!.value = '';
    }
  };

  const handleEnhancePrompt = async () => {
      if (!prompt.trim()) {
          setError("Введите хотя бы пару слов, чтобы ассистент мог их дополнить.");
          return;
      }
      
      setIsEnhancing(true);
      setError(null);
      
      try {
          const enhanced = await enhancePrompt(prompt, mixingStyle);
          setPrompt(enhanced);
      } catch (err) {
          // Silent error for enhancement, just keep original
          console.error(err);
      } finally {
          setIsEnhancing(false);
      }
  };

  const handleGenerate = async () => {
    const validImages = images.filter((img): img is string => img !== null);
    
    if (validImages.length < 1) {
      setError('Пожалуйста, загрузите хотя бы одно изображение для смешивания.');
      return;
    }

    if (!prompt.trim()) {
        setError('Пожалуйста, опишите, как смешать изображения.');
        return;
    }

    // Switch to result tab on mobile
    setMobileTab('result');
    
    setIsLoading(true);
    setError(null);

    try {
      const strengthInstruction = creativityStrength > 75 
        ? "HIGH CREATIVITY: Drastically reimagine the input elements. Focus on the artistic vibe rather than exact pixel adherence. Hallucinate new details to make the composition work." 
        : creativityStrength < 35
            ? "LOW CREATIVITY: Strictly adhere to the content and structure of the input images. Focus on blending them naturally without changing the subject matter too much."
            : "BALANCED: Merge the content creatively while keeping the main subjects recognizable.";

      // Enhanced prompt for creative mixing
      const mixPrompt = `
      You are a world-class Digital Compositor and Concept Artist.
      
      TASK: Synthesize a single, cohesive high-resolution image by artistically merging the provided input images.
      
      USER CONCEPT: "${prompt}"
      TARGET STYLE: ${mixingStyle}
      CREATIVITY SETTING: ${strengthInstruction}
      
      CRITICAL EXECUTION RULES:
      1. NO COLLAGE: Do NOT simply cut and paste images next to each other. This must be a "Deep Synthesis".
      2. COHERENT LIGHTING: Re-light the entire scene so all elements share a consistent light source, shadow density, and color temperature.
      3. PERSPECTIVE MATCHING: If merging a character into a background, adjust the perspective and scale to make it physically plausible.
      4. TEXTURE & STYLE: Apply the visual characteristics of the "${mixingStyle}" style to unify all elements.
      5. SEAMLESS BLENDING: Edges must be perfectly blended. No visible seams or artifacts.
      
      Create a masterpiece.
      `;
      
      const results = await generateImages(mixPrompt, 1, aspectRatio, validImages);
      
      if (results.length > 0) {
        const newHistory = [...history.slice(0, historyIndex + 1), results[0]];
        setHistory(newHistory);
        setHistoryIndex(newHistory.length - 1);
      }
    } catch (err: any) {
      setError(err.message || 'Произошла ошибка при смешивании.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUndo = () => {
    if (historyIndex > 0) setHistoryIndex(historyIndex - 1);
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) setHistoryIndex(historyIndex + 1);
  };

  const handleDownload = (image: string) => {
    const link = document.createElement('a');
    link.href = image;
    link.download = `mixed_image_${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopy = async () => {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy", err);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setPrompt(prev => prev + (prev ? ' ' : '') + text);
      setError(null);
    } catch (err) {
      console.error("Failed to paste", err);
      setError("Браузер заблокировал вставку. Пожалуйста, используйте Ctrl+V.");
    }
  };

  const aspectRatios: AspectRatio[] = ["1:1", "9:16", "16:9", "3:4", "4:3"];

  return (
    <div className="flex flex-col md:flex-row h-full bg-slate-900 text-white relative">
      {/* Mobile Tabs */}
      <div className="md:hidden flex bg-slate-800 border-b border-slate-700 shrink-0">
        <button 
            onClick={() => setMobileTab('settings')}
            className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'settings' ? 'text-orange-400 border-b-2 border-orange-400' : 'text-slate-400'}`}
        >
            Настройки
        </button>
        <button 
            onClick={() => setMobileTab('result')}
             className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'result' ? 'text-orange-400 border-b-2 border-orange-400' : 'text-slate-400'} flex justify-center items-center`}
        >
            Результат
            {history.length > 0 && <span className="ml-2 w-1.5 h-1.5 bg-orange-500 rounded-full inline-block"></span>}
        </button>
      </div>

      {/* Sidebar (Settings) */}
      <aside className={`w-full md:w-1/3 lg:w-1/4 p-6 bg-slate-800 flex-col space-y-6 overflow-y-auto border-r border-slate-700 ${mobileTab === 'settings' ? 'flex' : 'hidden md:flex'}`}>
        <div className="flex items-center space-x-3 text-orange-400">
            <PuzzleIcon className="w-6 h-6" />
            <h2 className="text-2xl font-bold">Микшер</h2>
        </div>

        <div>
            <label className="block text-sm font-medium text-slate-300 mb-3">Загрузите фото (до 4)</label>
            <div className="grid grid-cols-2 gap-3 items-start">
                {images.map((img, index) => (
                    <div 
                        key={index}
                        className={`relative border-2 border-dashed rounded-lg flex items-center justify-center overflow-hidden transition-all ${img ? 'border-orange-500/50 bg-slate-900' : 'border-slate-600 hover:bg-slate-700 cursor-pointer aspect-square'}`}
                        onClick={() => !img && fileInputRefs.current[index]?.click()}
                    >
                        {img ? (
                            <>
                                <img src={img} alt={`Slot ${index + 1}`} className="w-full h-auto block" />
                                <button 
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        removeImage(index);
                                    }}
                                    className="absolute top-1 right-1 p-1 bg-black/60 rounded-full text-white hover:bg-red-600 transition-colors shadow-sm z-10"
                                >
                                    <XMarkIcon className="w-3 h-3" />
                                </button>
                            </>
                        ) : (
                            <div className="text-slate-500 text-xs text-center px-1">
                                <span className="text-2xl block mb-1">+</span>
                                Фото {index + 1}
                            </div>
                        )}
                        <input 
                            ref={el => { fileInputRefs.current[index] = el }} 
                            type="file" 
                            accept="image/*" 
                            onChange={(e) => handleImageUpload(index, e)} 
                            className="hidden" 
                        />
                    </div>
                ))}
            </div>
        </div>

        {/* Mixing Style Selector */}
        <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Стиль смешивания</label>
            <select 
                value={mixingStyle} 
                onChange={(e) => setMixingStyle(e.target.value)}
                className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none"
            >
                {mixingStyles.map(style => (
                    <option key={style} value={style}>{style}</option>
                ))}
            </select>
        </div>

        {/* Creativity Strength Slider */}
        <div>
            <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-slate-300">Сила креативности</label>
                <span className="text-xs text-orange-400 font-mono">{creativityStrength}%</span>
            </div>
            <input
                type="range"
                min="0"
                max="100"
                value={creativityStrength}
                onChange={(e) => setCreativityStrength(parseInt(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
            />
             <p className="text-xs text-slate-400 mt-1">
                {creativityStrength < 30 ? 'Строгое соответствие оригиналам' : creativityStrength > 70 ? 'Максимальная творческая свобода' : 'Сбалансированный синтез'}
            </p>
        </div>

        <div>
          <label htmlFor="mixPrompt" className="block text-sm font-medium text-slate-300 mb-2">
            Описание идеи смешивания
          </label>
          <div className="relative">
            <textarea
                id="mixPrompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Например: 'Лицо человека с первого фото в виде киборга из второго фото...'"
                className="w-full p-3 pb-12 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none transition-shadow text-sm"
                rows={4}
            />
             {/* AI Assistant Button */}
            <button
                onClick={handleEnhancePrompt}
                disabled={isEnhancing || !prompt}
                className={`absolute bottom-3 left-3 flex items-center space-x-1.5 text-xs px-2 py-1 rounded-md transition-all duration-300 ${
                    isEnhancing 
                    ? 'bg-orange-900/30 text-orange-400/50 cursor-wait' 
                    : 'bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 hover:text-orange-300 border border-orange-500/30'
                }`}
                title="AI Ассистент: Дополнить и улучшить промпт"
            >
                <SparklesIcon className={`w-3 h-3 ${isEnhancing ? 'animate-spin' : ''}`} />
                <span>{isEnhancing ? 'Улучшаю...' : 'AI Дополнить'}</span>
            </button>

            <div className="absolute bottom-3 right-3 flex space-x-2">
                <button 
                    onClick={handleCopy}
                    className="p-1.5 bg-slate-600 hover:bg-slate-500 rounded-md text-slate-300 hover:text-white transition-colors"
                    title="Копировать"
                >
                    {copied ? <CheckIcon className="w-3.5 h-3.5 text-green-400" /> : <CopyIcon className="w-3.5 h-3.5" />}
                </button>
                <button 
                    onClick={handlePaste}
                    className="p-1.5 bg-slate-600 hover:bg-slate-500 rounded-md text-slate-300 hover:text-white transition-colors"
                    title="Вставить"
                >
                    <PasteIcon className="w-3.5 h-3.5" />
                </button>
            </div>
          </div>
        </div>

        <div>
            <label htmlFor="aspectRatio" className="block text-sm font-medium text-slate-300 mb-2">
                Формат результата
            </label>
            <select
                id="aspectRatio"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none"
            >
                {aspectRatios.map((ratio) => (
                <option key={ratio} value={ratio}>
                    {ratio === "1:1" ? "Квадрат (1:1)" : ratio === "9:16" ? "Портрет (9:16)" : ratio === "16:9" ? "Ландшафт (16:9)" : ratio === "3:4" ? "Портрет (3:4)" : "Ландшафт (4:3)"}
                </option>
                ))}
            </select>
        </div>

        <button
          onClick={handleGenerate}
          disabled={isLoading}
          className="w-full py-3 px-4 bg-orange-600 rounded-lg font-semibold hover:bg-orange-700 disabled:bg-slate-600 disabled:cursor-not-allowed transition-colors duration-300 shadow-lg shadow-orange-900/20 mt-auto"
        >
          {isLoading ? 'Смешивание...' : 'Смешать изображения'}
        </button>

        {error && (
             <div className="p-3 bg-red-900/30 border border-red-800 rounded-lg text-red-300 text-sm">
                {error}
            </div>
        )}
      </aside>

      {/* Main (Result) */}
      <main className={`flex-1 p-6 flex-col h-full overflow-hidden bg-slate-900 ${mobileTab === 'result' ? 'flex' : 'hidden md:flex'}`}>
        <h2 className="text-xl font-semibold mb-4 shrink-0">Результат</h2>
        <div className="flex-1 relative bg-slate-800/50 rounded-xl border border-slate-700 flex items-center justify-center overflow-hidden">
            {isLoading ? (
                <div className="flex flex-col items-center animate-pulse text-orange-400">
                    <PuzzleIcon className="w-16 h-16 mb-4 animate-bounce" />
                    <p className="text-lg">Магия смешивания...</p>
                    <p className="text-xs text-slate-500 mt-2">Применяем стиль {mixingStyle}</p>
                </div>
            ) : currentResult ? (
                <div className="relative w-full h-full flex items-center justify-center p-4 group">
                    <img 
                        src={currentResult} 
                        alt="Mixed Result" 
                        className="max-w-full max-h-full object-contain rounded shadow-2xl"
                    />
                    
                    <div className="absolute top-4 right-4 flex space-x-2">
                        <button
                            onClick={() => handleDownload(currentResult)}
                            className="p-3 bg-black/50 hover:bg-black/70 backdrop-blur rounded-full text-white shadow-lg transition-transform hover:scale-105"
                            title="Скачать"
                        >
                            <DownloadIcon className="w-6 h-6" />
                        </button>
                    </div>

                    {history.length > 1 && (
                        <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 flex space-x-4 bg-slate-800/90 backdrop-blur rounded-full px-4 py-2 shadow-xl border border-slate-600">
                            <button
                                onClick={handleUndo}
                                disabled={historyIndex <= 0}
                                className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                            >
                                <UndoIcon className="w-6 h-6" />
                            </button>
                            <span className="text-sm text-white/90 flex items-center select-none">
                                {historyIndex + 1} / {history.length}
                            </span>
                            <button
                                onClick={handleRedo}
                                disabled={historyIndex >= history.length - 1}
                                className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                            >
                                <RedoIcon className="w-6 h-6" />
                            </button>
                        </div>
                    )}
                </div>
            ) : (
                <div className="text-center text-slate-500 max-w-md p-6">
                    <PuzzleIcon className="w-16 h-16 mx-auto mb-4 opacity-20" />
                    <p className="text-lg font-medium mb-2">Микшер Изображений</p>
                    <p className="text-sm">Смешивайте до 4 изображений в единую композицию с помощью Gemini.</p>
                </div>
            )}
        </div>
      </main>
    </div>
  );
};

export default ImageMixer;
