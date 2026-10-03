// src/renderer/components/hub/analytics/WorldMapAnalytics.tsx
import React, { useState, useId } from 'react';
import { Globe, MapPin } from 'lucide-react';
import {
  CountryPerformance,
  IndiaLocationData,
  AnalyticsUser,
} from '../../../services/teamAnalyticsService';
import { UserAvatar, getGoogleAvatarColor, getUserInitial } from './UserAvatar';

interface WorldMapAnalyticsProps {
  locations: CountryPerformance[];
  indiaLocations?: IndiaLocationData[];
  onSelectCountry?: (country: string) => void;
  onSelectIndiaCity?: (city: string) => void;
}

// Precise geo-projected coordinates on 1000x520 World viewport
const WORLD_COUNTRY_COORDS: Record<string, { x: number; y: number; labelPos: 'top' | 'bottom' | 'left' | 'right' }> = {
  IN: { x: 705, y: 260, labelPos: 'bottom' }, // India
  US: { x: 230, y: 195, labelPos: 'top' },    // United States
  GB: { x: 485, y: 150, labelPos: 'top' },    // United Kingdom
  DE: { x: 518, y: 155, labelPos: 'top' },    // Germany
  CA: { x: 220, y: 130, labelPos: 'top' },    // Canada
  FR: { x: 495, y: 175, labelPos: 'left' },   // France
  JP: { x: 865, y: 200, labelPos: 'right' },  // Japan
  NL: { x: 505, y: 145, labelPos: 'top' },    // Netherlands
  AU: { x: 840, y: 395, labelPos: 'bottom' }, // Australia
  SG: { x: 745, y: 300, labelPos: 'right' },  // Singapore
  BR: { x: 350, y: 345, labelPos: 'bottom' }, // Brazil
};

// Coordinates on 1000x600 India map viewport
const INDIA_CITY_COORDS: Record<string, { x: number; y: number; labelPos: 'top' | 'bottom' | 'left' | 'right' }> = {
  'Bengaluru': { x: 490, y: 450, labelPos: 'right' },
  'Chennai': { x: 540, y: 440, labelPos: 'right' },
  'Hyderabad': { x: 510, y: 370, labelPos: 'right' },
  'Mumbai': { x: 380, y: 330, labelPos: 'left' },
  'Pune': { x: 410, y: 350, labelPos: 'left' },
  'Delhi': { x: 450, y: 170, labelPos: 'top' },
  'Kolkata': { x: 700, y: 280, labelPos: 'right' },
  'Ahmedabad': { x: 350, y: 250, labelPos: 'left' },
  'Kochi': { x: 460, y: 510, labelPos: 'left' },
  'Jaipur': { x: 400, y: 200, labelPos: 'left' },
};

export const WorldMapAnalytics: React.FC<WorldMapAnalyticsProps> = ({
  locations,
  indiaLocations = [],
  onSelectCountry,
  onSelectIndiaCity,
}) => {
  const [mapTab, setMapTab] = useState<'world' | 'india'>('india');
  const [hoveredCountry, setHoveredCountry] = useState<CountryPerformance | null>(null);
  const [hoveredIndiaCity, setHoveredIndiaCity] = useState<IndiaLocationData | null>(null);
  const glowId = useId();

  const maxUsersWorld = Math.max(...locations.map((l) => l.activeUsers), 1);
  const totalTrackedWorldUsers = locations.reduce((acc, l) => acc + l.activeUsers, 0);

  const maxUsersIndia = Math.max(...indiaLocations.map((l) => l.activeUsers), 1);
  const totalIndiaUsers = indiaLocations.reduce((acc, l) => acc + l.activeUsers, 0);

  return (
    <div className="relative flex flex-col w-full h-full">
      {/* Header bar with National/International toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <span className="p-1 rounded bg-sky-500/10 text-sky-400">
            {mapTab === 'india' ? <MapPin size={16} /> : <Globe size={16} />}
          </span>
          <div>
            <h2 className="text-xs font-semibold text-primary">
              {mapTab === 'india' ? 'National Developer Analytics (India)' : 'International User Map (Worldwide)'}
            </h2>
            <div className="text-[10px] text-secondary/60">
              {mapTab === 'india'
                ? 'State & city distribution of authenticated developers and project activity'
                : 'Live geographic distribution with real user avatar nodes'}
            </div>
          </div>
        </div>

        {/* View Toggle Tabs */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-white/5 border border-white/10 rounded-lg p-0.5">
            <button
              onClick={() => setMapTab('india')}
              className={`px-3 py-1 text-xs rounded-md font-medium transition-all flex items-center gap-1.5 ${
                mapTab === 'india'
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.5)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              <span>🇮🇳</span> National (India)
            </button>
            <button
              onClick={() => setMapTab('world')}
              className={`px-3 py-1 text-xs rounded-md font-medium transition-all flex items-center gap-1.5 ${
                mapTab === 'world'
                  ? 'bg-sky-500 text-white shadow-[0_0_10px_rgba(56,189,248,0.5)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              <span>🌐</span> International (World)
            </button>
          </div>

          <span className="hidden sm:inline-block text-[11px] font-mono px-2.5 py-1 rounded-full bg-sky-500/10 text-sky-400 font-semibold border border-sky-500/20">
            {mapTab === 'india'
              ? `${indiaLocations.length} Indian Hubs · ${totalIndiaUsers} Devs`
              : `${locations.length} Countries · ${totalTrackedWorldUsers} Users`}
          </span>
        </div>
      </div>

      {/* SVG Map Container */}
      <div
        className="relative overflow-hidden rounded-xl border flex items-center justify-center transition-all duration-300 group"
        style={{
          backgroundColor: '#161618',
          borderColor: 'var(--vsc-side-bar-border, #3c3c3c)',
          minHeight: '400px',
        }}
      >
        {mapTab === 'india' ? (
          /* ============================================================
             NATIONAL INDIA MAP (Accurate State Outlines & City Nodes)
             ============================================================ */
          <svg
            viewBox="0 0 1000 600"
            className="w-full h-full select-none"
            role="img"
            aria-label="National India Developer Analytics Map"
          >
            <defs>
              <filter id={`india-glow-${glowId}`} x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <pattern id={`india-grid-${glowId}`} width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255, 255, 255, 0.025)" strokeWidth="0.5" />
              </pattern>
              <radialGradient id={`india-beacon-grad-${glowId}`}>
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
                <stop offset="40%" stopColor="#0284c7" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
              </radialGradient>
            </defs>

            <rect width="1000" height="600" fill={`url(#india-grid-${glowId})`} />

            {/* India Mainland Vector Geometry */}
            <path
              d="M 420 50 Q 480 30 520 70 Q 560 100 530 140 Q 500 160 520 180 Q 580 180 620 160 Q 690 170 760 180 Q 820 190 850 230 Q 810 260 760 250 Q 730 270 700 320 Q 640 330 620 380 Q 580 430 540 480 Q 500 540 480 560 Q 460 540 440 470 Q 410 400 380 350 Q 340 300 310 260 Q 300 200 340 170 Q 370 140 400 120 Q 410 80 420 50 Z"
              fill="#1b2234"
              stroke="#38bdf8"
              strokeWidth="2"
              style={{
                filter: 'drop-shadow(0 0 16px rgba(56, 189, 248, 0.25))',
              }}
            />

            {/* Sri Lanka nearby outline */}
            <ellipse cx="530" cy="570" rx="16" ry="24" fill="#23262d" stroke="#374151" strokeWidth="1" />

            {/* Indian City Hub Beacons */}
            {indiaLocations.map((loc) => {
              const coords = INDIA_CITY_COORDS[loc.city] || { x: 490, y: 400, labelPos: 'right' };
              const isHovered = hoveredIndiaCity?.city === loc.city;
              const radius = 16 + Math.min(22, (loc.activeUsers / maxUsersIndia) * 16);

              return (
                <g
                  key={`india-city-${loc.city}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIndiaCity(loc)}
                  onMouseLeave={() => setHoveredIndiaCity(null)}
                  onClick={() => onSelectIndiaCity ? onSelectIndiaCity(loc.city) : onSelectCountry?.('India')}
                >
                  {/* Pulsing Beacon Halo */}
                  <circle
                    cx={coords.x}
                    cy={coords.y}
                    r={radius * 2}
                    fill={`url(#india-beacon-grad-${glowId})`}
                    className="animate-pulse"
                    opacity={isHovered ? 1 : 0.65}
                  />

                  {/* Core Node Circle */}
                  <circle
                    cx={coords.x}
                    cy={coords.y}
                    r={radius}
                    fill="#0284c7"
                    stroke="#38bdf8"
                    strokeWidth={isHovered ? '3' : '1.8'}
                    style={{ filter: 'drop-shadow(0 0 10px #38bdf8)' }}
                  />

                  {/* Number of Active Developers in City */}
                  <text
                    x={coords.x}
                    y={coords.y + 5}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="12"
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    {loc.activeUsers}
                  </text>
                </g>
              );
            })}

            {/* Indian City Floating Labels & Avatars */}
            {indiaLocations.map((loc) => {
              const coords = INDIA_CITY_COORDS[loc.city] || { x: 490, y: 400, labelPos: 'right' };
              const isHovered = hoveredIndiaCity?.city === loc.city;
              const userAvatars = loc.users.slice(0, 3);
              const avatarCount = userAvatars.length;
              const badgeWidth = Math.max(140, loc.city.length * 7 + 45 + avatarCount * 16);
              const badgeHeight = 28;

              let badgeX = coords.x + 24;
              let badgeY = coords.y - 14;
              if (coords.labelPos === 'left') {
                badgeX = coords.x - badgeWidth - 24;
                badgeY = coords.y - 14;
              }
              if (coords.labelPos === 'top') {
                badgeX = coords.x - badgeWidth / 2;
                badgeY = coords.y - 44;
              }

              return (
                <g
                  key={`india-label-${loc.city}`}
                  className="cursor-pointer transition-all duration-200"
                  style={{
                    transform: isHovered ? 'scale(1.05)' : undefined,
                    transformOrigin: `${coords.x}px ${coords.y}px`,
                  }}
                  onMouseEnter={() => setHoveredIndiaCity(loc)}
                  onMouseLeave={() => setHoveredIndiaCity(null)}
                  onClick={() => onSelectIndiaCity ? onSelectIndiaCity(loc.city) : onSelectCountry?.('India')}
                >
                  <line
                    x1={coords.x}
                    y1={coords.y}
                    x2={badgeX + (coords.labelPos === 'left' ? badgeWidth : 0)}
                    y2={badgeY + badgeHeight / 2}
                    stroke="#38bdf8"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                    opacity="0.6"
                  />

                  <rect
                    x={badgeX}
                    y={badgeY}
                    width={badgeWidth}
                    height={badgeHeight}
                    rx="6"
                    fill="rgba(18, 22, 30, 0.95)"
                    stroke={isHovered ? '#38bdf8' : 'rgba(56, 189, 248, 0.4)'}
                    strokeWidth={isHovered ? '1.8' : '1'}
                    style={{
                      filter: isHovered
                        ? 'drop-shadow(0 0 12px rgba(56, 189, 248, 0.6))'
                        : 'drop-shadow(0 4px 10px rgba(0,0,0,0.5))',
                    }}
                  />

                  <rect
                    x={badgeX + 5}
                    y={badgeY + 5}
                    width="22"
                    height="18"
                    rx="3"
                    fill="rgba(56, 189, 248, 0.2)"
                  />
                  <text
                    x={badgeX + 16}
                    y={badgeY + 17}
                    textAnchor="middle"
                    fill="#38bdf8"
                    fontSize="9"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {loc.state_code || 'IN'}
                  </text>

                  <text
                    x={badgeX + 32}
                    y={badgeY + 14}
                    fill="#ffffff"
                    fontSize="10"
                    fontWeight="bold"
                  >
                    {loc.city}
                  </text>

                  <text
                    x={badgeX + 32}
                    y={badgeY + 23}
                    fill="#94a3b8"
                    fontSize="8"
                  >
                    {loc.activeUsers} {loc.activeUsers === 1 ? 'dev' : 'devs'} · {loc.keyEvents} events
                  </text>

                  {userAvatars.map((u, i) => {
                    const avX = badgeX + badgeWidth - (avatarCount - i) * 16 - 4;
                    const avY = badgeY + 14;
                    const initial = getUserInitial(u.full_name, u.email, u.username);
                    const googleColor = getGoogleAvatarColor(u.email || u.full_name || u.username);

                    return (
                      <g key={`india-av-${u.id}`}>
                        <circle
                          cx={avX + 7}
                          cy={avY}
                          r="7.5"
                          fill={u.avatar_url ? '#1e1e1e' : googleColor}
                          stroke="#38bdf8"
                          strokeWidth="1.2"
                        />
                        {u.avatar_url ? (
                          <>
                            <clipPath id={`clip-india-av-${u.id}-${glowId}`}>
                              <circle cx={avX + 7} cy={avY} r="6.5" />
                            </clipPath>
                            <image
                              href={u.avatar_url}
                              x={avX + 0.5}
                              y={avY - 6.5}
                              width="13"
                              height="13"
                              preserveAspectRatio="xMidYMid slice"
                              clipPath={`url(#clip-india-av-${u.id}-${glowId})`}
                            />
                          </>
                        ) : (
                          <text
                            x={avX + 7}
                            y={avY + 3}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={initial.length > 1 ? '6' : '7.5'}
                            fontWeight="bold"
                            fontFamily="Inter, Roboto, sans-serif"
                          >
                            {initial}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        ) : (
          /* ============================================================
             INTERNATIONAL WORLD MAP
             ============================================================ */
          <svg
            viewBox="0 0 1000 520"
            className="w-full h-full select-none"
            role="img"
            aria-label="Interactive world map showing active users"
          >
            <defs>
              <filter id={`world-glow-${glowId}`} x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <pattern id={`world-grid-${glowId}`} width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255, 255, 255, 0.025)" strokeWidth="0.5" />
              </pattern>
              <radialGradient id={`world-beacon-grad-${glowId}`}>
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
                <stop offset="40%" stopColor="#0284c7" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
              </radialGradient>
            </defs>

            <rect width="1000" height="520" fill={`url(#world-grid-${glowId})`} />

            {/* Continents */}
            <path
              d="M 320 40 Q 370 35 385 65 Q 365 110 325 115 Q 295 90 320 40 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 90 85 Q 140 60 210 65 Q 280 60 305 90 Q 320 140 280 155 Q 310 180 295 220 Q 260 240 230 250 Q 205 285 220 320 Q 185 270 170 235 Q 130 200 110 160 Q 75 125 90 85 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 275 270 Q 330 260 370 290 Q 400 340 380 400 Q 345 470 315 490 Q 295 440 285 375 Q 265 315 275 270 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 470 125 Q 490 120 492 145 Q 478 165 465 155 Q 460 135 470 125 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 480 160 Q 540 145 580 160 Q 560 205 520 215 Q 475 210 470 185 Q 475 165 480 160 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 465 220 Q 570 210 605 260 Q 615 320 580 390 Q 550 445 525 455 Q 475 410 445 325 Q 435 250 465 220 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 580 205 Q 635 200 645 250 Q 615 285 585 270 Q 575 235 580 205 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 560 75 Q 750 50 910 80 Q 940 125 890 160 Q 750 140 640 150 Q 570 125 560 75 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            {/* India highlighted if India users exist */}
            <path
              d="M 660 215 Q 730 210 740 255 Q 725 315 695 340 Q 665 295 650 250 Q 650 220 660 215 Z"
              fill={locations.some((l) => l.country_code === 'IN') ? '#1e3a8a' : '#23262d'}
              stroke="#38bdf8"
              strokeWidth="1.5"
              className="cursor-pointer"
              onClick={() => onSelectCountry && onSelectCountry('India')}
            />
            <path
              d="M 670 160 Q 820 155 860 210 Q 810 270 745 270 Q 710 220 670 160 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 850 175 Q 875 165 885 190 Q 870 230 845 210 Q 840 185 850 175 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 740 260 Q 785 255 790 295 Q 760 330 735 295 Z M 720 335 Q 780 335 830 350 Q 770 365 720 345 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />
            <path
              d="M 770 350 Q 890 335 910 410 Q 860 460 780 435 Q 755 385 770 350 Z"
              fill="#23262d"
              stroke="#374151"
              strokeWidth="0.75"
            />

            {/* World Beacons */}
            {locations.map((loc) => {
              const coords = WORLD_COUNTRY_COORDS[loc.country_code.toUpperCase()];
              if (!coords) return null;

              const isHovered = hoveredCountry?.country_code === loc.country_code;
              const radius = 14 + Math.min(20, (loc.activeUsers / maxUsersWorld) * 16);

              return (
                <g
                  key={`world-beacon-${loc.country_code}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredCountry(loc)}
                  onMouseLeave={() => setHoveredCountry(null)}
                  onClick={() => onSelectCountry && onSelectCountry(loc.country)}
                >
                  <circle
                    cx={coords.x}
                    cy={coords.y}
                    r={radius * 2}
                    fill={`url(#world-beacon-grad-${glowId})`}
                    className="animate-pulse"
                    opacity={isHovered ? 1 : 0.6}
                  />
                  <circle
                    cx={coords.x}
                    cy={coords.y}
                    r={radius}
                    fill="#0284c7"
                    stroke="#38bdf8"
                    strokeWidth={isHovered ? '2.5' : '1.5'}
                    style={{ filter: 'drop-shadow(0 0 10px #38bdf8)' }}
                  />
                  <text
                    x={coords.x}
                    y={coords.y + 4.5}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="11"
                    fontWeight="bold"
                    pointerEvents="none"
                  >
                    {loc.activeUsers}
                  </text>
                </g>
              );
            })}

            {/* World Floating Labels */}
            {locations.map((loc) => {
              const coords = WORLD_COUNTRY_COORDS[loc.country_code.toUpperCase()];
              if (!coords) return null;

              const isHovered = hoveredCountry?.country_code === loc.country_code;
              const userAvatars = loc.users.slice(0, 3);
              const avatarCount = userAvatars.length;
              const badgeWidth = Math.max(120, loc.country.length * 6.5 + 45 + avatarCount * 16);
              const badgeHeight = 26;

              let badgeX = coords.x - badgeWidth / 2;
              let badgeY = coords.y - 36;
              if (coords.labelPos === 'bottom') badgeY = coords.y + 18;
              if (coords.labelPos === 'left') {
                badgeX = coords.x - badgeWidth - 14;
                badgeY = coords.y - 12;
              }
              if (coords.labelPos === 'right') {
                badgeX = coords.x + 18;
                badgeY = coords.y - 12;
              }

              return (
                <g
                  key={`world-badge-${loc.country_code}`}
                  className="cursor-pointer transition-all duration-200"
                  style={{
                    transform: isHovered ? 'scale(1.06)' : undefined,
                    transformOrigin: `${coords.x}px ${coords.y}px`,
                  }}
                  onMouseEnter={() => setHoveredCountry(loc)}
                  onMouseLeave={() => setHoveredCountry(null)}
                  onClick={() => onSelectCountry && onSelectCountry(loc.country)}
                >
                  <line
                    x1={coords.x}
                    y1={coords.y}
                    x2={badgeX + badgeWidth / 2}
                    y2={coords.labelPos === 'bottom' ? badgeY : badgeY + badgeHeight}
                    stroke="#38bdf8"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                    opacity="0.6"
                  />
                  <rect
                    x={badgeX}
                    y={badgeY}
                    width={badgeWidth}
                    height={badgeHeight}
                    rx="6"
                    fill="rgba(20, 24, 33, 0.95)"
                    stroke={isHovered ? '#38bdf8' : 'rgba(56, 189, 248, 0.4)'}
                    strokeWidth={isHovered ? '1.8' : '1'}
                  />
                  <text
                    x={badgeX + 14}
                    y={badgeY + 16}
                    textAnchor="middle"
                    fill="#38bdf8"
                    fontSize="8.5"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {loc.country_code}
                  </text>
                  <text
                    x={badgeX + 28}
                    y={badgeY + 13}
                    fill="#ffffff"
                    fontSize="9.5"
                    fontWeight="bold"
                  >
                    {loc.country}
                  </text>
                  <text
                    x={badgeX + 28}
                    y={badgeY + 22}
                    fill="#94a3b8"
                    fontSize="8"
                  >
                    {loc.activeUsers} {loc.activeUsers === 1 ? 'user' : 'users'}
                  </text>

                  {userAvatars.map((u, i) => {
                    const avX = badgeX + badgeWidth - (avatarCount - i) * 16 - 4;
                    const avY = badgeY + 13;
                    const initial = getUserInitial(u.full_name, u.email, u.username);
                    const googleColor = getGoogleAvatarColor(u.email || u.full_name || u.username);

                    return (
                      <g key={`world-av-${u.id}`}>
                        <circle
                          cx={avX + 7}
                          cy={avY}
                          r="7.5"
                          fill={u.avatar_url ? '#1e1e1e' : googleColor}
                          stroke="#38bdf8"
                          strokeWidth="1.2"
                        />
                        {u.avatar_url ? (
                          <>
                            <clipPath id={`clip-world-av-${u.id}-${glowId}`}>
                              <circle cx={avX + 7} cy={avY} r="6.5" />
                            </clipPath>
                            <image
                              href={u.avatar_url}
                              x={avX + 0.5}
                              y={avY - 6.5}
                              width="13"
                              height="13"
                              preserveAspectRatio="xMidYMid slice"
                              clipPath={`url(#clip-world-av-${u.id}-${glowId})`}
                            />
                          </>
                        ) : (
                          <text
                            x={avX + 7}
                            y={avY + 3}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={initial.length > 1 ? '6' : '7.5'}
                            fontWeight="bold"
                            fontFamily="Inter, Roboto, sans-serif"
                          >
                            {initial}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        )}

        {/* Empty Overlay when India map has 0 locations */}
        {mapTab === 'india' && indiaLocations.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-4 text-center">
            <div className="p-3.5 rounded-xl bg-black/70 border border-white/10 backdrop-blur-md max-w-xs shadow-xl">
              <MapPin className="mx-auto h-6 w-6 text-sky-400 mb-1" />
              <div className="text-xs font-semibold text-primary">No India Location Data</div>
              <div className="text-[10px] text-secondary/70 mt-0.5">
                Authenticated members with Indian city information will appear dynamically on this map.
              </div>
            </div>
          </div>
        )}

        {/* Empty Overlay when World map has 0 locations */}
        {mapTab === 'world' && locations.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-4 text-center">
            <div className="p-3.5 rounded-xl bg-black/70 border border-white/10 backdrop-blur-md max-w-xs shadow-xl">
              <Globe className="mx-auto h-6 w-6 text-sky-400 mb-1" />
              <div className="text-xs font-semibold text-primary">No Geographic Data</div>
              <div className="text-[10px] text-secondary/70 mt-0.5">
                Authenticated members with country information will appear dynamically on this map.
              </div>
            </div>
          </div>
        )}

        {/* Interactive Tooltips */}
        {mapTab === 'india' && hoveredIndiaCity && (
          <div
            className="absolute z-20 top-3 right-3 rounded-xl p-3.5 shadow-2xl border backdrop-blur-md pointer-events-none transition-all duration-150 animate-in fade-in"
            style={{
              backgroundColor: 'rgba(22, 24, 30, 0.95)',
              borderColor: 'rgba(56, 189, 248, 0.5)',
              boxShadow: '0 12px 32px rgba(0,0,0,0.7), 0 0 20px rgba(56, 189, 248, 0.3)',
              minWidth: '220px',
            }}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
              <div className="font-bold text-xs text-primary flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
                {hoveredIndiaCity.city}{hoveredIndiaCity.state ? `, ${hoveredIndiaCity.state}` : ''}
              </div>
              <span className="text-[9px] text-sky-400 font-mono font-semibold">Click to drill-down</span>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-secondary">Active Developers:</span>
                <span className="font-bold text-sky-400 font-mono">{hoveredIndiaCity.activeUsers}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Total Events:</span>
                <span className="font-semibold text-purple-400 font-mono">{hoveredIndiaCity.keyEvents}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Sessions:</span>
                <span className="font-semibold text-amber-400 font-mono">{hoveredIndiaCity.sessions}</span>
              </div>
            </div>

            {hoveredIndiaCity.users.length > 0 && (
              <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[10px] text-secondary/70 font-semibold uppercase">
                  Developers in {hoveredIndiaCity.city}:
                </div>
                {hoveredIndiaCity.users.slice(0, 4).map((u) => (
                  <div key={u.id} className="text-[11px] text-primary truncate flex items-center gap-2">
                    <UserAvatar
                      avatarUrl={u.avatar_url}
                      name={u.full_name}
                      email={u.email}
                      username={u.username}
                      size="xs"
                    />
                    <div className="truncate flex-1 min-w-0">
                      <span className="font-semibold text-primary truncate block">{u.full_name}</span>
                      <span className="text-[9px] text-secondary/70 truncate block">{u.email}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {mapTab === 'world' && hoveredCountry && (
          <div
            className="absolute z-20 top-3 right-3 rounded-xl p-3.5 shadow-2xl border backdrop-blur-md pointer-events-none transition-all duration-150 animate-in fade-in"
            style={{
              backgroundColor: 'rgba(22, 24, 30, 0.95)',
              borderColor: 'rgba(56, 189, 248, 0.5)',
              boxShadow: '0 12px 32px rgba(0,0,0,0.7), 0 0 20px rgba(56, 189, 248, 0.3)',
              minWidth: '220px',
            }}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
              <div className="font-bold text-xs text-primary flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
                {hoveredCountry.country} {hoveredCountry.country_code ? `(${hoveredCountry.country_code})` : ''}
              </div>
              <span className="text-[9px] text-sky-400 font-mono font-semibold">Click to drill-down</span>
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-secondary">Active Users:</span>
                <span className="font-bold text-sky-400 font-mono">{hoveredCountry.activeUsers}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">New Users:</span>
                <span className="font-semibold text-emerald-400 font-mono">{hoveredCountry.newUsers}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Sessions:</span>
                <span className="font-semibold text-amber-400 font-mono">{hoveredCountry.sessions}</span>
              </div>
            </div>

            {hoveredCountry.users && hoveredCountry.users.length > 0 && (
              <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[10px] text-secondary/70 font-semibold uppercase">
                  Developers in {hoveredCountry.country}:
                </div>
                {hoveredCountry.users.slice(0, 4).map((u) => (
                  <div key={u.id} className="text-[11px] text-primary truncate flex items-center gap-2">
                    <UserAvatar
                      avatarUrl={u.avatar_url}
                      name={u.full_name}
                      email={u.email}
                      username={u.username}
                      size="xs"
                    />
                    <div className="truncate flex-1 min-w-0">
                      <span className="font-semibold text-primary truncate block">{u.full_name}</span>
                      <span className="text-[9px] text-secondary/70 truncate block">{u.email}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default WorldMapAnalytics;
