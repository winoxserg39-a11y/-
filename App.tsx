
import React, { useState } from 'react';
import ImageGenerator from './components/ImageGenerator';
import PortraitAdapter from './components/PortraitAdapter';
import PhotoUpscaler from './components/PhotoUpscaler';
import ImageMixer from './components/ImageMixer';
import VideoCreator from './components/VideoCreator';
import { ImageIcon, UserIcon, SparklesIcon, PuzzleIcon, VideoCameraIcon } from './components/icons';

type View = 'imageGenerator' | 'portraitAdapter' | 'photoUpscaler' | 'imageMixer' | 'videoCreator';

const App: React.FC = () => {
  const [view, setView] = useState<View>('imageGenerator');

  return (
    <div className="flex flex-col h-screen bg-slate-900 text-white">
      <header className="bg-slate-800 border-b border-slate-700 p-2 shadow-md z-10 flex items-center shrink-0">
        <div className="flex space-x-2 mx-4 overflow-x-auto no-scrollbar w-full">
            <button
              onClick={() => setView('imageGenerator')}
              className={`flex items-center px-6 py-2 rounded-md transition-all duration-200 whitespace-nowrap ${
                view === 'imageGenerator'
                  ? 'bg-slate-700 text-cyan-400 shadow-sm ring-1 ring-slate-600'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
              }`}
            >
              <ImageIcon className="w-5 h-5 mr-2" />
              <span className="font-medium">Генерация изображений</span>
            </button>
            <button
              onClick={() => setView('portraitAdapter')}
              className={`flex items-center px-6 py-2 rounded-md transition-all duration-200 whitespace-nowrap ${
                view === 'portraitAdapter'
                  ? 'bg-slate-700 text-purple-400 shadow-sm ring-1 ring-slate-600'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
              }`}
            >
              <UserIcon className="w-5 h-5 mr-2" />
              <span className="font-medium">Портретный адаптер</span>
            </button>
            <button
              onClick={() => setView('photoUpscaler')}
              className={`flex items-center px-6 py-2 rounded-md transition-all duration-200 whitespace-nowrap ${
                view === 'photoUpscaler'
                  ? 'bg-slate-700 text-emerald-400 shadow-sm ring-1 ring-slate-600'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
              }`}
            >
              <SparklesIcon className="w-5 h-5 mr-2" />
              <span className="font-medium">Фото Улучшайзер</span>
            </button>
            <button
              onClick={() => setView('imageMixer')}
              className={`flex items-center px-6 py-2 rounded-md transition-all duration-200 whitespace-nowrap ${
                view === 'imageMixer'
                  ? 'bg-slate-700 text-orange-400 shadow-sm ring-1 ring-slate-600'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
              }`}
            >
              <PuzzleIcon className="w-5 h-5 mr-2" />
              <span className="font-medium">Микшер</span>
            </button>
            <button
              onClick={() => setView('videoCreator')}
              className={`flex items-center px-6 py-2 rounded-md transition-all duration-200 whitespace-nowrap ${
                view === 'videoCreator'
                  ? 'bg-slate-700 text-red-400 shadow-sm ring-1 ring-slate-600'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
              }`}
            >
              <VideoCameraIcon className="w-5 h-5 mr-2" />
              <span className="font-medium">Видео (Veo)</span>
            </button>
        </div>
      </header>
      <main className="flex-1 overflow-hidden relative">
        <div className={`w-full h-full ${view === 'imageGenerator' ? 'block' : 'hidden'}`}>
            <ImageGenerator />
        </div>
        <div className={`w-full h-full ${view === 'portraitAdapter' ? 'block' : 'hidden'}`}>
            <PortraitAdapter />
        </div>
        <div className={`w-full h-full ${view === 'photoUpscaler' ? 'block' : 'hidden'}`}>
            <PhotoUpscaler />
        </div>
        <div className={`w-full h-full ${view === 'imageMixer' ? 'block' : 'hidden'}`}>
            <ImageMixer />
        </div>
        <div className={`w-full h-full ${view === 'videoCreator' ? 'block' : 'hidden'}`}>
            <VideoCreator />
        </div>
      </main>
    </div>
  );
};

export default App;
