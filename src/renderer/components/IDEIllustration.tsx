import React from 'react';
import { Cloud, Circle } from 'lucide-react';

const IDEIllustration: React.FC = () => {
  return (
    <div className="relative w-full h-full flex items-center justify-center animate-fadeIn">
      <svg
        viewBox="0 0 520 420"
        className="w-full max-w-[480px] h-auto"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Laptop base */}
        <rect x="90" y="300" width="340" height="14" rx="3" fill="#2D2D30" stroke="#3C3C3C" strokeWidth="1" />
        <path d="M110 300 L130 230 H390 L410 300 Z" fill="#252526" stroke="#3C3C3C" strokeWidth="1.5" />

        {/* Laptop screen */}
        <rect x="120" y="60" width="280" height="170" rx="6" fill="#2A2D2E" stroke="#3C3C3C" strokeWidth="2" />
        <rect x="132" y="72" width="256" height="146" rx="2" fill="#1B1B1B" />

        {/* Editor top bar with dots */}
        <rect x="132" y="72" width="256" height="16" fill="#2D2D30" />
        <circle cx="142" cy="80" r="2.5" fill="#4B5563" />
        <circle cx="151" cy="80" r="2.5" fill="#4B5563" />
        <circle cx="160" cy="80" r="2.5" fill="#4B5563" />

        {/* Sidebar in editor */}
        <rect x="132" y="88" width="26" height="130" fill="#252526" />
        <rect x="140" y="98" width="10" height="10" rx="2" fill="#3C3C3C" />
        <rect x="140" y="114" width="10" height="10" rx="2" fill="#3C3C3C" />
        <rect x="140" y="130" width="10" height="10" rx="2" fill="#4CAF50" opacity="0.6" />

        {/* Code lines */}
        <rect x="168" y="98" width="70" height="6" rx="3" fill="#4B5563" />
        <rect x="168" y="112" width="110" height="6" rx="3" fill="#3C3C3C" />
        <rect x="178" y="126" width="90" height="6" rx="3" fill="#A0A0A0" opacity="0.5" />
        <rect x="178" y="140" width="60" height="6" rx="3" fill="#4CAF50" opacity="0.7" />
        <rect x="168" y="154" width="100" height="6" rx="3" fill="#3C3C3C" />
        <rect x="178" y="168" width="80" height="6" rx="3" fill="#A0A0A0" opacity="0.5" />
        <rect x="168" y="182" width="50" height="6" rx="3" fill="#4B5563" />
        <rect x="168" y="196" width="120" height="6" rx="3" fill="#3C3C3C" />

        {/* Collaboration cursor indicators */}
        <g>
          <rect x="236" y="139" width="2" height="9" fill="#4CAF50" />
          <rect x="236" y="130" width="34" height="14" rx="2" fill="#4CAF50" opacity="0.12" />
        </g>
        <g>
          <rect x="288" y="153" width="2" height="9" fill="#A0A0A0" />
          <rect x="288" y="144" width="30" height="14" rx="2" fill="#A0A0A0" opacity="0.12" />
        </g>

        {/* Cloud sync icon above laptop */}
        <g transform="translate(365, 20)">
          <circle cx="30" cy="30" r="30" fill="#252526" stroke="#3C3C3C" strokeWidth="1.5" />
        </g>

        {/* Connection line from cloud to laptop */}
        <path
          d="M395 55 L340 90"
          stroke="#3C3C3C"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Collaboration presence dots */}
        <circle cx="105" cy="55" r="16" fill="#252526" stroke="#4CAF50" strokeWidth="1.5" />
        <circle cx="105" cy="55" r="5" fill="#4CAF50" />

        <circle cx="440" cy="200" r="14" fill="#252526" stroke="#4B5563" strokeWidth="1.5" />
        <circle cx="440" cy="200" r="4.5" fill="#4B5563" />
      </svg>

      {/* Floating cloud + status icons using lucide for crispness */}
      <div className="absolute top-[38px] right-[64px] w-[60px] h-[60px] rounded-full bg-sidebar border border-border flex items-center justify-center">
        <Cloud size={26} className="text-secondary" strokeWidth={1.75} />
      </div>
      <div className="absolute top-[130px] left-[64px] w-8 h-8 rounded-full bg-sidebar border border-success flex items-center justify-center">
        <Circle size={8} className="text-success fill-success" />
      </div>
    </div>
  );
};

export default IDEIllustration;
