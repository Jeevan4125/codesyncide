import React from "react";

const OutputPanel: React.FC = () => {
  return (
    <div className="h-full p-3 font-mono text-xs text-secondary/80 overflow-y-auto">
      <div className="text-secondary">[build] Building for production...</div>
      <div className="text-green-500">[build] ✓ Compiled successfully</div>
      <div className="text-secondary">[build] dist/index.html 0.45 kB</div>
      <div className="text-secondary">[build] dist/assets/index.js 125.3 kB</div>
    </div>
  );
};

export default OutputPanel;