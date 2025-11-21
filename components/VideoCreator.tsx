
import React, { useState, useRef, ChangeEvent } from 'react';
import { generateVideo } from '../services/geminiService';
import { VideoCameraIcon, PlusIcon, XMarkIcon, DownloadIcon, PlayIcon } from './icons';

const VideoCreator: React.FC = () => {
    const [startImage, setStartImage] = useState<string | null>(null);
    const [endImage, setEndImage] = useState<string | null>(null);
    const [prompt, setPrompt] = useState('');
    const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16">('16:9');
    
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [mobileTab, setMobileTab] = useState<'settings' | 'result'>('settings');

    const startInputRef = useRef<HTMLInputElement>(null);
    const endInputRef = useRef<HTMLInputElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);

    const handleImageUpload = (isStart: boolean, e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                if (isStart) setStartImage(reader.result as string);
                else setEndImage(reader.result as string);
                setError(null);
            };
            reader.readAsDataURL(file);
        }
    };

    const removeImage = (isStart: boolean) => {
        if (isStart) {
            setStartImage(null);
            if (startInputRef.current) startInputRef.current.value = '';
        } else {
            setEndImage(null);
            if (endInputRef.current) endInputRef.current.value = '';
        }
    };

    const checkApiKey = async () => {
        try {
            const win = window as any;
            if (win.aistudio && win.aistudio.hasSelectedApiKey) {
                const hasKey = await win.aistudio.hasSelectedApiKey();
                if (!hasKey && win.aistudio.openSelectKey) {
                     await win.aistudio.openSelectKey();
                     // Re-check or assume success
                     return true; 
                }
            }
            return true; 
        } catch (e) {
            console.error("Error checking API key status:", e);
            // Proceed and let the API call fail if key is missing
            return true; 
        }
    }

    const handleGenerate = async () => {
        if (!startImage || !endImage) {
            setError('Загрузите оба кадра: начальный и конечный.');
            return;
        }

        setError(null);
        
        // Check Key first
        await checkApiKey();

        setMobileTab('result');
        setIsLoading(true);
        setVideoUrl(null); // Reset previous

        try {
            const url = await generateVideo(prompt, startImage, endImage, aspectRatio);
            setVideoUrl(url);
        } catch (err: any) {
            setError(err.message || 'Ошибка при создании видео.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleDownload = () => {
        if (videoUrl) {
            const link = document.createElement('a');
            link.href = videoUrl;
            link.download = `video_${Date.now()}.mp4`;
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
                    className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'settings' ? 'text-red-400 border-b-2 border-red-400' : 'text-slate-400'}`}
                >
                    Настройки
                </button>
                <button 
                    onClick={() => setMobileTab('result')}
                     className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'result' ? 'text-red-400 border-b-2 border-red-400' : 'text-slate-400'} flex justify-center items-center`}
                >
                    Результат
                    {videoUrl && <span className="ml-2 w-1.5 h-1.5 bg-red-500 rounded-full inline-block"></span>}
                </button>
            </div>

             {/* Sidebar */}
            <aside className={`w-full md:w-1/3 lg:w-1/4 p-6 bg-slate-800 flex-col space-y-6 overflow-y-auto border-r border-slate-700 ${mobileTab === 'settings' ? 'flex' : 'hidden md:flex'}`}>
                <div className="flex items-center space-x-3 text-red-400">
                    <VideoCameraIcon className="w-6 h-6" />
                    <h2 className="text-2xl font-bold">Видео</h2>
                </div>
                
                <p className="text-xs text-slate-400 leading-relaxed">
                    Создайте плавный переход между двумя изображениями. Модель Veo сгенерирует видео, где первый кадр превращается во второй.
                </p>

                {/* Image Inputs */}
                <div className="space-y-4">
                    {/* Start Frame */}
                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">Первый кадр</label>
                        <div 
                            className={`relative border-2 border-dashed rounded-lg flex items-center justify-center overflow-hidden transition-all h-40 ${startImage ? 'border-red-500/50 bg-slate-900' : 'border-slate-600 hover:bg-slate-700 cursor-pointer'}`}
                            onClick={() => !startImage && startInputRef.current?.click()}
                        >
                            {startImage ? (
                                <>
                                    <img src={startImage} alt="Start Frame" className="w-full h-full object-contain" />
                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            removeImage(true);
                                        }}
                                        className="absolute top-2 right-2 p-1.5 bg-black/60 rounded-full text-white hover:bg-red-600 transition-colors shadow-sm"
                                    >
                                        <XMarkIcon className="w-4 h-4" />
                                    </button>
                                </>
                            ) : (
                                <div className="text-slate-500 text-sm flex flex-col items-center">
                                    <PlusIcon className="w-8 h-8 mb-2" />
                                    Загрузить начало
                                </div>
                            )}
                            <input 
                                ref={startInputRef} 
                                type="file" 
                                accept="image/*" 
                                onChange={(e) => handleImageUpload(true, e)} 
                                className="hidden" 
                            />
                        </div>
                    </div>

                     {/* End Frame */}
                     <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">Последний кадр</label>
                        <div 
                            className={`relative border-2 border-dashed rounded-lg flex items-center justify-center overflow-hidden transition-all h-40 ${endImage ? 'border-red-500/50 bg-slate-900' : 'border-slate-600 hover:bg-slate-700 cursor-pointer'}`}
                            onClick={() => !endImage && endInputRef.current?.click()}
                        >
                            {endImage ? (
                                <>
                                    <img src={endImage} alt="End Frame" className="w-full h-full object-contain" />
                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            removeImage(false);
                                        }}
                                        className="absolute top-2 right-2 p-1.5 bg-black/60 rounded-full text-white hover:bg-red-600 transition-colors shadow-sm"
                                    >
                                        <XMarkIcon className="w-4 h-4" />
                                    </button>
                                </>
                            ) : (
                                <div className="text-slate-500 text-sm flex flex-col items-center">
                                    <PlusIcon className="w-8 h-8 mb-2" />
                                    Загрузить конец
                                </div>
                            )}
                            <input 
                                ref={endInputRef} 
                                type="file" 
                                accept="image/*" 
                                onChange={(e) => handleImageUpload(false, e)} 
                                className="hidden" 
                            />
                        </div>
                    </div>
                </div>

                 {/* Settings */}
                <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                        Описание (опционально)
                    </label>
                    <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Опишите, что происходит в видео..."
                        className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-red-500 focus:outline-none text-sm"
                        rows={2}
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                        Формат
                    </label>
                    <div className="flex bg-slate-700 rounded-lg p-1">
                        <button 
                            onClick={() => setAspectRatio("16:9")}
                            className={`flex-1 py-1.5 text-sm rounded-md transition-all ${aspectRatio === "16:9" ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                        >
                            16:9
                        </button>
                        <button 
                            onClick={() => setAspectRatio("9:16")}
                            className={`flex-1 py-1.5 text-sm rounded-md transition-all ${aspectRatio === "9:16" ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                        >
                            9:16
                        </button>
                    </div>
                </div>

                <button
                    onClick={handleGenerate}
                    disabled={isLoading || !startImage || !endImage}
                    className="w-full py-3 px-4 bg-red-600 rounded-lg font-semibold hover:bg-red-700 disabled:bg-slate-600 disabled:cursor-not-allowed transition-colors duration-300 shadow-lg shadow-red-900/20 mt-auto"
                >
                    {isLoading ? 'Создание видео...' : 'Сгенерировать видео'}
                </button>

                {error && (
                    <div className="p-3 bg-red-900/30 border border-red-800 rounded-lg text-red-300 text-sm">
                        {error}
                    </div>
                )}
            </aside>

             {/* Main Area */}
             <main className={`flex-1 p-6 flex-col h-full overflow-hidden bg-slate-900 ${mobileTab === 'result' ? 'flex' : 'hidden md:flex'}`}>
                <h2 className="text-xl font-semibold mb-4 shrink-0">Результат</h2>
                <div className="flex-1 relative bg-slate-800/50 rounded-xl border border-slate-700 flex items-center justify-center overflow-hidden">
                    {isLoading ? (
                        <div className="flex flex-col items-center animate-pulse text-red-400">
                            <VideoCameraIcon className="w-16 h-16 mb-4 animate-bounce" />
                            <p className="text-lg font-medium">Veo генерирует видео...</p>
                            <p className="text-sm text-slate-500 mt-2">Это может занять около минуты</p>
                        </div>
                    ) : videoUrl ? (
                         <div className="relative w-full h-full flex items-center justify-center bg-black">
                            <video 
                                ref={videoRef}
                                src={videoUrl} 
                                controls 
                                autoPlay 
                                loop 
                                className="max-w-full max-h-full"
                            />
                            <button
                                onClick={handleDownload}
                                className="absolute top-4 right-4 p-3 bg-black/50 hover:bg-black/70 backdrop-blur rounded-full text-white shadow-lg transition-transform hover:scale-105 z-10"
                                title="Скачать видео"
                            >
                                <DownloadIcon className="w-6 h-6" />
                            </button>
                        </div>
                    ) : (
                        <div className="text-center text-slate-500 max-w-md">
                            <PlayIcon className="w-16 h-16 mx-auto mb-4 opacity-20" />
                            <p className="text-lg font-medium mb-2">Создайте свое видео</p>
                            <p className="text-sm">Загрузите начальный и конечный кадры, чтобы модель Veo создала плавную анимацию между ними.</p>
                        </div>
                    )}
                </div>
             </main>
        </div>
    );
};

export default VideoCreator;
