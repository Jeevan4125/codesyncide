// src/renderer/components/ide/ImagePreview.tsx

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  Minimize2, 
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  FlipVertical,
  RefreshCw,
  Download,
  Image as ImageIcon,
  Grid,
  X,
  AlertCircle
} from 'lucide-react';

interface ImagePreviewProps {
  filePath: string;
  fileName: string;
  imageSrc: string;
  onClose?: () => void;
}

type FitMode = 'contain' | 'none';

const ImagePreview: React.FC<ImagePreviewProps> = ({ 
  filePath, 
  fileName, 
  imageSrc,
  onClose 
}) => {
  console.log('📷 [ImagePreview] Mounted with:', { 
    fileName, 
    filePath, 
    imageSrcLength: imageSrc?.length,
    imageSrcPrefix: imageSrc?.substring(0, 60)
  });

  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [fitMode, setFitMode] = useState<FitMode>('contain');
  const [showCheckerboard, setShowCheckerboard] = useState(true);
  const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });
  const [isHovering, setIsHovering] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [imgSrc, setImgSrc] = useState<string>('');

  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // Set the image source when imageSrc changes
  useEffect(() => {
    if (imageSrc && imageSrc.length > 0) {
      console.log('📷 [ImagePreview] Setting image source');
      setLoading(true);
      setError(null);
      setTimeout(() => {
        setImgSrc(imageSrc);
      }, 10);
    }
  }, [imageSrc]);

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    console.log('📷 [ImagePreview] Image loaded successfully:', { 
      naturalWidth: img.naturalWidth, 
      naturalHeight: img.naturalHeight 
    });
    setImageDimensions({ width: img.naturalWidth, height: img.naturalHeight });
    setLoading(false);
    setError(null);
    fitToWindow();
  }, []);

  const onImageError = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    console.error('📷 [ImagePreview] Image failed to load:', e);
    console.error('📷 [ImagePreview] Image src (first 100 chars):', imageSrc?.substring(0, 100));
    setError('Failed to load image - the file may be corrupted or unsupported');
    setLoading(false);
  }, [imageSrc]);

  const fitToWindow = useCallback(() => {
    if (!containerRef.current || !imageRef.current) return;
    
    const container = containerRef.current;
    const img = imageRef.current;
    
    const containerWidth = container.clientWidth - 40;
    const containerHeight = container.clientHeight - 40;
    
    const imgWidth = img.naturalWidth || img.width;
    const imgHeight = img.naturalHeight || img.height;
    
    if (imgWidth === 0 || imgHeight === 0) return;
    
    const scaleX = containerWidth / imgWidth;
    const scaleY = containerHeight / imgHeight;
    const newScale = Math.min(scaleX, scaleY, 1);
    
    setScale(Math.max(0.1, newScale));
    setPosition({ x: 0, y: 0 });
    setFitMode('contain');
  }, []);

  const actualSize = useCallback(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setFitMode('none');
  }, []);

  const zoomIn = useCallback(() => {
    setScale(prev => Math.min(prev * 1.25, 10));
    setFitMode('none');
  }, []);

  const zoomOut = useCallback(() => {
    setScale(prev => Math.max(prev / 1.25, 0.1));
    setFitMode('none');
  }, []);

  const resetView = useCallback(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setFitMode('none');
  }, []);

  const rotate = useCallback((degrees: number) => {
    setRotation(prev => (prev + degrees) % 360);
  }, []);

  const toggleFlipH = useCallback(() => setFlipH(prev => !prev), []);
  const toggleFlipV = useCallback(() => setFlipV(prev => !prev), []);

  // ✅ FIX: Handle wheel events with passive: false
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.deltaY < 0) {
        zoomIn();
      } else {
        zoomOut();
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    
    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, [zoomIn, zoomOut]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    }
  }, [position]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isDragging) {
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      });
      setFitMode('none');
    }
  }, [isDragging, dragStart]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          zoomIn();
        } else if (e.key === '-') {
          e.preventDefault();
          zoomOut();
        } else if (e.key === '0') {
          e.preventDefault();
          actualSize();
        }
      }

      if (e.key === 'r' || e.key === 'R') {
        resetView();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomIn, zoomOut, actualSize, resetView]);

  const downloadImage = useCallback(() => {
    if (!imageSrc) return;
    
    const link = document.createElement('a');
    link.download = fileName;
    link.href = imageSrc;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [imageSrc, fileName]);

  const renderCheckerboard = useCallback(() => {
    if (!showCheckerboard) return null;
    
    const isPNG = fileName.toLowerCase().endsWith('.png') || 
                  fileName.toLowerCase().endsWith('.webp') ||
                  fileName.toLowerCase().endsWith('.gif');
    
    if (!isPNG) return null;
    
    return (
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(45deg, #808080 25%, transparent 25%),
            linear-gradient(-45deg, #808080 25%, transparent 25%),
            linear-gradient(45deg, transparent 75%, #808080 75%),
            linear-gradient(-45deg, transparent 75%, #808080 75%)
          `,
          backgroundSize: '20px 20px',
          backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
          opacity: 0.3,
        }}
      />
    );
  }, [showCheckerboard, fileName]);

  // Check if imageSrc is valid
  if (!imageSrc || imageSrc.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-[var(--vsc-editor-background)] p-8">
        <div className="flex flex-col items-center gap-3 max-w-md text-center">
          <ImageIcon size={32} className="text-[var(--vsc-descriptionForeground)]" />
          <span className="text-sm text-[var(--vsc-foreground)]">No image data available</span>
          <span className="text-xs text-[var(--vsc-descriptionForeground)]">The image could not be loaded</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-[var(--vsc-editor-background)] p-8">
        <div className="flex flex-col items-center gap-3 max-w-md text-center">
          <AlertCircle size={32} className="text-red-500" />
          <span className="text-sm text-[var(--vsc-foreground)]">Failed to load image</span>
          <span className="text-xs text-[var(--vsc-descriptionForeground)]">{error}</span>
          <button
            onClick={() => {
              setError(null);
              setLoading(true);
              if (imageRef.current) {
                imageRef.current.src = '';
                setTimeout(() => {
                  if (imageRef.current) {
                    imageRef.current.src = imageSrc;
                  }
                }, 10);
              }
            }}
            className="px-4 py-2 mt-2 rounded text-xs bg-[var(--vsc-focusBorder)] hover:opacity-80 transition-opacity text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="h-full flex flex-col bg-[var(--vsc-editor-background)]"
    >
      {/* Toolbar */}
      <div 
        className="flex items-center gap-1 px-3 py-1.5 flex-shrink-0 border-b border-[var(--vsc-sideBar-border)] bg-[var(--vsc-sideBar-background)]"
      >
        <div className="flex items-center gap-1">
          <ImageIcon size={14} className="text-[var(--vsc-descriptionForeground)]" />
          <span className="text-[11px] text-[var(--vsc-foreground)] truncate max-w-[200px]">
            {fileName}
          </span>
          {imageDimensions.width > 0 && (
            <span className="text-[9px] text-[var(--vsc-descriptionForeground)]">
              {imageDimensions.width} × {imageDimensions.height}
            </span>
          )}
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-0.5">
          <button
            onClick={zoomOut}
            className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]"
            title="Zoom Out (Ctrl+-)"
          >
            <ZoomOut size={14} />
          </button>
          <span className="text-[10px] text-[var(--vsc-descriptionForeground)] min-w-[40px] text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={zoomIn}
            className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]"
            title="Zoom In (Ctrl+=)"
          >
            <ZoomIn size={14} />
          </button>

          <div className="w-px h-5 bg-[var(--vsc-sideBar-border)] mx-1" />

          <button
            onClick={fitToWindow}
            className={`p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors ${fitMode === 'contain' ? 'text-[var(--vsc-foreground)]' : 'text-[var(--vsc-descriptionForeground)]'}`}
            title="Fit to Window"
          >
            <Minimize2 size={14} />
          </button>
          <button
            onClick={actualSize}
            className={`p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors ${fitMode === 'none' && scale === 1 ? 'text-[var(--vsc-foreground)]' : 'text-[var(--vsc-descriptionForeground)]'}`}
            title="Actual Size (Ctrl+0)"
          >
            <Maximize2 size={14} />
          </button>

          <div className="w-px h-5 bg-[var(--vsc-sideBar-border)] mx-1" />

          <button
            onClick={() => rotate(-90)}
            className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]"
            title="Rotate Left"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={() => rotate(90)}
            className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]"
            title="Rotate Right"
          >
            <RotateCw size={14} />
          </button>

          <div className="w-px h-5 bg-[var(--vsc-sideBar-border)] mx-1" />

          <button
            onClick={toggleFlipH}
            className={`p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors ${flipH ? 'text-[var(--vsc-foreground)]' : 'text-[var(--vsc-descriptionForeground)]'}`}
            title="Flip Horizontal"
          >
            <FlipHorizontal size={14} />
          </button>
          <button
            onClick={toggleFlipV}
            className={`p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors ${flipV ? 'text-[var(--vsc-foreground)]' : 'text-[var(--vsc-descriptionForeground)]'}`}
            title="Flip Vertical"
          >
            <FlipVertical size={14} />
          </button>

          <div className="w-px h-5 bg-[var(--vsc-sideBar-border)] mx-1" />

          <button
            onClick={() => setShowCheckerboard(prev => !prev)}
            className={`p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors ${showCheckerboard ? 'text-[var(--vsc-foreground)]' : 'text-[var(--vsc-descriptionForeground)]'}`}
            title="Toggle Checkerboard Background"
          >
            <Grid size={14} />
          </button>

          <button
            onClick={resetView}
            className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]"
            title="Reset View (R)"
          >
            <RefreshCw size={14} />
          </button>

          <div className="w-px h-5 bg-[var(--vsc-sideBar-border)] mx-1" />

          <button
            onClick={downloadImage}
            className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]"
            title="Download Image"
          >
            <Download size={14} />
          </button>

          {onClose && (
            <>
              <div className="w-px h-5 bg-[var(--vsc-sideBar-border)] mx-1" />
              <button
                onClick={onClose}
                className="p-1 rounded hover:bg-[var(--vsc-toolbar-hoverBackground)] transition-colors text-[var(--vsc-descriptionForeground)] hover:text-[var(--vsc-foreground)]"
                title="Close"
              >
                <X size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Image container */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-hidden relative select-none"
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onMouseEnter={() => setIsHovering(true)}
      >
        {renderCheckerboard()}

        <img
          ref={imageRef}
          src={imgSrc || imageSrc}
          alt={fileName}
          className="select-none"
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: `translate(calc(-50% + ${position.x}px), calc(-50% + ${position.y}px)) scale(${scale}) rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 0.15s ease-out',
            maxWidth: fitMode === 'contain' ? 'calc(100% - 40px)' : 'none',
            maxHeight: fitMode === 'contain' ? 'calc(100% - 40px)' : 'none',
            imageRendering: 'auto',
          }}
          onLoad={onImageLoad}
          onError={onImageError}
          draggable={false}
        />

        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--vsc-editor-background)]/80">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-[var(--vsc-focusBorder)] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs text-[var(--vsc-descriptionForeground)]">Loading...</span>
            </div>
          </div>
        )}

        {isHovering && !loading && !error && imageDimensions.width > 0 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded bg-[rgba(0,0,0,0.7)] backdrop-blur-sm text-[10px] text-white flex items-center gap-3 pointer-events-none">
            <span>{Math.round(imageDimensions.width * scale)} × {Math.round(imageDimensions.height * scale)}</span>
            <span className="w-px h-3 bg-white/20" />
            <span>{Math.round(scale * 100)}%</span>
            {rotation !== 0 && (
              <>
                <span className="w-px h-3 bg-white/20" />
                <span>{rotation}°</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ImagePreview;