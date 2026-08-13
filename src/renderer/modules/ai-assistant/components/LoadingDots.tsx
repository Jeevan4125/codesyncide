import React from "react";

interface LoadingDotsProps {
  size?: "sm" | "md" | "lg";
  color?: string;
}

const LoadingDots: React.FC<LoadingDotsProps> = ({
  size = "sm",
  color = "text-primary",
}) => {
  const sizeClasses = {
    sm: "w-1 h-1",
    md: "w-1.5 h-1.5",
    lg: "w-2 h-2",
  };

  const colors = {
    "text-primary": "bg-primary",
    "text-secondary": "bg-secondary",
    "text-white": "bg-white",
  };

  const bgColor = colors[color as keyof typeof colors] || "bg-primary";

  return (
    <div className="flex items-center gap-1">
      <div
        className={`${sizeClasses[size]} ${bgColor} rounded-full animate-bounce`}
        style={{ animationDelay: "0ms" }}
      />
      <div
        className={`${sizeClasses[size]} ${bgColor} rounded-full animate-bounce`}
        style={{ animationDelay: "150ms" }}
      />
      <div
        className={`${sizeClasses[size]} ${bgColor} rounded-full animate-bounce`}
        style={{ animationDelay: "300ms" }}
      />
    </div>
  );
};

export default LoadingDots;
