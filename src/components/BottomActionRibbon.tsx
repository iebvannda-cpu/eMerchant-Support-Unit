import { useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlassButton';

interface BottomActionRibbonProps {
  onImportFile: (file: File) => void;
  onDownloadTemplate: () => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  exportCount: number;
}

export function BottomActionRibbon({
  onImportFile,
  onDownloadTemplate,
  onExportExcel,
  onExportCsv,
  exportCount,
}: BottomActionRibbonProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [exportFormat, setExportFormat] = useState<'csv' | 'xlsx' | 'template'>('csv');

  const handleRunSelectedExport = () => {
    if (exportFormat === 'xlsx') {
      onExportExcel();
      return;
    }
    if (exportFormat === 'template') {
      onDownloadTemplate();
      return;
    }
    onExportCsv();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onImportFile(file);
    }
  };

  return (
    <footer
      aria-label="Bulk Excel and CSV data actions"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`lg:sticky lg:bottom-0 z-20 border-t px-4 lg:px-6 py-3 transition-colors backdrop-blur-2xl ${
        isDragOver
          ? 'bg-lime-50/90 dark:bg-[#182214]/90 border-[#9be92b]'
          : 'bg-[var(--bg-topbar)] border-[var(--glass-border)]'
      }`}
    >
      <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-center justify-end gap-3">
        {/* Right: Import Excel / CSV + Export/Template Select Filter & Button */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            aria-label="Upload Excel or CSV file"
            onChange={handleFileChange}
            className="hidden"
          />

          <LiquidGlassButton
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
            <span>Import Excel / CSV</span>
          </LiquidGlassButton>

          <div className="snail-btn-wrap shrink-0">
            <select
              aria-label="Select export or template format"
              value={exportFormat}
              onChange={(e) =>
                setExportFormat(e.target.value as 'csv' | 'xlsx' | 'template')
              }
              className="snail-btn snail-select"
            >
              <option value="csv">CSV Portfolio ({exportCount})</option>
              <option value="xlsx">Excel Portfolio ({exportCount})</option>
              <option value="template">Excel Schema Template</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[var(--text-muted)] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 z-10"
              aria-hidden="true"
            />
            <div className="snail-btn-shadow" aria-hidden="true" />
          </div>

          <LiquidGlassButton
            size="sm"
            accent="lime"
            onClick={handleRunSelectedExport}
          >
            {exportFormat === 'csv' ? (
              <Download className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
            )}
            <span className="font-bold">
              {exportFormat === 'csv'
                ? 'Export CSV'
                : exportFormat === 'xlsx'
                  ? 'Export Excel'
                  : 'Get Template'}
            </span>
          </LiquidGlassButton>
        </div>
      </div>
    </footer>
  );
}
