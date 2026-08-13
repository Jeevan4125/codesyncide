import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="mb-8">
    <h2 className="text-base font-semibold text-primary mb-3">{title}</h2>
    <div className="text-sm text-secondary leading-relaxed space-y-2.5">{children}</div>
  </div>
);

const LegalPageLayout: React.FC<{
  title: string;
  subtitle: string;
  intro?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, intro, children }) => {
  const navigate = useNavigate();

  return (
    <div className="h-full w-full flex flex-col bg-background overflow-hidden">
      {/* Sticky header */}
      <div className="flex-shrink-0 border-b border-border bg-background">
        <div className="w-full px-10 py-4">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm text-secondary hover:text-primary transition-colors duration-150"
          >
            <ArrowLeft size={15} />
            Back
          </button>
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto">
        <div className="w-full px-10 py-10">
          <div className="rounded-lg border border-border bg-card px-8 py-8">
            <h1 className="text-2xl font-bold text-primary mb-1.5">{title}</h1>
            <p className="text-xs text-secondary mb-6 pb-6 border-b border-border">{subtitle}</p>

            {intro && (
              <p className="text-sm text-secondary leading-relaxed mb-8">{intro}</p>
            )}

            {children}
          </div>

          {/* Bottom spacer so last section isn't flush against window edge */}
          <div className="h-6" />
        </div>
      </div>
    </div>
  );
};

export default LegalPageLayout;