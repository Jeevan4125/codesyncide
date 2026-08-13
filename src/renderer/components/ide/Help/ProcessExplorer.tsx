// src/renderer/ide/Help/ProcessExplorer.tsx

import React, { useState, useEffect } from 'react';
import { X, Cpu, RefreshCw, Trash2, AlertCircle } from 'lucide-react';

interface ProcessExplorerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Process {
  pid: number;
  name: string;
  cpu: number;
  memory: number;
  memoryFormatted: string;
}

const ProcessExplorer: React.FC<ProcessExplorerProps> = ({ isOpen, onClose }) => {
  const [processes, setProcesses] = useState<Process[]>([]);
  const [loading, setLoading] = useState(false);

  const loadProcesses = async () => {
    setLoading(true);
    try {
      // Simulated process data
      const mockProcesses: Process[] = [
        { pid: 1234, name: 'CodeSync', cpu: 12.5, memory: 256, memoryFormatted: '256 MB' },
        { pid: 5678, name: 'Electron Helper', cpu: 8.2, memory: 128, memoryFormatted: '128 MB' },
        { pid: 9012, name: 'Node.js', cpu: 15.7, memory: 192, memoryFormatted: '192 MB' },
        { pid: 3456, name: 'Git', cpu: 2.3, memory: 64, memoryFormatted: '64 MB' },
        { pid: 7890, name: 'Terminal', cpu: 5.1, memory: 96, memoryFormatted: '96 MB' },
      ];
      
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 500));
      setProcesses(mockProcesses);
    } catch (error) {
      console.error('Failed to load processes:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadProcesses();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-lg shadow-2xl max-w-3xl w-full max-h-[80vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Cpu className="text-primary" size={24} />
            <h2 className="text-lg font-semibold text-primary">Process Explorer</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadProcesses}
              className="p-1.5 rounded hover:bg-btn-hover transition-colors"
              title="Refresh"
            >
              <RefreshCw size={16} className={`text-secondary ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded hover:bg-btn-hover transition-colors"
            >
              <X size={18} className="text-secondary" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[55vh]">
          {loading ? (
            <div className="flex justify-center items-center h-32">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-4 gap-4 px-3 py-2 text-xs font-medium text-secondary/70 uppercase tracking-wider border-b border-border">
                <div>Process</div>
                <div>PID</div>
                <div className="text-right">CPU</div>
                <div className="text-right">Memory</div>
              </div>

              {processes.map((proc) => (
                <div
                  key={proc.pid}
                  className="grid grid-cols-4 gap-4 px-3 py-2 rounded hover:bg-btn-hover transition-colors text-sm"
                >
                  <div className="text-primary flex items-center gap-2">
                    {proc.name}
                    {proc.name === 'CodeSync' && (
                      <span className="text-[8px] bg-primary/20 text-primary px-1.5 py-0.5 rounded-full">Main</span>
                    )}
                  </div>
                  <div className="text-secondary/70">{proc.pid}</div>
                  <div className="text-right text-secondary">{proc.cpu.toFixed(1)}%</div>
                  <div className="text-right text-secondary">{proc.memoryFormatted}</div>
                </div>
              ))}

              <div className="mt-4 p-3 bg-yellow-500/5 border border-yellow-500/20 rounded-lg">
                <div className="flex items-center gap-2 text-xs text-yellow-500">
                  <AlertCircle size={14} />
                  <span>Total processes: {processes.length} | Memory usage: ~736 MB</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border flex justify-between items-center">
          <div className="text-xs text-secondary/50">
            Updated: {new Date().toLocaleTimeString()}
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-primary text-white text-sm hover:bg-primary/90 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProcessExplorer;