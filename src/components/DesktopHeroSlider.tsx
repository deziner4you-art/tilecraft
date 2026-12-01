import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTileContext } from './../context/TileContext';
import { resolveMediaUrl } from '../utils/media';

export default function DesktopHeroSlider() {
  const { banners } = useTileContext();
  const [currentSlide, setCurrentSlide] = useState(0);

  useEffect(() => {
    if (banners.length === 0) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [banners.length]);

  const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % banners.length);
  const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + banners.length) % banners.length);

  if (banners.length === 0) return null;

  return (
    <div className="hidden md:block relative w-full h-[300px] lg:h-[400px] shadow-2xl">
      <AnimatePresence mode="wait">
        <motion.div
          key={currentSlide}
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          className="absolute inset-0"
        >
          <div className="absolute inset-0 bg-black/40 z-10" />
          <img 
            src={resolveMediaUrl(banners[currentSlide].image)} 
            alt={banners[currentSlide].title}
            className="w-full h-full object-cover"
          />
          
          {/* Inner constraint container */}
          <div className="absolute inset-0 z-20 mx-auto max-w-7xl w-full px-4 sm:px-6 flex flex-col justify-center">
            <motion.h2 
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="text-4xl lg:text-5xl font-extrabold text-white mb-4 drop-shadow-lg px-8 lg:px-12"
            >
              {banners[currentSlide].title}
            </motion.h2>
            <motion.p 
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-xl text-white/90 font-medium drop-shadow-md px-8 lg:px-12"
            >
              {banners[currentSlide].subtitle}
            </motion.p>
          </div>
        </motion.div>
      </AnimatePresence>

      <div className="absolute inset-0 z-30 pointer-events-none">
        <div className="mx-auto max-w-7xl w-full h-full relative px-4 sm:px-6">
          <button 
            onClick={prevSlide}
            className="pointer-events-auto absolute left-4 sm:left-6 top-1/2 -translate-y-1/2 p-2 bg-white/20 hover:bg-white/40 backdrop-blur-md rounded-full text-white transition-all shadow-md"
          >
            <ChevronLeft size={24} />
          </button>
          <button 
            onClick={nextSlide}
            className="pointer-events-auto absolute right-4 sm:right-6 top-1/2 -translate-y-1/2 p-2 bg-white/20 hover:bg-white/40 backdrop-blur-md rounded-full text-white transition-all shadow-md"
          >
            <ChevronRight size={24} />
          </button>
          
          <div className="pointer-events-auto absolute bottom-4 left-0 right-0 flex justify-center gap-2">
            {banners.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentSlide(idx)}
                className={`w-2.5 h-2.5 rounded-full transition-all ${currentSlide === idx ? 'bg-white scale-125' : 'bg-white/50 hover:bg-white/80'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
