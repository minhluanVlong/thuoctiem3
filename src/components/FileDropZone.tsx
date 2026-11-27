import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  UploadCloud,
  X,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';

export interface SelectedFile {
  name: string;
  size: number;
  buffer: ArrayBuffer;
}

interface FileDropZoneProps {
  file1: SelectedFile | null;
  file2: SelectedFile | null;
  onSelectFile1: (file: SelectedFile | null) => void;
  onSelectFile2: (file: SelectedFile | null) => void;
  onProcess: () => void;
  error: string | null;
  isProcessing: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const FileDropZone: React.FC<FileDropZoneProps> = ({
  file1,
  file2,
  onSelectFile1,
  onSelectFile2,
  onProcess,
  error,
  isProcessing,
}) => {
  const input1Ref = useRef<HTMLInputElement>(null);
  const input2Ref = useRef<HTMLInputElement>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);

  const [dragTarget, setDragTarget] = useState<'file1' | 'file2' | 'batch' | null>(null);

  const readFileObject = async (file: File): Promise<SelectedFile> => {
    const buffer = await file.arrayBuffer();
    return {
      name: file.name,
      size: file.size,
      buffer,
    };
  };

  const isExcelFile = (name: string) => /\.(xlsx|xls)$/i.test(name);

  const handleSmartAssignFiles = async (
    fileList: FileList | File[],
    preferredSlot?: 'file1' | 'file2'
  ) => {
    const files = Array.from(fileList).filter((f) => isExcelFile(f.name));
    if (files.length === 0) return;

    if (files.length === 1 && preferredSlot) {
      const loaded = await readFileObject(files[0]);
      if (preferredSlot === 'file1') onSelectFile1(loaded);
      else onSelectFile2(loaded);
      return;
    }

    let assigned1: SelectedFile | null = null;
    let assigned2: SelectedFile | null = null;
    const unassigned: SelectedFile[] = [];

    for (const f of files) {
      const loaded = await readFileObject(f);
      const lower = f.name.toLowerCase();
      if (
        (lower.includes('thongke') ||
          lower.includes('truyendich') ||
          lower.includes('truyen_dich')) &&
        !assigned1
      ) {
        assigned1 = loaded;
      } else if (
        (lower.includes('soylenh') ||
          lower.includes('ylenh') ||
          lower.includes('y_lenh')) &&
        !assigned2
      ) {
        assigned2 = loaded;
      } else {
        unassigned.push(loaded);
      }
    }

    for (const item of unassigned) {
      if (!assigned1 && (!file1 || preferredSlot === 'file1')) {
        assigned1 = item;
      } else if (!assigned2) {
        assigned2 = item;
      } else if (!assigned1) {
        assigned1 = item;
      }
    }

    if (assigned1) onSelectFile1(assigned1);
    if (assigned2) onSelectFile2(assigned2);
  };

  const canProcess = Boolean(file1 && file2) && !isProcessing;

  return (
    <section className="max-w-5xl mx-auto py-8 sm:py-10 px-4 sm:px-6">
      {/* Clean Editorial Header */}
      <div className="mb-7">
        <p className="text-xs font-semibold text-teal-800 tracking-wide mb-2">
          Hỗ trợ điều dưỡng lâm sàng · VNPT-HIS
        </p>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight text-balance">
          Lập Sổ Thuốc Tiêm &amp; Đối Chiếu Y Lệnh
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
          Tải lên 2 file Excel xuất từ VNPT-HIS để tạo Sổ Thuốc Tiêm chia theo Khu 1, Khu 2 chuẩn in A4 ngang và rà soát bệnh nhân bị sót so với Sổ Y Lệnh.
        </p>
      </div>

      {/* Primary Unified Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragTarget('batch');
        }}
        onDragLeave={() => setDragTarget(null)}
        onDrop={(e) => {
          e.preventDefault();
          setDragTarget(null);
          if (e.dataTransfer.files.length > 0) {
            void handleSmartAssignFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => batchInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            batchInputRef.current?.click();
          }
        }}
        className={`rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors cursor-pointer mb-6 ${
          dragTarget === 'batch'
            ? 'border-teal-700 bg-teal-50/70'
            : 'border-slate-300 bg-white hover:border-teal-600 hover:bg-slate-50/60'
        }`}
      >
        <div className="w-12 h-12 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 flex items-center justify-center mx-auto mb-3">
          <UploadCloud className="w-6 h-6" />
        </div>
        <p className="text-sm sm:text-base font-bold text-slate-900">
          Kéo thả cùng lúc 2 file Excel vào đây, hoặc bấm để chọn từ máy tính
        </p>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Hỗ trợ định dạng <span className="font-mono text-slate-700">.xls</span>,{' '}
          <span className="font-mono text-slate-700">.xlsx</span> · Tự động nhận diện{' '}
          <span className="font-mono text-slate-700">thongke_truyendich</span> và{' '}
          <span className="font-mono text-slate-700">soylenh</span>
        </p>
        <input
          ref={batchInputRef}
          type="file"
          accept=".xls,.xlsx"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleSmartAssignFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* 2-Column File Slots */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* File 1 Slot */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragTarget('file1');
          }}
          onDragLeave={() => setDragTarget(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDragTarget(null);
            if (e.dataTransfer.files.length > 0) {
              void handleSmartAssignFiles(e.dataTransfer.files, 'file1');
            }
          }}
          className={`rounded-xl border p-5 flex flex-col justify-between transition-colors ${
            dragTarget === 'file1'
              ? 'border-teal-700 bg-teal-50/50'
              : file1
              ? 'border-emerald-300 bg-white'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  01. Nguồn lập Sổ Thuốc Tiêm
                </p>
                <h2 className="text-base font-bold text-slate-900 mt-1 font-mono">
                  thongke_truyendich
                </h2>
              </div>
              {file1 ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <FileSpreadsheet className="w-5 h-5 text-slate-400 shrink-0" />
              )}
            </div>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Tự động tách buồng/giường, gom tên thuốc thống nhất, bỏ nước cất pha và trích xuất liều cùng giờ y lệnh.
            </p>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            {file1 ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-800 truncate" title={file1.name}>
                    {file1.name}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {formatBytes(file1.size)} · Đã tải lên
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectFile1(null)}
                  className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                  aria-label="Xóa File 1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => input1Ref.current?.click()}
                className="w-full py-2.5 px-4 text-sm font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Chọn riêng File 1 (.xls / .xlsx)
              </button>
            )}
            <input
              ref={input1Ref}
              type="file"
              accept=".xls,.xlsx"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) void handleSmartAssignFiles(e.target.files, 'file1');
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* File 2 Slot */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragTarget('file2');
          }}
          onDragLeave={() => setDragTarget(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDragTarget(null);
            if (e.dataTransfer.files.length > 0) {
              void handleSmartAssignFiles(e.dataTransfer.files, 'file2');
            }
          }}
          className={`rounded-xl border p-5 flex flex-col justify-between transition-colors ${
            dragTarget === 'file2'
              ? 'border-teal-700 bg-teal-50/50'
              : file2
              ? 'border-emerald-300 bg-white'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  02. Nguồn đối chiếu soát sót
                </p>
                <h2 className="text-base font-bold text-slate-900 mt-1 font-mono">
                  soylenh
                </h2>
              </div>
              {file2 ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <FileSpreadsheet className="w-5 h-5 text-slate-400 shrink-0" />
              )}
            </div>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Lọc thuốc dạng Lọ, Ống, Chai có số lượng lớn hơn 0 và phát hiện bệnh nhân chưa có trong Sổ thuốc tiêm.
            </p>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            {file2 ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-800 truncate" title={file2.name}>
                    {file2.name}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {formatBytes(file2.size)} · Đã tải lên
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectFile2(null)}
                  className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                  aria-label="Xóa File 2"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => input2Ref.current?.click()}
                className="w-full py-2.5 px-4 text-sm font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Chọn riêng File 2 (.xls / .xlsx)
              </button>
            )}
            <input
              ref={input2Ref}
              type="file"
              accept=".xls,.xlsx"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) void handleSmartAssignFiles(e.target.files, 'file2');
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3.5 flex items-start gap-3 text-sm text-red-900"
        >
          <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Không thể đọc dữ liệu Excel</p>
            <p className="mt-0.5 text-red-800">{error}</p>
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-5 border-t border-slate-200">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
          <span>
            Xử lý 100% trực tiếp trên trình duyệt — dữ liệu bệnh nhân không tải lên máy chủ ngoài.
          </span>
        </div>

        <button
          type="button"
          disabled={!canProcess}
          onClick={onProcess}
          className={`inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            canProcess
              ? 'bg-teal-700 hover:bg-teal-800 text-white shadow-xs cursor-pointer'
              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
          }`}
        >
          <span>{isProcessing ? 'Đang xử lý dữ liệu...' : 'Tạo Sổ Thuốc Tiêm & Đối Chiếu'}</span>
          {canProcess && <ArrowRight className="w-4 h-4 shrink-0" />}
        </button>
      </div>
    </section>
  );
};
