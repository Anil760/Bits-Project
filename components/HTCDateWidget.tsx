
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../hooks/useI18n';
import { getCurrentLocation } from '../services/locationService';

/**
 * HTCDateWidget.updated.tsx — Option A (Full HTC Sense Weather Engine)
 * - Dynamic sky backgrounds (time of day)
 * - Weather overlays: rain, thunder, snow, fog, clouds
 * - Day/Night icon switching
 * - Accurate WMO -> icon mapping
 * - Lightweight CSS/SVG animations (no external libs)
 * - SessionStorage caching (15 mins)
 * - High Contrast Text Mode
 */

interface HTCDateWidgetProps {
  date: string; // YYYY-MM-DD
  onDateChange: (date: string) => void;
  shift?: 'Morning' | 'Evening';
  onShiftChange?: (shift: 'Morning' | 'Evening') => void;
  totalMilk?: number;
  compact?: boolean;
}

interface WeatherData {
  temp: number;
  code: number;
  city: string;
  desc: string;
  timestamp?: number;
}

const WEATHER_CACHE_KEY = 'dairy_weather_cache';
const CACHE_DURATION = 15 * 60 * 1000; // 15 minutes

// ----------------- Styles & Animations -----------------
const widgetStyles = `
@keyframes float { 0% { transform: translateY(0px); } 50% { transform: translateY(-6px); } 100% { transform: translateY(0px); } }
.animate-float { animation: float 6s ease-in-out infinite; }

@keyframes rainFall { 0% { transform: translateY(-20px) skewX(-10deg); opacity: 0 } 30% { opacity: 0.6 } 100% { transform: translateY(120px) skewX(-10deg); opacity: 0 } }
.rain-drop { animation: rainFall 1.1s linear infinite; }
@keyframes cloudMove { 0% { transform: translateX(-10%) } 100% { transform: translateX(10%) } }
.cloud { animation: cloudMove 40s linear infinite; }
@keyframes snowFall { 0% { transform: translateY(-10px) rotate(0deg); } 100% { transform: translateY(120px) rotate(360deg); } }
.snow-flake { animation: snowFall 6s linear infinite; }
@keyframes lightning { 0% { opacity: 0 } 45% { opacity: 0 } 50% { opacity: 1 } 55% { opacity: 0 } 100% { opacity: 0 } }
.lightning { animation: lightning 3s ease-in-out infinite; }

.perspective-1000 { perspective: 1000px; }
@keyframes flip-bottom { 0% { transform: rotateX(90deg); } 100% { transform: rotateX(0deg); } }
.flip-card-enter { animation: flip-bottom 0.6s cubic-bezier(0.2,0.8,0.2,1.2); }

/* Darkened Glass Panel for Better Contrast */
.glass-panel {
  background: linear-gradient(to bottom, rgba(15, 23, 42, 0.4), rgba(15, 23, 42, 0.2));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-left: 1px solid rgba(255,255,255,0.15);
  box-shadow: inset 10px 0 20px -10px rgba(0,0,0,0.3);
}

.weather-icon-shadow { filter: drop-shadow(0px 4px 6px rgba(0,0,0,0.5)); }
.text-shadow-md { text-shadow: 0 2px 4px rgba(0,0,0,0.6); }
.text-shadow-sm { text-shadow: 0 1px 2px rgba(0,0,0,0.5); }

.date-input-full-trigger::-webkit-calendar-picker-indicator { position: absolute; top: 0; left: 0; width: 100%; height: 100%; opacity: 0; margin: 0; padding: 0; cursor: pointer; }
`;

// ----------------- SVG Icons -----------------
const SunIcon = ({ size = 64, className = '' }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className}>
    <defs>
      <radialGradient id="grad-sun" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFD54F" />
        <stop offset="100%" stopColor="#FF9800" />
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="14" fill="url(#grad-sun)" />
    <g stroke="#FFB300" strokeWidth="2.5" strokeLinecap="round" transform="scale(0.9) translate(3,3)">
      <line x1="32" y1="2" x2="32" y2="10" />
      <line x1="32" y1="54" x2="32" y2="62" />
      <line x1="2" y1="32" x2="10" y2="32" />
      <line x1="54" y1="32" x2="62" y2="32" />
      <line x1="12" y1="12" x2="18" y2="18" />
      <line x1="46" y1="46" x2="52" y2="52" />
      <line x1="12" y1="52" x2="18" y2="46" />
      <line x1="46" y1="18" x2="52" y2="12" />
    </g>
  </svg>
);

const MoonIcon = ({ size = 64, className = '' }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className}>
    <defs>
      <linearGradient id="grad-moon" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFF9C4" />
        <stop offset="100%" stopColor="#FFE082" />
      </linearGradient>
    </defs>
    <path d="M40,12c-10,0-18,8-18,18c0,10,8,18,18,18c6.6,0,12.4-3.7,15.1-9.1C47.4,39.8,40,12,40,12z" fill="url(#grad-moon)" />
  </svg>
);

const CloudIcon = ({ size = 64, className = '' }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className}>
    <defs>
      <linearGradient id="grad-cloud-2" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#CFD8DC" />
      </linearGradient>
    </defs>
    <path d="M48,44H18c-6,0-10-4.8-10-10.2c0-5.3,4.2-9.6,9.5-10.1C18.3,17.6,23.8,13,30,13c5.8,0,11,3.9,12.6,9.6C47,24.6,52,29.6,52,35.6C52,40.9,49.2,44,48,44z" fill="url(#grad-cloud-2)" />
  </svg>
);

const SunCloudIcon = ({ size = 64, className = '' }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className}>
    <defs>
      <radialGradient id="grad-sun-sm-2" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFD54F" />
        <stop offset="100%" stopColor="#FF9800" />
      </radialGradient>
      <linearGradient id="grad-cloud-sm-2" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#CFD8DC" />
      </linearGradient>
    </defs>
    <circle cx="42" cy="22" r="10" fill="url(#grad-sun-sm-2)" />
    <path d="M44,46H20c-4.6,0-8-3.8-8-8.5c0-4.4,3.3-7.9,7.5-8.3c0.9-4.8,4.9-8.2,9.7-8.2c4.5,0,8.4,2.9,9.6,7.1C43,29.5,46,33.1,46,37.6C46,42.2,44,46,44,46z" fill="url(#grad-cloud-sm-2)" transform="translate(0,0)"/>
  </svg>
);

const RainIcon = ({ size = 64, className = '' }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className}>
    <defs>
      <linearGradient id="grad-rain" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#ECEFF1" />
        <stop offset="100%" stopColor="#90A4AE" />
      </linearGradient>
    </defs>
    <path d="M46,38H18c-5.5,0-10-4.5-10-10c0-5.2,4-9.4,9.1-9.9C18.2,11.8,23.5,7.3,29.7,7.3c5.7,0,10.7,3.8,12.3,9.3C48.1,18.2,52,23.1,52,28.8C52,34.5,47.5,38,46,38z" fill="url(#grad-rain)" />
    <g stroke="#4FC3F7" strokeWidth="2.5" strokeLinecap="round">
      <line x1="24" y1="44" x2="21" y2="54" />
      <line x1="32" y1="44" x2="29" y2="54" />
      <line x1="40" y1="44" x2="37" y2="54" />
    </g>
  </svg>
);

const ThunderIcon = ({ size = 64, className = '' }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className}>
    <defs>
      <linearGradient id="grad-thunder-2" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#78909C" />
        <stop offset="100%" stopColor="#455A64" />
      </linearGradient>
    </defs>
    <path d="M46,38H18c-5.5,0-10-4.5-10-10c0-5.2,4-9.4,9.1-9.9C18.2,11.8,23.5,7.3,29.7,7.3c5.7,0,10.7,3.8,12.3,9.3C48.1,18.2,52,23.1,52,28.8C52,34.5,47.5,38,46,38z" fill="url(#grad-thunder-2)" />
    <path d="M30,36 L24,48 H32 L28,60 L40,44 H30 Z" fill="#FFD54F" stroke="#FF8A65" strokeWidth="1.8" strokeLinejoin="round"/>
  </svg>
);

const SnowIcon = ({ size = 64, className = '' }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} className={className}>
    <defs>
      <linearGradient id="grad-snow-2" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#E3F2FD" />
        <stop offset="100%" stopColor="#90CAF9" />
      </linearGradient>
    </defs>
    <path d="M46,38H18c-5.5,0-10-4.5-10-10c0-5.2,4-9.4,9.1-9.9C18.2,11.8,23.5,7.3,29.7,7.3c5.7,0,10.7,3.8,12.3,9.3C48.1,18.2,52,23.1,52,28.8C52,34.5,47.5,38,46,38z" fill="url(#grad-snow-2)" />
    <g fill="#FFFFFF">
      <circle cx="24" cy="48" r="2.2" />
      <circle cx="32" cy="52" r="2.2" />
      <circle cx="40" cy="48" r="2.2" />
    </g>
  </svg>
);

// ----------------- Animated Overlay Layers -----------------
const RainLayer = ({ intensity = 1 }: { intensity?: number }) => {
  const drops = useMemo(() => Array.from({ length: Math.round(8 * intensity) }), [intensity]);
  return (
    <svg className="absolute inset-0 pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
      <g transform="translate(0, -10) scale(1)">
        {drops.map((_, i) => (
          <line
            key={i}
            x1={(i * 12) % 100}
            y1={10 - (i % 3) * 6}
            x2={(i * 12) % 100 - 2}
            y2={26}
            stroke="#A7F3D0"
            strokeWidth={0.9}
            strokeLinecap="round"
            className="rain-drop"
            style={{ animationDelay: `${(i % 6) * 0.12}s` }}
          />
        ))}
      </g>
    </svg>
  );
};

const CloudLayer = ({ opacity = 0.5 }: { opacity?: number }) => (
  <svg className="absolute inset-0 pointer-events-none cloud" viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="cloudLayerGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity={opacity} />
        <stop offset="100%" stopColor="#B0BEC5" stopOpacity={opacity * 0.5} />
      </linearGradient>
    </defs>
    <ellipse cx="50" cy="35" rx="45" ry="20" fill="url(#cloudLayerGrad)" />
    <ellipse cx="120" cy="30" rx="35" ry="18" fill="url(#cloudLayerGrad)" />
    <ellipse cx="170" cy="40" rx="30" ry="16" fill="url(#cloudLayerGrad)" />
  </svg>
);

const SnowLayer = ({ count = 8 }: { count?: number }) => (
  <svg className="absolute inset-0 pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
    {Array.from({ length: count }).map((_, i) => (
      <text key={i} x={`${(i * 13) % 100}%`} y={`${(i * 7) % 100}%`} fontSize={3} fill="#FFF" className="snow-flake" style={{ animationDelay: `${(i % 6) * 0.4}s` }}>
        ❄
      </text>
    ))}
  </svg>
);

const ThunderLayer = () => (
  <svg className="absolute inset-0 pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
    <rect x="0" y="0" width="100%" height="100%" fill="#ffffff" opacity="0" className="lightning" />
  </svg>
);

const FogLayer = ({ strength = 0.18 }: { strength?: number }) => (
  <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: `linear-gradient(rgba(255,255,255,${strength}), rgba(255,255,255,${strength * 0.6}))` }} />
);

// ----------------- Helpers -----------------
const isNightTime = (date = new Date()) => {
  const h = date.getHours();
  return h < 6 || h >= 19;
};

const timeOfDayBucket = (date = new Date()) => {
  const h = date.getHours();
  if (h >= 4 && h < 7) return 'dawn';
  if (h >= 7 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'noon';
  if (h >= 17 && h < 19) return 'evening';
  return 'night';
};

const skyGradientFor = (bucket: string) => {
  switch (bucket) {
    case 'dawn': return 'linear-gradient(180deg,#FFDEE9 0%, #B5FFFC 60%)';
    case 'morning': return 'linear-gradient(180deg,#A3D8FF 0%, #E8F8FF 60%)';
    case 'noon': return 'linear-gradient(180deg,#87CEEB 0%, #B2EBF2 60%)';
    case 'evening': return 'linear-gradient(180deg,#FFB86B 0%, #5B2C6F 60%)';
    case 'night': default: return 'linear-gradient(180deg,#0f172a 0%, #020617 80%)';
  }
};

const weatherOverlayFor = (code: number) => {
  if (code >= 95) return { type: 'thunder', intensity: 1.4 };
  if ((code >= 80 && code <= 82) || (code >= 51 && code <= 67)) return { type: 'rain', intensity: 1.0 };
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return { type: 'snow', intensity: 0.9 };
  if (code === 45 || code === 48) return { type: 'fog', intensity: 0.6 };
  if (code === 2) return { type: 'partly-cloudy', intensity: 0.5 };
  if (code === 3) return { type: 'cloudy', intensity: 0.8 };
  if (code === 0 || code === 1) return { type: 'clear', intensity: 0 };
  return { type: 'clear', intensity: 0 };
};

const WeatherIconRenderer = ({ code, date }: { code: number; date: Date }) => {
  const night = isNightTime(date);
  if (code >= 95) return <ThunderIcon className="weather-icon-shadow" />;
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return <SnowIcon className="weather-icon-shadow" />;
  if ((code >= 80 && code <= 82) || (code >= 51 && code <= 67)) return <RainIcon className="weather-icon-shadow" />;
  if (code === 45 || code === 48) return <CloudIcon className="weather-icon-shadow" />;
  if (code === 2) return night ? <MoonIcon className="weather-icon-shadow" /> : <SunCloudIcon className="weather-icon-shadow" />;
  if (code === 3) return <CloudIcon className="weather-icon-shadow" />;
  if (code === 0 || code === 1) return night ? <MoonIcon className="weather-icon-shadow" /> : <SunIcon className="weather-icon-shadow" />;
  return night ? <MoonIcon className="weather-icon-shadow" /> : <SunIcon className="weather-icon-shadow" />;
};

// ----------------- Main Component -----------------
const HTCDateWidget: React.FC<HTCDateWidgetProps> = ({ date, onDateChange, shift, onShiftChange, totalMilk, compact = false }) => {
  const { t } = useI18n();
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const nowRef = useRef(new Date());
  const dateObj = new Date(date);
  const dayNum = isNaN(dateObj.getDate()) ? new Date().getDate() : dateObj.getDate();
  const monthNum = isNaN(dateObj.getMonth()) ? new Date().getMonth() + 1 : dateObj.getMonth() + 1;

  const isMorning = shift === 'Morning';
  const timeBucket = timeOfDayBucket(nowRef.current);
  const skyGradient = skyGradientFor(timeBucket);

  const loadWeather = async () => {
    try {
      const cached = sessionStorage.getItem(WEATHER_CACHE_KEY);
      if (cached) {
        const parsed: WeatherData = JSON.parse(cached);
        if (parsed.timestamp && Date.now() - parsed.timestamp < CACHE_DURATION) {
          setWeather(parsed);
          return;
        }
      }

      const loc = await getCurrentLocation();
      const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lng}&current_weather=true&timezone=auto`);
      if (!weatherRes.ok) throw new Error('Weather fetch failed');
      const weatherData = await weatherRes.json();

      let city = 'Local';
      try {
        const geoRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${loc.lat}&longitude=${loc.lng}&localityLanguage=en`);
        if (geoRes.ok) {
          const geoData = await geoRes.json();
          city = geoData.locality || geoData.city || city;
        }
      } catch (e) { }

      const newWeather: WeatherData = {
        temp: Math.round(weatherData.current_weather?.temperature ?? 0),
        code: weatherData.current_weather?.weathercode ?? 0,
        city,
        desc: '',
        timestamp: Date.now(),
      };

      sessionStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(newWeather));
      setWeather(newWeather);
    } catch (e) {
      console.warn('Weather load failed', e);
    }
  };

  useEffect(() => {
    loadWeather();
    const interval = setInterval(loadWeather, CACHE_DURATION + 1500);
    return () => clearInterval(interval);
  }, []);

  const toggleShift = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onShiftChange && shift) onShiftChange(shift === 'Morning' ? 'Evening' : 'Morning');
  };

  const weatherOverlay = weather ? weatherOverlayFor(weather.code) : { type: 'clear', intensity: 0 };

  const renderOverlay = () => {
    if (!weather) return null;
    const { type, intensity } = weatherOverlay;
    switch (type) {
      case 'rain': return <RainLayer intensity={Math.max(0.6, intensity)} />;
      case 'thunder': return (<><RainLayer intensity={1.2} /><ThunderLayer /></>);
      case 'cloudy': return <CloudLayer opacity={0.28} />;
      case 'partly-cloudy': return <CloudLayer opacity={0.16} />;
      case 'snow': return <SnowLayer count={10} />;
      case 'fog': return <FogLayer strength={0.12 * intensity} />;
      default: return null;
    }
  };

  const FlipCard = ({ value, label }: { value: number; label: string }) => {
    const valStr = String(value).padStart(2, '0');
    const cardBg = isMorning
      ? 'linear-gradient(180deg, #2b1f1a 0%, #191414 60%)'
      : 'linear-gradient(180deg, #111827 0%, #0b1220 60%)';

    // Always white text for high contrast on dark card backgrounds
    const textColor = '#FFFFFF';

    return (
      <div className="flex flex-col items-center gap-2 group">
        <div className="perspective-1000">
          <div key={value} className="flip-card-enter relative w-28 h-36 rounded-xl shadow-[0_12px_30px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden transition-colors duration-500 border-[1px] border-white/10" style={{ background: cardBg }}>
            <div className="absolute top-0 left-0 right-0 h-[45%] bg-gradient-to-b from-white/15 to-transparent pointer-events-none z-10" />
            <div className="absolute inset-0 flex items-center justify-center z-10">
              <span style={{ color: textColor }} className={`text-7xl font-extrabold tracking-tight drop-shadow-md`}>{valStr}</span>
            </div>
            <div className="absolute top-[50%] left-0 right-0 h-[2px] bg-black/60 z-20" />
            <div className="absolute top-[50%] left-0 right-0 h-[1px] bg-white/10 z-20 mt-[2px]" />
          </div>
        </div>
        <span className="text-[9px] font-bold tracking-[0.3em] text-white/90 uppercase drop-shadow-sm">{label}</span>
      </div>
    );
  };

  return (
    <div className={`relative w-full max-w-xl mx-auto select-none transition-all ${compact ? 'scale-90 mb-0 origin-top' : 'mb-6'}`}>
      <style>{widgetStyles}</style>

      <div style={{ background: skyGradient }} className={`relative rounded-3xl shadow-2xl overflow-hidden border border-white/8 h-56 flex transition-colors duration-700`}>
        {renderOverlay()}

        <div className="absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-b from-white/8 to-transparent pointer-events-none z-10" />

        <div className="relative w-[60%] h-full flex flex-col justify-center items-center z-20 cursor-pointer active:scale-95 transition-transform" title="Tap to Change Date">
          <input
            type="date"
            value={date}
            max={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}
            onChange={(e) => e.target.value && onDateChange(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-50 date-input-full-trigger"
          />
          <div className="flex items-center justify-center gap-3 pointer-events-none">
            <FlipCard value={dayNum} label="DAY" />
            <FlipCard value={monthNum} label="MONTH" />
          </div>
        </div>

        <div className="relative w-[40%] h-full flex flex-col z-10 glass-panel">
          <div className="flex-1 flex flex-col items-center justify-center p-2 relative border-b border-white/10">
            <div className="animate-float mb-1">
              {weather ? <WeatherIconRenderer code={weather.code} date={nowRef.current} /> : <SunIcon className="weather-icon-shadow" />}
            </div>
            <div className="text-white text-4xl font-extralight leading-none tracking-tighter drop-shadow-md text-shadow-md">
              {weather ? `${weather.temp}°` : '--'}
            </div>
            <div className="text-[10px] text-white/90 font-bold uppercase mt-1 truncate max-w-[120px] tracking-widest drop-shadow-sm text-shadow-sm">
              {weather?.city || 'LOCAL'}
            </div>
          </div>

          <div className="h-[40%] bg-black/40 flex flex-col justify-center items-center space-y-3 p-3 backdrop-blur-sm">
            <button
              onClick={toggleShift}
              className={`w-full max-w-[120px] flex items-center justify-between px-3 py-1.5 rounded-full cursor-pointer transition-all border shadow-lg active:scale-95 ${isMorning ? 'bg-amber-900/60 border-amber-500/40' : 'bg-slate-800/60 border-slate-500/30'}`}
            >
              <span className={`text-[10px] font-bold uppercase tracking-widest text-white drop-shadow-sm`}>{isMorning ? 'AM' : 'PM'}</span>
              <div className={`w-2 h-2 rounded-full ${isMorning ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]' : 'bg-blue-400 shadow-[0_0_8px_#60a5fa]'}`}></div>
            </button>

            {totalMilk !== undefined && (
              <div className="text-center">
                <div className="text-white text-lg font-bold leading-none drop-shadow-md text-shadow-sm">
                  {totalMilk.toFixed(0)}<span className="text-xs font-medium text-white/80 ml-0.5">L</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default HTCDateWidget;
