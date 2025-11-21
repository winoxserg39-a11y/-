
import React, { useState, useRef, ChangeEvent } from 'react';
import { AspectRatio } from '../types';
import { DownloadIcon, UserIcon, UndoIcon, RedoIcon, CopyIcon, PasteIcon, CheckIcon, TrashIcon } from './icons';
import { generateImages, describeImage } from '../services/geminiService';

type ClothingStyle = 'классика' | 'отдых' | 'пляж' | 'повседневная одежда' | 'молодёжный стиль';
type ClothingMode = 'style' | 'custom' | 'upload';
type PortraitPlan = 'крупный план лица' | 'от пояса до головы' | 'от колен до головы' | 'в полный рост';

const clothingStyles: { key: ClothingStyle, name: string }[] = [
    { key: 'классика', name: 'Классика' },
    { key: 'отдых', name: 'Отдых' },
    { key: 'пляж', name: 'Пляж' },
    { key: 'повседневная одежда', name: 'Повседневная' },
    { key: 'молодёжный стиль', name: 'Молодёжный' },
];

const portraitPlans: { key: PortraitPlan, name: string }[] = [
    { key: 'крупный план лица', name: 'Крупный план (голова и плечи)' },
    { key: 'от пояса до головы', name: 'До пояса' },
    { key: 'от колен до головы', name: 'До колен' },
    { key: 'в полный рост', name: 'В полный рост' },
];

const PortraitAdapter: React.FC = () => {
    const [faceImage, setFaceImage] = useState<string | null>(null);
    const [clothingImage, setClothingImage] = useState<string | null>(null);
    
    // Collage History State
    const [collageHistory, setCollageHistory] = useState<string[]>([]);
    const [collageIndex, setCollageIndex] = useState(-1);

    // Portrait History State
    const [portraitHistory, setPortraitHistory] = useState<string[]>([]);
    const [portraitIndex, setPortraitIndex] = useState(-1);
    
    const [clothingMode, setClothingMode] = useState<ClothingMode>('style');
    const [selectedStyle, setSelectedStyle] = useState<ClothingStyle>('классика');
    const [customPrompt, setCustomPrompt] = useState('');
    const [selectedPlan, setSelectedPlan] = useState<PortraitPlan>('от пояса до головы');
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
    const [isFixedMode, setIsFixedMode] = useState(false);

    const [isLoading, setIsLoading] = useState(false);
    const [isDescribing, setIsDescribing] = useState(false);
    const [isCollaging, setIsCollaging] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    // Mobile tab state
    const [mobileTab, setMobileTab] = useState<'settings' | 'result'>('settings');

    const faceInputRef = useRef<HTMLInputElement>(null);
    const clothingInputRef = useRef<HTMLInputElement>(null);

    const currentCollage = collageHistory[collageIndex] || null;
    const currentPortrait = portraitHistory[portraitIndex] || null;

    const detectAspectRatio = (imageUrl: string) => {
        const img = new Image();
        img.onload = () => {
            const ratio = img.width / img.height;
            const ratios: { [key: string]: number } = {
                "1:1": 1,
                "9:16": 9/16,
                "16:9": 16/9,
                "3:4": 3/4,
                "4:3": 4/3
            };
            
            let closest: AspectRatio = '1:1';
            let minDiff = Infinity;
            
            for (const [key, val] of Object.entries(ratios)) {
                const diff = Math.abs(ratio - val);
                if (diff < minDiff) {
                    minDiff = diff;
                    closest = key as AspectRatio;
                }
            }
            setAspectRatio(closest);
        };
        img.src = imageUrl;
    };

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>, setImage: (s: string | null) => void, shouldDetectRatio: boolean = false) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                const result = reader.result as string;
                setImage(result);
                if (shouldDetectRatio) {
                    detectAspectRatio(result);
                }
            };
            reader.readAsDataURL(file);
        }
    };

    const handleDescribeClothing = async () => {
        if (!clothingImage && !currentCollage) return;
        setIsDescribing(true);
        setError(null);
        try {
            const sourceImage = currentCollage || clothingImage;
            if (!sourceImage) throw new Error("Нет изображения для анализа");

            const prompt = "Проанализируй изображение и опиши ТОЛЬКО ту одежду, которая отчетливо видна на этом изображении. Не додумывай и не добавляй предметы (обувь, аксессуары), если их нет на фото или они скрыты. Опиши цвет, стиль, материалы. Начни описание строго со слов: 'Персонаж одет в'.";
            const description = await describeImage(sourceImage, prompt);
            setCustomPrompt(description);
            return description;
        } catch (err: any) {
            setError(err.message || 'Не удалось описать одежду.');
            return null;
        } finally {
            setIsDescribing(false);
        }
    };

    const handleGenerateCollage = async () => {
        if (!clothingImage) {
            setError('Сначала загрузите фото одежды.');
            return;
        }
        
        setIsCollaging(true);
        setError(null);
        
        try {
            // If text box is empty, generate description internally for the collage
            let description = customPrompt;
            if (!description) {
                // Auto-describe for internal logic, don't fill UI
                const descPrompt = "Проанализируй изображение и опиши ТОЛЬКО ту одежду, которая отчетливо видна на этом изображении. Не додумывай и не добавляй предметы (обувь, аксессуары), если их нет на фото или они скрыты. Опиши цвет, стиль, материалы. Начни описание строго со слов: 'Персонаж одет в'.";
                description = await describeImage(clothingImage, descPrompt) || "";
                if (!description) throw new Error("Не удалось создать описание для коллажа.");
                // Note: We do NOT setCustomPrompt here, keeping the UI clean
            }

            const collagePrompt = `Create a professional flat lay knolling photography of the clothing items described here: ${description}. The items should be neatly arranged and isolated on a solid green screen background (chroma key green #00b140). High quality, realistic textures, studio lighting, top-down view. Do not include items not mentioned in the description.`;
            
            const images = await generateImages(collagePrompt, 1, '16:9', [clothingImage]);
            if (images && images.length > 0) {
                const newImage = images[0];
                const newHistory = [...collageHistory.slice(0, collageIndex + 1), newImage];
                setCollageHistory(newHistory);
                setCollageIndex(newHistory.length - 1);
            }
        } catch (err: any) {
            setError(err.message || 'Ошибка создания коллажа.');
        } finally {
            setIsCollaging(false);
        }
    };

    const handleUndoCollage = () => {
        if (collageIndex > 0) {
            setCollageIndex(collageIndex - 1);
        }
    };

    const handleRedoCollage = () => {
        if (collageIndex < collageHistory.length - 1) {
            setCollageIndex(collageIndex + 1);
        }
    };

    const handleDeleteCollage = () => {
        if (collageIndex === -1) return;

        const newHistory = collageHistory.filter((_, i) => i !== collageIndex);
        setCollageHistory(newHistory);
        
        if (newHistory.length === 0) {
            setCollageIndex(-1);
        } else if (collageIndex >= newHistory.length) {
            setCollageIndex(newHistory.length - 1);
        }
    };

    const handleGenerate = async () => {
        if (!faceImage) {
            setError('Пожалуйста, загрузите фотографию лица.');
            return;
        }

        // Switch to result tab on mobile
        setMobileTab('result');
        
        setIsLoading(true);
        setError(null);

        try {
            let clothingDescription = '';
            if (clothingMode === 'style') {
                clothingDescription = `Персонаж одет в стиле ${selectedStyle}`;
            } else if (clothingMode === 'custom') {
                clothingDescription = customPrompt || 'Персонаж одет в повседневную одежду';
            } else if (clothingMode === 'upload') {
                if (customPrompt) {
                    clothingDescription = customPrompt;
                } else {
                    // Implicit analysis logic:
                    const sourceImage = currentCollage || clothingImage;
                    
                    if (sourceImage) {
                        const descPrompt = "Проанализируй изображение и опиши ТОЛЬКО ту одежду, которая отчетливо видна на этом изображении. Не додумывай и не добавляй предметы (обувь, аксессуары), если их нет на фото или они скрыты. Опиши цвет, стиль, материалы. Начни описание строго со слов: 'Персонаж одет в'.";
                        try {
                            const implicitDescription = await describeImage(sourceImage, descPrompt);
                            if (implicitDescription) {
                                clothingDescription = implicitDescription;
                            } else {
                                clothingDescription = 'Персонаж одет в повседневную одежду';
                            }
                        } catch (e) {
                            console.warn("Implicit description failed", e);
                            clothingDescription = 'Персонаж одет в стильную одежду';
                        }
                    } else {
                        clothingDescription = 'Персонаж одет в повседневную одежду';
                    }
                }
            }

            let fullPrompt = '';
            if (isFixedMode) {
                // Strict Fixed Mode Prompt
                fullPrompt = `EDIT the input image.
                Task: Replace the person's clothing with: ${clothingDescription}.
                
                STRICT CONSTRAINTS:
                1. COMPOSITION: Keep the exact framing, zoom, and aspect ratio of the original image.
                2. BACKGROUND: The background must remain 100% unchanged.
                3. SUBJECT: Keep the person's face, hair, pose, and body shape EXACTLY the same.
                4. LIGHTING: Match the original scene's lighting and shadows.
                
                Output only the edited image.`;
            } else {
                // Normal Mode: Generative portrait based on face ID
                fullPrompt = `Фотореалистичный портрет человека. ${clothingDescription}. 
                План съемки: ${selectedPlan}. Сохрани черты лица человека с исходного изображения. Освещение профессиональное студийное.`;
            }
            
            // We pass the face image. We do not pass the clothes image to generateImages
            // because we used it to generate the prompt description above.
            const images = await generateImages(fullPrompt, 1, aspectRatio, [faceImage]);
            
            if (images.length > 0) {
                const newHistory = [...portraitHistory.slice(0, portraitIndex + 1), images[0]];
                setPortraitHistory(newHistory);
                setPortraitIndex(newHistory.length - 1);
            }

        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Ошибка генерации.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleUndoPortrait = () => {
        if (portraitIndex > 0) {
            setPortraitIndex(portraitIndex - 1);
        }
    };

    const handleRedoPortrait = () => {
        if (portraitIndex < portraitHistory.length - 1) {
            setPortraitIndex(portraitIndex + 1);
        }
    };

    const handleDownload = (image: string, prefix: string = 'image') => {
        const link = document.createElement('a');
        link.href = image;
        link.download = `${prefix}_${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleCopy = async () => {
        if (!customPrompt) return;
        try {
            await navigator.clipboard.writeText(customPrompt);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error("Failed to copy", err);
        }
    };

    const handlePaste = async () => {
        try {
            const text = await navigator.clipboard.readText();
            setCustomPrompt(prev => prev + (prev ? ' ' : '') + text);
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
                    className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'settings' ? 'text-purple-400 border-b-2 border-purple-400' : 'text-slate-400'}`}
                >
                    Настройки
                </button>
                <button 
                    onClick={() => setMobileTab('result')}
                     className={`flex-1 py-3 text-sm font-medium ${mobileTab === 'result' ? 'text-purple-400 border-b-2 border-purple-400' : 'text-slate-400'} flex justify-center items-center`}
                >
                    Результат
                    {portraitHistory.length > 0 && <span className="ml-2 w-1.5 h-1.5 bg-purple-500 rounded-full inline-block"></span>}
                </button>
            </div>

            <aside className={`w-full md:w-1/3 lg:w-1/4 p-6 bg-slate-800 flex-col space-y-6 overflow-y-auto border-r border-slate-700 ${mobileTab === 'settings' ? 'flex' : 'hidden md:flex'}`}>
                <h2 className="text-2xl font-bold">Настройки портрета</h2>

                {/* Face Upload */}
                <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Фото лица</label>
                    <div 
                        onClick={() => faceInputRef.current?.click()}
                        className={`border-2 border-dashed border-slate-600 rounded-lg hover:bg-slate-700 cursor-pointer transition-colors overflow-hidden relative ${faceImage ? 'p-0' : 'p-4 flex flex-col items-center justify-center h-40'}`}
                    >
                        {faceImage ? (
                            <img src={faceImage} alt="Face" className="w-full h-auto block" />
                        ) : (
                            <div className="text-center text-slate-400">
                                <UserIcon className="w-8 h-8 mx-auto mb-2" />
                                <span className="text-sm">Нажмите для загрузки</span>
                            </div>
                        )}
                        <input 
                            ref={faceInputRef} 
                            type="file" 
                            accept="image/*" 
                            onChange={(e) => handleFileChange(e, setFaceImage, true)} 
                            className="hidden" 
                        />
                    </div>

                    {/* Fixed Mode Toggle */}
                    <div className="bg-slate-700/50 p-3 rounded-lg mt-3 border border-slate-600">
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-slate-200">Фиксированный режим</span>
                            <button
                                onClick={() => setIsFixedMode(!isFixedMode)}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 focus:ring-offset-slate-800 ${isFixedMode ? 'bg-purple-600' : 'bg-slate-600'}`}
                                aria-pressed={isFixedMode}
                                aria-label="Toggle fixed mode"
                            >
                                <span className={`${isFixedMode ? 'translate-x-6' : 'translate-x-1'} inline-block h-4 w-4 transform rounded-full bg-white transition-transform`}/>
                            </button>
                        </div>
                        <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                            Строгий режим редактирования. Сохраняет позу, фон и ракурс. Меняется ТОЛЬКО одежда.
                        </p>
                    </div>
                </div>

                {/* Plan Selection */}
                <div className={isFixedMode ? 'opacity-50 pointer-events-none grayscale transition-opacity' : 'transition-opacity'}>
                    <label className="block text-sm font-medium text-slate-300 mb-2">План съемки</label>
                    <select 
                        value={selectedPlan} 
                        onChange={(e) => setSelectedPlan(e.target.value as PortraitPlan)}
                        className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                        disabled={isFixedMode}
                    >
                        {portraitPlans.map(p => (
                            <option key={p.key} value={p.key}>{p.name}</option>
                        ))}
                    </select>
                </div>

                 {/* Aspect Ratio Selection */}
                 <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Соотношение сторон</label>
                    <select
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                        className="w-full p-3 bg-slate-700 border border-slate-600 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                    >
                        {aspectRatios.map((ratio) => (
                        <option key={ratio} value={ratio}>
                            {ratio === "1:1" ? "Квадрат (1:1)" : ratio === "9:16" ? "Портрет (9:16)" : ratio === "16:9" ? "Ландшафт (16:9)" : ratio === "3:4" ? "Портрет (3:4)" : "Ландшафт (4:3)"}
                        </option>
                        ))}
                    </select>
                    {isFixedMode && (
                         <p className="text-xs text-amber-400/80 mt-1">
                            В фиксированном режиме рекомендуется использовать формат оригинала.
                         </p>
                    )}
                </div>

                {/* Clothing Mode */}
                <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Одежда</label>
                    <div className="flex bg-slate-700 rounded-lg p-1 mb-4">
                        <button 
                            onClick={() => setClothingMode('style')}
                            className={`flex-1 py-1 text-sm rounded-md transition-all ${clothingMode === 'style' ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                        >
                            Стиль
                        </button>
                        <button 
                            onClick={() => setClothingMode('custom')}
                            className={`flex-1 py-1 text-sm rounded-md transition-all ${clothingMode === 'custom' ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                        >
                            Свой
                        </button>
                        <button 
                            onClick={() => setClothingMode('upload')}
                            className={`flex-1 py-1 text-sm rounded-md transition-all ${clothingMode === 'upload' ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                        >
                            Фото
                        </button>
                    </div>

                    {clothingMode === 'style' && (
                        <div className="grid grid-cols-2 gap-2">
                            {clothingStyles.map(style => (
                                <button
                                    key={style.key}
                                    onClick={() => setSelectedStyle(style.key)}
                                    className={`p-2 text-xs rounded border ${selectedStyle === style.key ? 'border-purple-500 bg-purple-500/20 text-white' : 'border-slate-600 text-slate-400 hover:border-slate-500'}`}
                                >
                                    {style.name}
                                </button>
                            ))}
                        </div>
                    )}

                    {clothingMode === 'custom' && (
                         <div className="relative">
                            <textarea
                                value={customPrompt}
                                onChange={(e) => setCustomPrompt(e.target.value)}
                                placeholder="Опишите одежду, например: красный пиджак и белая рубашка..."
                                className="w-full p-3 pb-10 bg-slate-700 border border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                                rows={3}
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
                    )}

                    {clothingMode === 'upload' && (
                        <div className="space-y-3">
                            <div 
                                onClick={() => clothingInputRef.current?.click()}
                                className={`border-2 border-dashed border-slate-600 rounded-lg hover:bg-slate-700 cursor-pointer transition-colors overflow-hidden relative ${clothingImage ? 'p-0' : 'p-4 flex flex-col items-center justify-center h-32'}`}
                            >
                                {clothingImage ? (
                                    <img src={clothingImage} alt="Clothing" className="w-full h-auto block" />
                                ) : (
                                    <span className="text-xs text-slate-400 text-center">Загрузите фото одежды</span>
                                )}
                                <input 
                                    ref={clothingInputRef} 
                                    type="file" 
                                    accept="image/*" 
                                    onChange={(e) => handleFileChange(e, setClothingImage)} 
                                    className="hidden" 
                                />
                            </div>
                            
                            <div className="flex space-x-2">
                                <button
                                    onClick={handleDescribeClothing}
                                    disabled={(!clothingImage && !currentCollage) || isDescribing || isCollaging}
                                    className="flex-1 py-2 text-xs bg-slate-700 hover:bg-slate-600 rounded border border-slate-600 text-slate-200 disabled:opacity-50 whitespace-nowrap"
                                >
                                    {isDescribing ? 'Анализ...' : 'Описать одежду'}
                                </button>
                                <button
                                    onClick={handleGenerateCollage}
                                    disabled={!clothingImage || isDescribing || isCollaging}
                                    className="flex-1 py-2 text-xs bg-green-900/40 hover:bg-green-900/60 rounded border border-green-700/50 text-green-200 disabled:opacity-50 whitespace-nowrap"
                                >
                                    {isCollaging ? 'Генерация...' : 'Коллаж с одеждой'}
                                </button>
                            </div>

                            {currentCollage && (
                                <div className="relative rounded-lg overflow-hidden border border-slate-600 bg-black/20 group">
                                     <img src={currentCollage} alt="Clothing Collage" className="w-full h-auto" />
                                     
                                     {/* Top Actions */}
                                     <div className="absolute top-2 left-2">
                                        <button 
                                            onClick={handleDeleteCollage}
                                            className="p-2 bg-red-600/80 rounded-full hover:bg-red-600 text-white transition-colors shadow-sm border border-red-400/50"
                                            title="Удалить изображение"
                                        >
                                            <TrashIcon className="w-4 h-4" />
                                        </button>
                                     </div>

                                     <div className="absolute top-2 right-2">
                                        <button 
                                            onClick={() => handleDownload(currentCollage, 'collage')}
                                            className="p-2 bg-black/50 rounded-full hover:bg-black/70 text-white transition-colors backdrop-blur-sm"
                                            title="Скачать коллаж"
                                        >
                                            <DownloadIcon className="w-4 h-4" />
                                        </button>
                                     </div>

                                     {/* Bottom Navigation */}
                                     {collageHistory.length > 1 && (
                                        <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 flex space-x-2 bg-black/60 backdrop-blur-md rounded-full px-3 py-1.5 shadow-lg border border-white/10">
                                            <button
                                                onClick={handleUndoCollage}
                                                disabled={collageIndex <= 0}
                                                className="p-1 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                                                title="Назад"
                                            >
                                                <UndoIcon className="w-5 h-5" />
                                            </button>
                                            <span className="text-xs text-white/90 flex items-center font-medium min-w-[30px] justify-center select-none">
                                                {collageIndex + 1} / {collageHistory.length}
                                            </span>
                                            <button
                                                onClick={handleRedoCollage}
                                                disabled={collageIndex >= collageHistory.length - 1}
                                                className="p-1 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                                                title="Вперед"
                                            >
                                                <RedoIcon className="w-5 h-5" />
                                            </button>
                                        </div>
                                     )}
                                </div>
                            )}

                            <div className="relative">
                                <textarea
                                    value={customPrompt}
                                    onChange={(e) => setCustomPrompt(e.target.value)}
                                    placeholder="Здесь появится описание..."
                                    className="w-full p-2 pb-10 bg-slate-700 border border-slate-600 rounded text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none"
                                    rows={3}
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
                        </div>
                    )}
                </div>

                <button
                    onClick={handleGenerate}
                    disabled={isLoading}
                    className="w-full py-3 px-4 bg-purple-600 rounded-lg font-semibold hover:bg-purple-700 disabled:bg-slate-600 disabled:cursor-not-allowed transition-colors duration-300 mt-auto"
                >
                    {isLoading ? 'Обработка...' : 'Создать портрет'}
                </button>
                
                {error && <p className="text-red-400 text-xs mt-2 bg-red-900/20 p-2 rounded border border-red-900/50">{error}</p>}
            </aside>

            <main className={`flex-1 p-6 flex-col h-full overflow-hidden bg-slate-900 ${mobileTab === 'result' ? 'flex' : 'hidden md:flex'}`}>
                 <h2 className="text-xl font-semibold mb-4 shrink-0">Результат</h2>
                 <div className="flex-1 flex items-center justify-center bg-slate-800/50 rounded-lg border-2 border-dashed border-slate-700 overflow-hidden">
                    {isLoading ? (
                        <div className="flex flex-col items-center text-purple-400 animate-pulse">
                            <UserIcon className="w-16 h-16 mb-4" />
                            <p>Генерация нового образа...</p>
                        </div>
                    ) : currentPortrait ? (
                        <div className="relative w-full h-full flex items-center justify-center p-4 group">
                            <img 
                                src={currentPortrait} 
                                alt="Generated Portrait" 
                                className="max-w-full max-h-full rounded-lg shadow-2xl object-contain"
                            />
                            <button
                                onClick={() => handleDownload(currentPortrait, 'portrait')}
                                className="absolute top-4 right-4 p-3 bg-black/50 hover:bg-black/70 backdrop-blur rounded-full text-white shadow-lg transition-transform hover:scale-105"
                                title="Скачать"
                            >
                                <DownloadIcon className="w-6 h-6" />
                            </button>

                             {/* Undo/Redo Controls for Portrait */}
                             {portraitHistory.length > 1 && (
                                <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 flex space-x-4 bg-slate-800/90 backdrop-blur rounded-full px-4 py-2 shadow-xl border border-slate-600">
                                    <button
                                        onClick={handleUndoPortrait}
                                        disabled={portraitIndex <= 0}
                                        className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                                        title="Назад"
                                    >
                                        <UndoIcon className="w-6 h-6" />
                                    </button>
                                    <span className="text-sm text-white/90 flex items-center font-medium min-w-[40px] justify-center select-none">
                                        {portraitIndex + 1} / {portraitHistory.length}
                                    </span>
                                    <button
                                        onClick={handleRedoPortrait}
                                        disabled={portraitIndex >= portraitHistory.length - 1}
                                        className="p-2 rounded-full hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white transition-colors"
                                        title="Вперед"
                                    >
                                        <RedoIcon className="w-6 h-6" />
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="text-center text-slate-500">
                            <p className="mb-2">Загрузите фото лица и выберите одежду.</p>
                            <p className="text-sm text-slate-600">Вы можете загрузить фото одежды и сразу нажать "Создать портрет"</p>
                        </div>
                    )}
                 </div>
            </main>
        </div>
    );
};

export default PortraitAdapter;
