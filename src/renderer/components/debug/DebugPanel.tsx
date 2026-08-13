import React from 'react';

const DebugPanel: React.FC = () => {
  return (
    <div className="h-full p-3 font-mono text-xs text-secondary/80 overflow-y-auto">
      <div className="text-secondary">Debugger attached.</div>
      <div className="text-secondary">Breakpoint hit at App.tsx:12</div>
      <div className="text-green-500">[debug] User authenticated: true</div>
    </div>
  );
};

export default DebugPanel;