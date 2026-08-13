// src/renderer/ide/Help/WalkthroughModal.tsx

import React, { useState } from 'react';
import { X, ChevronRight, ChevronLeft, Check, Rocket, FileCode, GitBranch, Settings, Zap } from 'lucide-react';

interface WalkthroughModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const WalkthroughModal: React.FC<WalkthroughModalProps> = ({ isOpen, onClose }) => {
  const [step, setStep] = useState(0);
  if (!isOpen) return null;

  const steps = [
    {
      title: "Welcome to CodeSync!",
      icon: <Rocket size={32} className="text-primary" />,
      description: "Let's get you started with your new development environment.",
      details: "Follow these steps to set up your workspace and start coding.",
    },
    {
      title: "Open a Project",
      icon: <FileCode size={32} className="text-primary" />,
      description: "Open an existing project or create a new one.",
      details: "Click 'File → Open Folder' or use Ctrl+K Ctrl+O to open a project.",
    },
    {
      title: "Clone a Repository",
      icon: <GitBranch size={32} className="text-primary" />,
      description: "Clone a Git repository to get started quickly.",
      details: "Click 'File → Clone Repository' or use Ctrl+Shift+C.",
    },
    {
      title: "Customize Settings",
      icon: <Settings size={32} className="text-primary" />,
      description: "Customize CodeSync to match your preferences.",
      details: "Open Settings from the user menu or use Ctrl+, to adjust themes, fonts, and more.",
    },
    {
      title: "AI Assistant",
      icon: <Zap size={32} className="text-primary" />,
      description: "Get code suggestions and help from AI.",
      details: "Use Ctrl+Shift+A to open the AI Assistant or click the AI icon in the sidebar.",
    },
    {
      title: "You're Ready!",
      icon: <Check size={32} className="text-green-500" />,
      description: "You're all set to start coding with CodeSync!",
      details: "Explore the menus, shortcuts, and features to make the most of your experience.",
    },
  ];

  const currentStep = steps[step];
  const totalSteps = steps.length;

  const handleNext = () => {
    if (step < totalSteps - 1) {
      setStep(step + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (step > 0) {
      setStep(step - 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-lg w-full">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-lg font-semibold text-primary">Walkthrough</h2>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-btn-hover transition-colors"
          >
            <X size={18} className="text-secondary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-20 h-20 rounded-full bg-btn flex items-center justify-center">
              {currentStep.icon}
            </div>
          </div>

          <h3 className="text-lg font-semibold text-primary mb-2">
            {currentStep.title}
          </h3>
          <p className="text-secondary text-sm mb-2">{currentStep.description}</p>
          <p className="text-xs text-secondary/70">{currentStep.details}</p>

          {/* Progress */}
          <div className="flex justify-center gap-1 mt-6">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`h-1 w-8 rounded-full transition-colors ${
                  i === step ? 'bg-primary' : i < step ? 'bg-primary/30' : 'bg-btn'
                }`}
              />
            ))}
          </div>

          {/* Navigation */}
          <div className="flex justify-between items-center mt-6">
            <button
              onClick={handlePrev}
              disabled={step === 0}
              className={`flex items-center gap-1 px-3 py-1.5 rounded text-sm transition-colors ${
                step === 0
                  ? 'text-secondary/30 cursor-not-allowed'
                  : 'text-secondary hover:bg-btn-hover'
              }`}
            >
              <ChevronLeft size={16} />
              Back
            </button>

            <span className="text-xs text-secondary/70">
              {step + 1} / {totalSteps}
            </span>

            <button
              onClick={handleNext}
              className="flex items-center gap-1 px-4 py-1.5 rounded bg-primary text-white text-sm hover:bg-primary/90 transition-colors"
            >
              {step === totalSteps - 1 ? 'Finish' : 'Next'}
              {step < totalSteps - 1 && <ChevronRight size={16} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WalkthroughModal;