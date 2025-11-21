
import React, { useState, useRef, useEffect } from 'react';
import { generateImages } from '../services/geminiService';
import { AspectRatio } from '../types';
import { DownloadIcon, CopyIcon, PasteIcon, CheckIcon, PaintBrushIcon, TrashIcon, PlusIcon, EraserIcon, MagicEraserIcon, UndoIcon, RedoIcon } from './icons';

const ImageGenerator: React.FC = () => {
  // --- State ---
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  
  // Workspace State (History Management)
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const currentImage = history[historyIndex] || null;

  const [imagePaddingBottom, setImagePaddingBottom] = useState<number | null>(null);
  const [imageScale, setImageScale] = useState(100); // Percentage 20-100

  // Drawing State
  const [editMode, setEditMode] = useState<'none' | 'inpaint' | 'remove'>('none');
  const [isEraser, setIsEraser] = useState(false);
  const [brushSize, setBrushSize] = useState(20);
  const [isDrawing, setIsDrawing] = useState(false);
  
  // History & Processing
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  
  // Mobile Tab
  const [mobileTab, setMobileTab] = useState<'settings' | 'workspace'>('settings');

  // Refs
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  // --- Helpers ---

  const aspectRatios: AspectRatio[] = ["1:1", "9:16", "16:9", "3:4", "4:3"];

  const getAspectRatioStyle = () => {
    // If we have an image, use its exact ratio
    if (currentImage && imagePaddingBottom) {
        // imagePaddingBottom is (Height/Width)*100.
        // CSS aspect-ratio is Width / Height.
        return { aspectRatio: `${100 / imagePaddingBottom}` };
    }

    // Otherwise use the selected aspect ratio (for text-to-image)
    return { aspectRatio: aspectRatio.replace(':', '/') };
  };

  // Detect image ratio to update the view
  useEffect(() => {
      if (currentImage) {
          const img = new Image();
          img.onload = () => {
              // Calculate percentage ratio (Height / Width * 100)
              const pb = (img.height / img.width) * 100;
              setImagePaddingBottom(pb);
          };
          img.src = currentImage;
      } else {
          setImagePaddingBottom(null);
      }
  }, [currentImage]);

  // --- Handlers ---

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
            const result = event.target?.result as string;
            setHistory([result]);
            setHistoryIndex(0);
            clearCanvas();
            setError(null);
            // Reset scale on new image
            setImageScale(100);
        };
        reader.readAsDataURL(file);
    }
  };

  const handleClear = () => {
      setHistory([]);
      setHistoryIndex(-1);
      setPrompt('');
      clearCanvas();
      setEditMode('none');
      setIsEraser(false);
      setImageScale(100);
      setError(null);
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
        setHistoryIndex(prev => prev - 1);
        clearCanvas(); // Clear mask when changing steps
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
        setHistoryIndex(prev => prev + 1);
        clearCanvas();
    }
  };

  // Canvas Logic for Inpainting
  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    if (editMode === 'none' || !canvasRef.current) return;
    setIsDrawing(true);
    draw(e);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.beginPath(); // Reset path
    }
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing || editMode === 'none' || !canvasRef.current || !workspaceRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Calculate coordinates relative to canvas
    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;
    
    if ('touches' in e) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
    } else {
        clientX = (e as React.MouseEvent).clientX;
        clientY = (e as React.MouseEvent).clientY;
    }

    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);

    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (isEraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)'; // Color doesn't matter, alpha 1 removes content
    } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(255, 255, 255, 1)'; // Drawing white mask
    }

    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  // Resize canvas when container changes
  useEffect(() => {
      const resizeCanvas = () => {
          if (workspaceRef.current && canvasRef.current) {
              // Set canvas resolution to match display size for sharpness
              // NOTE: This clears the canvas content.
              canvasRef.current.width = workspaceRef.current.clientWidth;
              canvasRef.current.height = workspaceRef.current.clientHeight;
          }
      };
      
      // Resize initially and on window resize
      resizeCanvas();
      // We also need to resize when the image padding changes (layout shift) or scale changes
      const timeout = setTimeout(resizeCanvas, 100);

      window.addEventListener('resize', resizeCanvas);
      return () => {
          window.removeEventListener('resize', resizeCanvas);
          clearTimeout(timeout);
      };
  }, [aspectRatio, currentImage, imagePaddingBottom, imageScale]);


  // --- Image Processing for Generation ---

  const getMaskData = (): string | null => {
      if (!canvasRef.current || editMode === 'none') return null;
      
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      
      // 1. Check if mask is empty (optimization)
      const p = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let hasDrawing = false;
      for(let i=0; i<p.length; i+=4) {
          if(p[i+3] > 0) { // Check alpha
              hasDrawing = true;
              break;
          }
      }
      if (!hasDrawing) return null;

      // 2. If we have an image, we must scale the mask to match the original image resolution
      if (imageRef.current) {
          const originalImg = imageRef.current;
          const tempCanvas = document.createElement('canvas');
          tempCanvas.width = originalImg.naturalWidth;
          tempCanvas.height = originalImg.naturalHeight;
          const tempCtx = tempCanvas.getContext('2d');
          
          if (tempCtx) {
              // Draw the screen-size canvas onto the full-size canvas
              tempCtx.drawImage(canvas, 0, 0, tempCanvas.width, tempCanvas.height);
              return tempCanvas.toDataURL('image/png');
          }
      }

      // Fallback if no image ref (shouldn't happen in inpaint mode)
      return canvas.toDataURL('image/png');
  };


  const handleGenerate = async () => {
    if (editMode === 'inpaint' && !prompt.trim()) {
      setError('Пожалуйста, введите промпт для изменения.');
      return;
    }
    if (editMode === 'none' && !currentImage && !prompt.trim()) {
      setError('Пожалуйста, введите промпт.');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    setMobileTab('workspace'); // Ensure workspace is visible
    
    try {
        // 1. Get Mask (if painting)
        const finalMask = getMaskData();

        // 2. Call API
        // Use currentImage directly without cropping
        const inputImages = currentImage ? [currentImage] : undefined;
        
        let activePrompt = prompt;

        // Special Logic for Removal
        if (editMode === 'remove' && finalMask) {
            // Simplified and robust prompt for removal.
            // We use RAW prefix to tell geminiService to use this exact string.
            // "Background" or "Remove object" works best.
            activePrompt = `RAW: Remove the masked object. Fill with background matching the surroundings.`;
        } else if (editMode === 'inpaint' && finalMask) {
            // For inpainting, usually passing the noun is enough (e.g. "Red hat")
            // But being explicit helps: "Inpaint: [Prompt]" or just sending the prompt.
            // Let's send exactly what the user typed, assuming they describe the result.
            activePrompt = `RAW: ${prompt}`;
        }

        const result = await generateImages(activePrompt, 1, aspectRatio, inputImages, finalMask || undefined);
        
        if (result && result.length > 0) {
            const newImage = result[0];
            const newHistory = [...history.slice(0, historyIndex + 1), newImage];
            setHistory(newHistory);
            setHistoryIndex(newHistory.length - 1);
            
            clearCanvas(); // Clear mask for next step
            setEditMode('none'); // Exit paint mode
        }

    } catch (err: any) {
      setError(err.message || 'Произошла неизвестная ошибка.');
    } finally {
      setIsLoading(false);
    }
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
          setError("Браузер заблокировал кнопку вставки. Пожалуйста, используйте Ctrl+V.");
      }
  };

  const handleDownload = () => {
      if (currentImage) {
          const link = document.createElement('a');
          link.href = currentImage;
          link.download = `generated_image_${Date.now()}.png`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
      }
  };

  return (
    <div className="flex flex-col md:flex-row h-full bg-slate-900 text-white relative">
      
      {/* Mobile Tabs */}
      <div className="md:hidden flex bg-slate-800 border-b border-slate-700 shrink-0">
        <button 
            onClick={() => setMobileTab('settings')}
            className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'settings' ? 'text-cyan-400 border-b-2 border-cyan-400' : 'text-slate-400'}`}
        >
            Настройки
        </button>
        <button 
            onClick={() => setMobileTab('workspace')}
             className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'workspace' ? 'text-cyan-400 border-b-2 border-cyan-400' : 'text-slate-400'} flex justify-center items-center`}
        >
            Рабочая область
        </button>
      </div>

      {/* Settings Sidebar */}
      <aside className={`w-full md:w-1/3 lg:w-1/4 p-6 bg-slate-800 flex-col space-y-6 overflow-y-auto border-r border-slate-700 ${mobileTab === 'settings' ? 'flex' : 'hidden md:flex'}`}>
        <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-cyan-400">Генератор</h2>
            {currentImage && (
                 <button onClick={handleClear} className="text-xs text-red-400 hover:text-red-300 underline">
                     Сбросить все
                 </button>
            )}
        </div>

        <div className={editMode === 'remove' ? 'opacity-50 pointer-events-none transition-opacity' : 'transition-opacity'}>
          <label htmlFor="prompt" className="block text-sm font-medium text-slate-300 mb-2">
            Ваш промпт
          </label>
          <div className="relative">
            <textarea
                id="prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={editMode === 'remove' ? "Промпт не нужен для удаления объектов." : "Опишите, что должно быть на изображении..."}
                className="w-full p-3 pb-10 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-cyan-500 focus:outline-none transition-shadow text-sm"
                rows={5}
                disabled={editMode === 'remove'}
            />
            <div className="absolute bottom-2 right-2 flex space-x-2">
                <button 
                    onClick={handleCopy}
                    className="p-1.5 bg-slate-600 hover:bg-slate-500 rounded-md text-slate-300 hover:text-white transition-colors"
                    title="Копировать"
                >
                    {copied ? <CheckIcon className="w-3 h-3 text-green-400" /> : <CopyIcon className="w-3 h-3" />}
                </button>
                <button 
                    onClick={handlePaste}
                    className="p-1.5 bg-slate-600 hover:bg-slate-500 rounded-md text-slate-300 hover:text-white transition-colors"
                    title="Вставить"
                >
                    <PasteIcon className="w-3 h-3" />
                </button>
            </div>
          </div>
          {editMode === 'remove' && <p className="text-xs text-amber-400 mt-2">Выделите объект маской и нажмите "Удалить объект".</p>}
          {editMode === 'inpaint' && <p className="text-xs text-purple-400 mt-2">Выделите область маской и опишите, что там должно появиться (например: "красная шляпа").</p>}
        </div>

        {/* Aspect Ratio Selector - Only active for new generations (no image loaded) */}
        <div className={currentImage ? 'opacity-50 pointer-events-none' : ''}>
            <label className="block text-sm font-medium text-slate-300 mb-2">
                Формат
            </label>
            <div className="grid grid-cols-3 gap-2">
                {aspectRatios.map((ratio) => (
                    <button
                        key={ratio}
                        onClick={() => setAspectRatio(ratio)}
                        className={`p-2 text-xs rounded border transition-all ${
                            aspectRatio === ratio 
                            ? 'border-cyan-500 bg-cyan-500/20 text-white shadow-sm' 
                            : 'border-slate-600 text-slate-400 hover:border-slate-500 hover:bg-slate-700'
                        }`}
                    >
                        {ratio}
                    </button>
                ))}
            </div>
            <p className="text-xs text-slate-500 mt-2">
                {currentImage 
                    ? "Формат зафиксирован по загруженному изображению." 
                    : "Выберите соотношение сторон для новой генерации."}
            </p>
        </div>

        <div className="mt-auto pt-4">
            <button
            onClick={handleGenerate}
            disabled={isLoading}
            className={`w-full py-3 px-4 rounded-lg font-semibold disabled:bg-slate-600 disabled:cursor-not-allowed transition-colors duration-300 shadow-lg ${
                editMode === 'remove' 
                ? 'bg-red-600 hover:bg-red-700 shadow-red-900/20' 
                : editMode === 'inpaint' 
                    ? 'bg-purple-600 hover:bg-purple-700 shadow-purple-900/20'
                    : 'bg-cyan-600 hover:bg-cyan-700 shadow-cyan-900/20'
            }`}
            >
            {isLoading 
                ? 'Обработка...' 
                : editMode === 'inpaint' 
                    ? 'Применить изменения' 
                    : editMode === 'remove'
                        ? 'Удалить объект'
                        : currentImage 
                            ? 'Редактировать' 
                            : 'Сгенерировать'
            }
            </button>
            
            {error && <p className="text-red-400 text-sm mt-4 bg-red-900/20 p-2 rounded border border-red-900/50">{error}</p>}
        </div>
      </aside>


      {/* Workspace (Main Area) */}
      <main className={`flex-1 bg-slate-900 flex flex-col relative overflow-hidden ${mobileTab === 'workspace' ? 'flex' : 'hidden md:flex'}`}>
         
         {/* Toolbar */}
         <div className="h-14 bg-slate-800/50 border-b border-slate-700 flex items-center px-4 justify-between shrink-0 backdrop-blur-sm z-20 gap-4 overflow-x-auto no-scrollbar">
            <div className="flex items-center space-x-2 shrink-0">
                <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded text-sm text-slate-200 transition-colors"
                >
                    <PlusIcon className="w-4 h-4 mr-2" />
                    <span className="hidden sm:inline">Загрузить</span>
                </button>
                <input 
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                />
            </div>

             {/* Scale Slider (Middle) */}
             <div className="flex items-center space-x-2 flex-1 min-w-[100px] max-w-xs mx-2">
                 <span className="text-xs text-slate-400 hidden sm:inline">Масштаб:</span>
                 <input 
                     type="range" 
                     min="10" 
                     max="100" 
                     value={imageScale} 
                     onChange={(e) => setImageScale(Number(e.target.value))}
                     className="w-full h-1.5 bg-slate-600 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                 />
                 <span className="text-xs text-slate-400 w-8 text-right">{imageScale}%</span>
             </div>

            <div className="flex items-center space-x-2 shrink-0">
                {currentImage && (
                    <>
                        <button
                            onClick={() => {
                                setEditMode(editMode === 'inpaint' ? 'none' : 'inpaint');
                                setIsEraser(false);
                            }}
                            className={`flex items-center px-3 py-1.5 rounded text-sm transition-all whitespace-nowrap ${
                                editMode === 'inpaint' 
                                ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/20 ring-1 ring-purple-400' 
                                : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                            }`}
                        >
                            <PaintBrushIcon className="w-4 h-4 sm:mr-2" />
                            <span className="hidden sm:inline">Inpaint</span>
                        </button>
                        
                        <button
                            onClick={() => {
                                setEditMode(editMode === 'remove' ? 'none' : 'remove');
                                setIsEraser(false);
                            }}
                            className={`flex items-center px-3 py-1.5 rounded text-sm transition-all whitespace-nowrap ${
                                editMode === 'remove' 
                                ? 'bg-red-600 text-white shadow-lg shadow-red-900/20 ring-1 ring-red-400' 
                                : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                            }`}
                            title="Удалить объект"
                        >
                            <MagicEraserIcon className="w-4 h-4 sm:mr-2" />
                            <span className="hidden sm:inline">Удалить</span>
                        </button>
                    </>
                )}
                 {currentImage && (
                     <button
                        onClick={handleDownload}
                        className="p-2 hover:bg-slate-700 rounded text-slate-400 hover:text-white"
                        title="Скачать результат"
                     >
                         <DownloadIcon className="w-5 h-5" />
                     </button>
                 )}
            </div>
         </div>

         {/* Interactive Canvas Area */}
         <div className="flex-1 flex items-center justify-center p-4 overflow-auto bg-grid-pattern relative">
             {/* The Resizable Container */}
             <div 
                ref={workspaceRef}
                className="relative shadow-2xl bg-slate-800 transition-all duration-200 ease-out"
                style={{ 
                    width: `${imageScale}%`,
                    ...getAspectRatioStyle()
                }}
             >
                 {/* Content Absolute Wrapper to fill the container */}
                 <div className="absolute inset-0 overflow-hidden border border-slate-600">
                    {currentImage ? (
                        <>
                            {/* Base Image - Object Fit Contain */}
                            <img 
                                ref={imageRef}
                                src={currentImage} 
                                alt="Workspace" 
                                className="w-full h-full object-fill pointer-events-none select-none block"
                            />
                            
                            {/* Inpainting Canvas Overlay */}
                            <canvas
                                ref={canvasRef}
                                className={`absolute inset-0 w-full h-full touch-none ${editMode !== 'none' ? (isEraser ? 'cursor-cell' : 'cursor-crosshair opacity-70') : 'pointer-events-none opacity-0'}`}
                                onMouseDown={startDrawing}
                                onMouseMove={draw}
                                onMouseUp={stopDrawing}
                                onMouseLeave={stopDrawing}
                                onTouchStart={startDrawing}
                                onTouchMove={draw}
                                onTouchEnd={stopDrawing}
                            />
                        </>
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 bg-slate-800/50">
                            <div className="w-16 h-16 mb-4 opacity-20 border-2 border-dashed border-slate-400 rounded-lg flex items-center justify-center">
                                <PlusIcon className="w-8 h-8" />
                            </div>
                            <p>Загрузите изображение или введите промпт</p>
                        </div>
                    )}
                    
                    {isLoading && (
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center z-30 text-white">
                            <div className={`w-10 h-10 border-4 border-t-transparent rounded-full animate-spin mb-4 ${editMode === 'remove' ? 'border-red-500' : 'border-cyan-500'}`}></div>
                            <p className="animate-pulse font-medium">
                                {editMode === 'remove' ? 'Удаление объекта...' : 'Генерация...'}
                            </p>
                        </div>
                    )}
                 </div>
             </div>

             {/* Floating Undo/Redo Controls */}
             {history.length > 1 && (
                <div className="absolute bottom-24 md:bottom-8 left-1/2 transform -translate-x-1/2 flex space-x-4 bg-slate-800/90 backdrop-blur rounded-full px-4 py-2 shadow-xl border border-slate-600 z-30">
                    <button
                        onClick={handleUndo}
                        disabled={historyIndex <= 0}
                        className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                        title="Отменить действие"
                    >
                        <UndoIcon className="w-6 h-6" />
                    </button>
                    <span className="text-sm text-white/90 flex items-center font-medium min-w-[40px] justify-center select-none">
                        {historyIndex + 1} / {history.length}
                    </span>
                    <button
                        onClick={handleRedo}
                        disabled={historyIndex >= history.length - 1}
                        className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                        title="Повторить действие"
                    >
                        <RedoIcon className="w-6 h-6" />
                    </button>
                </div>
             )}

             {/* Floating Inpaint Tools */}
             {editMode !== 'none' && currentImage && (
                 <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 bg-slate-800/90 backdrop-blur border border-slate-600 rounded-full px-4 py-2 flex items-center space-x-3 shadow-xl z-20">
                    
                    {/* Tool Switcher */}
                    <div className="flex bg-slate-700 rounded-full p-1">
                         <button
                            onClick={() => setIsEraser(false)}
                            className={`p-2 rounded-full transition-colors ${!isEraser ? (editMode === 'remove' ? 'bg-red-600 text-white' : 'bg-purple-600 text-white') : 'text-slate-400 hover:text-white'}`}
                            title="Кисть"
                         >
                             <PaintBrushIcon className="w-4 h-4" />
                         </button>
                         <button
                            onClick={() => setIsEraser(true)}
                            className={`p-2 rounded-full transition-colors ${isEraser ? (editMode === 'remove' ? 'bg-red-600 text-white' : 'bg-purple-600 text-white') : 'text-slate-400 hover:text-white'}`}
                            title="Ластик"
                         >
                             <EraserIcon className="w-4 h-4" />
                         </button>
                    </div>

                    <div className="w-px h-6 bg-slate-600 mx-1"></div>

                    <span className="text-xs text-slate-400 font-medium uppercase">Размер</span>
                    <input 
                        type="range" 
                        min="5" 
                        max="100" 
                        value={brushSize} 
                        onChange={(e) => setBrushSize(Number(e.target.value))}
                        className={`w-24 h-2 bg-slate-600 rounded-lg appearance-none cursor-pointer ${editMode === 'remove' ? 'accent-red-500' : 'accent-purple-500'}`}
                    />
                    
                    <div className="w-px h-6 bg-slate-600 mx-1"></div>
                    
                    <button 
                        onClick={clearCanvas}
                        className="p-2 bg-red-500/20 hover:bg-red-500/40 text-red-400 rounded-full transition-colors"
                        title="Очистить маску"
                    >
                        <TrashIcon className="w-4 h-4" />
                    </button>
                 </div>
             )}
         </div>

      </main>

      <style>{`
        .bg-grid-pattern {
            background-image: radial-gradient(#334155 1px, transparent 1px);
            background-size: 20px 20px;
        }
      `}</style>
    </div>
  );
};

export default ImageGenerator;
