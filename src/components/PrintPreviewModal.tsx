import React, { useMemo, useState } from 'react';
import { Printer, X, FileSpreadsheet, LayoutGrid, List, Check } from 'lucide-react';
import type { ParsedClinicalData, ZoneLedger } from '../types/clinical';
import { InjectionLedgerTable, type PrintTemplateType } from './InjectionLedgerTable';
import { ReconciliationTable } from './ReconciliationTable';

export type PrintScopeType = 'all' | 'khu1' | 'khu2' | 'room';
export type PrintOrientation = 'landscape' | 'portrait';

export interface PrintConfig {
  template: PrintTemplateType;
  orientation: PrintOrientation;
  scope: PrintScopeType;
  selectedRoom: string;
  showWritingLine: boolean;
  showSignatureBlock: boolean;
  includeReconcile: boolean;
}

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ParsedClinicalData;
  hospitalName: string;
  departmentName: string;
  reportDate: string;
  config: PrintConfig;
  onChangeConfig: (next: PrintConfig) => void;
  onExecutePrint: () => void;
}

function buildFilteredRoomLedger(
  data: ParsedClinicalData,
  roomCode: string
): ZoneLedger | null {
  const allRows = [...data.khu1.rows, ...data.khu2.rows].filter(
    (r) => r.roomCode === roomCode
  );
  if (allRows.length === 0) return null;

  const isKhu1 = allRows[0].zone === 'KHU_1';
  const sourceCols = isKhu1 ? data.khu1.columns : data.khu2.columns;
  const activeCols = sourceCols.filter((col) =>
    allRows.some((r) => Boolean(r.doses[col.key]))
  );

  return {
    zone: isKhu1 ? 'KHU_1' : 'KHU_2',
    title: `SỔ THUỐC TIÊM — PHÒNG ${roomCode}`,
    subtitle: `${isKhu1 ? 'Khu 1' : 'Khu 2'} · Lọc riêng phòng ${roomCode}`,
    columns: activeCols,
    rows: allRows.map((r, idx) => ({ ...r, stt: idx + 1 })),
  };
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  data,
  hospitalName,
  departmentName,
  reportDate,
  config,
  onChangeConfig,
  onExecutePrint,
}) => {
  const availableRooms = useMemo(() => {
    const set = new Set<string>();
    data.khu1.rows.forEach((r) => set.add(r.roomCode));
    data.khu2.rows.forEach((r) => set.add(r.roomCode));
    return Array.from(set);
  }, [data]);

  const [fallbackRoom] = useState(() => availableRooms[0] || '');
  const activeRoom = config.selectedRoom || fallbackRoom || availableRooms[0] || '';

  const previewLedgers = useMemo(() => {
    const list: ZoneLedger[] = [];
    if (config.scope === 'all') {
      list.push(data.khu1, data.khu2);
    } else if (config.scope === 'khu1') {
      list.push(data.khu1);
    } else if (config.scope === 'khu2') {
      list.push(data.khu2);
    } else if (config.scope === 'room' && activeRoom) {
      const roomLedger = buildFilteredRoomLedger(data, activeRoom);
      if (roomLedger) list.push(roomLedger);
    }
    return list;
  }, [config.scope, activeRoom, data]);

  if (!isOpen) return null;

  const update = (patch: Partial<PrintConfig>) => {
    onChangeConfig({ ...config, ...patch });
  };

  const totalPatientsAll = data.khu1.rows.length + data.khu2.rows.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Biểu mẫu in ấn điều dưỡng"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4"
    >
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-[1320px] h-[94vh] flex flex-col overflow-hidden border border-slate-300">
        {/* Modal Dark Navy Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <Printer className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-tight uppercase">
                IN SỔ THUỐC TIÊM – BIỂU MẪU IN ẤN ĐIỀU DƯỠNG
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Tùy chỉnh định dạng in theo khổ A4 Landscape (Khổ ngang) hoặc A4 Portrait (Khổ đứng)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem trước bản in"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Print Controls Toolbar */}
        <div className="bg-white border-b border-slate-200 px-5 py-3 space-y-2.5 shrink-0">
          {/* Row 1: Template & Orientation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 mr-1">Mẫu in:</span>
              <button
                type="button"
                onClick={() => update({ template: 'standard' })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.template === 'standard'
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Sổ 4 Cột Chuẩn Y Khoa (Tên | Tuổi | Phòng | Thuốc)</span>
              </button>
              <button
                type="button"
                onClick={() => update({ template: 'matrix' })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.template === 'matrix'
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Sổ Tiêm Ma Trận Ô Ly</span>
              </button>
              <button
                type="button"
                onClick={() => update({ template: 'detail' })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  config.template === 'detail'
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Danh Sách Chi Tiết</span>
              </button>
            </div>

            <div className="inline-flex items-center rounded-md border border-slate-300 overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => update({ orientation: 'landscape' })}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  config.orientation === 'landscape'
                    ? 'bg-blue-700 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                A4 Ngang (Khuyên dùng)
              </button>
              <button
                type="button"
                onClick={() => update({ orientation: 'portrait' })}
                className={`px-3 py-1.5 text-xs font-semibold border-l border-slate-300 transition-colors whitespace-nowrap cursor-pointer ${
                  config.orientation === 'portrait'
                    ? 'bg-blue-700 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                A4 Đứng
              </button>
            </div>
          </div>

          {/* Row 2: Scope */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 mr-1">Phạm vi in:</span>
            <button
              type="button"
              onClick={() => update({ scope: 'all' })}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.scope === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Toàn bộ ({totalPatientsAll} BN)
            </button>
            <button
              type="button"
              onClick={() => update({ scope: 'khu1' })}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.scope === 'khu1'
                  ? 'bg-cyan-800 text-white border-cyan-800'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              In Khu 1 ({data.khu1.rows.length} BN)
            </button>
            <button
              type="button"
              onClick={() => update({ scope: 'khu2' })}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.scope === 'khu2'
                  ? 'bg-amber-700 text-white border-amber-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              In Khu 2 ({data.khu2.rows.length} BN)
            </button>
            <button
              type="button"
              onClick={() => update({ scope: 'room', selectedRoom: activeRoom })}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.scope === 'room'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Theo từng phòng
            </button>

            {config.scope === 'room' && availableRooms.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pl-2 border-l border-slate-300">
                {availableRooms.map((room) => (
                  <button
                    key={room}
                    type="button"
                    onClick={() => update({ selectedRoom: room })}
                    className={`px-2.5 py-1 text-xs font-mono font-semibold rounded border transition-colors cursor-pointer ${
                      activeRoom === room
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {room}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Row 3: Checkboxes */}
          <div className="flex flex-wrap items-center gap-5 pt-0.5 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.showWritingLine}
                onChange={(e) => update({ showWritingLine: e.target.checked })}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>In dòng kẻ ghi giờ tiêm thực tế</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.showSignatureBlock}
                onChange={(e) => update({ showSignatureBlock: e.target.checked })}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Khung chữ ký điều dưỡng</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.includeReconcile}
                onChange={(e) => update({ includeReconcile: e.target.checked })}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Kèm bảng đối chiếu y lệnh</span>
            </label>
          </div>
        </div>

        {/* Live Paper Preview Canvas */}
        <div className="flex-1 overflow-y-auto bg-slate-200/80 p-4 sm:p-6">
          <div
            className={`mx-auto space-y-6 transition-all ${
              config.orientation === 'landscape' ? 'max-w-[1140px]' : 'max-w-[780px]'
            }`}
          >
            {previewLedgers.map((ledger, idx) => (
              <div key={ledger.zone + ledger.title} className="shadow-md rounded-md overflow-hidden">
                <InjectionLedgerTable
                  ledger={ledger}
                  reportDate={reportDate}
                  hospitalName={hospitalName}
                  departmentName={departmentName}
                  template={config.template}
                  showWritingLine={config.showWritingLine}
                  showSignatureBlock={config.showSignatureBlock}
                  showPaperHeader
                  pageLabel={`Trang ${idx + 1}/${
                    previewLedgers.length + (config.includeReconcile ? 1 : 0)
                  }`}
                />
              </div>
            ))}

            {config.includeReconcile && (
              <div className="shadow-md rounded-md overflow-hidden">
                <ReconciliationTable
                  missingPatients={data.missingPatients}
                  orderBookPatients={data.orderBookPatients}
                  matchedCount={data.matchedCount}
                  file1TotalPatients={data.file1TotalPatients}
                  reportDate={reportDate}
                />
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="bg-white border-t border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 text-blue-800 font-medium">
              <Check className="w-3.5 h-3.5" />
              Khổ in:{' '}
              {config.orientation === 'landscape'
                ? 'A4 Landscape (Khổ ngang)'
                : 'A4 Portrait (Khổ đứng)'}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Không in menu hay thanh công cụ</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={onExecutePrint}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>IN SỔ THUỐC TIÊM</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
