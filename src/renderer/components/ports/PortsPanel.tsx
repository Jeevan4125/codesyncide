import React from "react";
import { Network } from "lucide-react";

const PortsPanel: React.FC = () => {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-2 text-secondary/70 text-xs">
      <Network size={20} className="text-secondary/50" />
      <div>No forwarded ports</div>
      <div className="text-[11px] text-secondary/50">
        Forwarded ports will appear here once a service starts listening.
      </div>
    </div>
  );
};

export default PortsPanel;