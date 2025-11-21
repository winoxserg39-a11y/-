
import React, { useState, useRef, ChangeEvent } from 'react';
import { DownloadIcon, UndoIcon, RedoIcon, ImageIcon, SparklesIcon, EyeIcon, PaintBrushIcon } from './icons';
import { upscaleImage } from '../services/geminiService';

const PhotoUpscaler: React.FC = () => {
    const [inputImage, setInputImage] = useState<string | null>(null);
    const [history, setHistory] = useState<string[]>([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    
    // Mode: 'upscale' or 'remix'
    const [mode, setMode] = useState<'upscale' | 'remix'>('upscale');
    
    const [enhancementType, setEnhancementType] = useState('Общее улучшение (4K)');
    const [remixStyle, setRemixStyle] = useState('Креативное переосмысление');
    
    const [isComparing, setIsComparing] = useState(false);
    
    // Mobile tab state
    const [mobileTab, setMobileTab] = useState<'settings' | 'result'>('settings');

    const fileInputRef = useRef<HTMLInputElement>(null);
    const currentResult = history[historyIndex] || null;

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setInputImage(reader.result as string);
                // Reset history when new image is uploaded
                setHistory([]);
                setHistoryIndex(-1);
                setError(null);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleUpscale = async () => {
        if (!inputImage) {
            setError('Загрузите изображение.');
            return;
        }
        
        // Switch to result tab on mobile immediately
        setMobileTab('result');
        
        setIsLoading(true);
        setError(null);

        try {
            const typeToSend = mode === 'remix' ? `REMIX: ${remixStyle}` : enhancementType;
            const result = await upscaleImage(inputImage, typeToSend);
            const newHistory = [...history.slice(0, historyIndex + 1), result];
            setHistory(newHistory);
            setHistoryIndex(newHistory.length - 1);
        } catch (err: any) {
            setError(err.message || 'Ошибка обработки.');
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
        link.download = `${mode}_image_${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const enhancementOptions = [
        "Общее улучшение (4K)",
        "Максимальная четкость текста (OCR)",
        "Улучшить читаемость текста",
        "Убрать размытие",
        "Улучшить освещение",
        "HDR эффект",
        "Реставрация старого фото",
        "Убрать шум (Denoise)"
    ];

    const remixStyles = [
        "Креативное переосмысление",
        "Киберпанк (Cyberpunk)",
        "Аниме (Anime Style)",
        "Масляная живопись (Oil Painting)",
        "3D Рендер (Octane Render)",
        "Карандашный набросок (Sketch)",
        "Готика (Gothic)",
        "Вейпорвейв (Vaporwave)",
        "Ван Гог (Starry Night)",
        "Комикс (Comic Book)"
    ];

    return (
        <div className="flex flex-col md:flex-row h-full bg-slate-900 text-white relative">
            {/* Mobile Tabs */}
            <div className="md:hidden flex bg-slate-800 border-b border-slate-700 shrink-0">
                <button 
                    onClick={() => setMobileTab('settings')}
                    className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'settings' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-400'}`}
                >
                    Настройки
                </button>
                <button 
                    onClick={() => setMobileTab('result')}
                     className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'result' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-400'} flex justify-center items-center`}
                >
                    Результат
                    {history.length > 0 && <span className="ml-2 w-1.5 h-1.5 bg-emerald-500 rounded-full inline-block"></span>}
                </button>
            </div>

            {/* Sidebar Controls */}
            <aside className={`w-full md:w-1/3 lg:w-1/4 p-6 bg-slate-800 flex-col space-y-6 border-r border-slate-700 overflow-y-auto ${mobileTab === 'settings' ? 'flex' : 'hidden md:flex'}`}>
                <h2 className="text-2xl font-bold flex items-center text-emerald-400">
                    <SparklesIcon className="w-6 h-6 mr-2" />
                    Фото Улучшайзер
                </h2>

                {/* Mode Toggle */}
                <div className="flex bg-slate-700 p-1 rounded-lg">
                    <button
                        onClick={() => setMode('upscale')}
                        className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${mode === 'upscale' ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                    >
                        <span className="flex items-center justify-center">
                            <SparklesIcon className="w-4 h-4 mr-1.5" />
                            Реставрация
                        </span>
                    </button>
                    <button
                        onClick={() => setMode('remix')}
                        className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${mode === 'remix' ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                    >
                        <span className="flex items-center justify-center">
                            <PaintBrushIcon className="w-4 h-4 mr-1.5" />
                            Ремикс
                        </span>
                    </button>
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Исходное фото</label>
                    <div 
                        onClick={() => fileInputRef.current?.click()}
                        className={`border-2 border-dashed border-slate-600 rounded-lg hover:bg-slate-700 cursor-pointer transition-colors relative overflow-hidden ${inputImage ? 'p-0' : 'p-8 flex flex-col items-center justify-center'}`}
                        style={{ minHeight: '200px' }}
                    >
                        {inputImage ? (
                            <img src={inputImage} alt="Input" className="w-full h-auto object-contain" />
                        ) : (
                            <div className="text-center text-slate-400">
                                <ImageIcon className="w-10 h-10 mx-auto mb-2" />
                                <span className="text-sm">Нажмите для загрузки</span>
                            </div>
                        )}
                        <input 
                            ref={fileInputRef} 
                            type="file" 
                            accept="image/*" 
                            onChange={handleFileChange} 
                            className="hidden" 
                        />
                    </div>
                </div>

                {mode === 'upscale' ? (
                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">Режим улучшения</label>
                        <select 
                            value={enhancementType}
                            onChange={(e) => setEnhancementType(e.target.value)}
                            className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        >
                            {enhancementOptions.map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                            ))}
                        </select>
                        <p className="text-xs text-slate-400 mt-2">
                            Улучшение качества, устранение шумов, повышение четкости текста.
                        </p>
                    </div>
                ) : (
                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">Стиль ремикса</label>
                        <select 
                            value={remixStyle}
                            onChange={(e) => setRemixStyle(e.target.value)}
                            className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                        >
                            {remixStyles.map(style => (
                                <option key={style} value={style}>{style}</option>
                            ))}
                        </select>
                        <p className="text-xs text-slate-400 mt-2">
                            Полное переосмысление изображения с изменением композиции и стиля.
                        </p>
                    </div>
                )}

                <button
                    onClick={handleUpscale}
                    disabled={isLoading || !inputImage}
                    className={`w-full py-3 px-4 rounded-lg font-semibold transition-colors duration-300 shadow-lg mt-auto disabled:bg-slate-600 disabled:cursor-not-allowed ${
                        mode === 'remix' 
                        ? 'bg-purple-600 hover:bg-purple-700 shadow-purple-900/20' 
                        : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-900/20'
                    }`}
                >
                    {isLoading 
                        ? (mode === 'remix' ? 'Переосмысление...' : 'Улучшение...') 
                        : (mode === 'remix' ? 'Сделать Ремикс' : 'Улучшить (Gemini 3)')
                    }
                </button>

                {error && (
                    <div className="p-3 bg-red-900/30 border border-red-800 rounded-lg text-red-300 text-sm">
                        {error}
                    </div>
                )}
            </aside>

            {/* Main Result Area */}
            <main className={`flex-1 p-6 flex-col bg-slate-900 overflow-hidden ${mobileTab === 'result' ? 'flex' : 'hidden md:flex'}`}>
                <h2 className="text-xl font-semibold mb-4 shrink-0">Результат</h2>
                
                <div className="flex-1 relative bg-slate-800/50 rounded-xl border border-slate-700 flex items-center justify-center overflow-hidden select-none">
                    {isLoading ? (
                        <div className={`flex flex-col items-center animate-pulse ${mode === 'remix' ? 'text-purple-400' : 'text-emerald-400'}`}>
                            {mode === 'remix' ? <PaintBrushIcon className="w-16 h-16 mb-4 spin-slow" /> : <SparklesIcon className="w-16 h-16 mb-4 spin-slow" />}
                            <p className="text-lg">{mode === 'remix' ? 'Перерисовываем реальность...' : 'Улучшаем детализацию...'}</p>
                        </div>
                    ) : currentResult ? (
                        <div 
                            className="relative w-full h-full flex items-center justify-center p-4 cursor-pointer active:cursor-grabbing"
                            onMouseDown={() => setIsComparing(true)}
                            onMouseUp={() => setIsComparing(false)}
                            onMouseLeave={() => setIsComparing(false)}
                            onTouchStart={() => setIsComparing(true)}
                            onTouchEnd={() => setIsComparing(false)}
                            onContextMenu={(e) => e.preventDefault()}
                        >
                            {/* We switch between inputImage (Original) and currentResult based on interaction */}
                            <img 
                                src={isComparing && inputImage ? inputImage : currentResult} 
                                alt={isComparing ? "Оригинал" : "Улучшено"} 
                                className="max-w-full max-h-full object-contain rounded shadow-2xl transition-opacity duration-200"
                            />
                            
                            {/* Overlay Badge */}
                            <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 pointer-events-none">
                                <div className={`px-4 py-2 rounded-full text-sm font-medium shadow-lg backdrop-blur-md flex items-center transition-all duration-300 ${isComparing ? 'bg-white text-slate-900 scale-110' : 'bg-black/60 text-white'}`}>
                                    {isComparing ? (
                                        <>
                                            <EyeIcon className="w-4 h-4 mr-2" />
                                            ОРИГИНАЛ
                                        </>
                                    ) : (
                                        <>
                                            <EyeIcon className="w-4 h-4 mr-2 opacity-70" />
                                            Удерживайте для сравнения
                                        </>
                                    )}
                                </div>
                            </div>
                            
                            <div className="absolute top-4 right-4 flex space-x-2" onClick={(e) => e.stopPropagation()}>
                                <button
                                    onClick={() => handleDownload(currentResult)}
                                    className="p-3 bg-black/50 hover:bg-black/70 backdrop-blur rounded-full text-white shadow-lg transition-transform hover:scale-105"
                                    title="Скачать результат"
                                >
                                    <DownloadIcon className="w-6 h-6" />
                                </button>
                            </div>

                            {/* History Controls */}
                            {history.length > 1 && (
                                <div 
                                    className="absolute bottom-24 md:bottom-8 left-1/2 transform -translate-x-1/2 flex space-x-4 bg-slate-800/90 backdrop-blur rounded-full px-4 py-2 shadow-xl border border-slate-600"
                                    onClick={(e) => e.stopPropagation()}
                                >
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
                            <SparklesIcon className="w-16 h-16 mx-auto mb-4 opacity-20" />
                            <p className="text-lg font-medium mb-2">Загрузите фото для улучшения</p>
                            <p className="text-sm">Используйте мощь Gemini для повышения четкости, устранения шумов или полного переосмысления изображения.</p>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
};

export default PhotoUpscaler;
