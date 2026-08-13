import React from 'react';
import { useNavigate } from 'react-router-dom';

const Footer: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="w-full flex items-center justify-between px-8 py-3 border-t border-border flex-shrink-0">
      <div className="flex items-center gap-3 text-xs text-secondary">
        <span>Version 1.0.0</span>
        <span className="text-border">•</span>
        <span>© 2026 Collaborative Cloud IDE</span>
      </div>
      <div className="flex items-center gap-5 text-xs text-secondary">
        <button
          onClick={() => navigate('/privacy')}
          className="hover:text-primary transition-colors duration-150"
        >
          Privacy
        </button>
        <button
          onClick={() => navigate('/terms')}
          className="hover:text-primary transition-colors duration-150"
        >
          Terms
        </button>
        <button
          onClick={() => navigate('/documentation')}
          className="hover:text-primary transition-colors duration-150"
        >
          Documentation
        </button>
      </div>
    </div>
  );
};

export default Footer;
