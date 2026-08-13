import React from 'react';
import { LucideIcon } from 'lucide-react';

interface FeatureCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  delay?: number;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ icon: Icon, title, description, delay = 0 }) => {
  return (
    <div
      className="group bg-card border border-border rounded-lg p-4 flex flex-col gap-2.5 transition-all duration-200 hover:border-accent hover:bg-[#2F3234] cursor-default animate-fadeIn"
      style={{ animationDelay: `${delay}ms`, animationFillMode: 'backwards' }}
    >
      <div className="w-9 h-9 rounded-md bg-sidebar border border-border flex items-center justify-center transition-colors duration-200 group-hover:border-accent">
        <Icon size={17} strokeWidth={1.75} className="text-secondary group-hover:text-primary transition-colors duration-200" />
      </div>
      <h3 className="text-sm font-semibold text-primary tracking-tight">{title}</h3>
      <p className="text-xs text-secondary leading-relaxed">{description}</p>
    </div>
  );
};

export default FeatureCard;
