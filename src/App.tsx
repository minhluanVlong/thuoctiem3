import React, { useMemo, useState } from 'react';
import {
  Download,
  Printer,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import { FileDropZone, type SelectedFile } from './components/FileDropZone';
import { InjectionLedgerTable } from './components/InjectionLedgerTable';
import { ReconciliationTable } from './components/ReconciliationTable';
import { PrintPreviewModal, type PrintConfig } from './components/PrintPreviewModal';
import type { ParsedClinicalData, ZoneLedger } from './types/clinical';
import { processClinicalFiles } from './utils/vnptParser';
import { exportClinicalWorkbook } from './utils/excelExport';

type ActiveTab = 'khu1' | 'khu2' | 'reconcile';
type LayoutMode = 'tabs' | 'stacked';

export default function App() {
  const [file1, setFile1] = useState<SelectedFile | null>(null);
  const [file2, setFile2] = useState<SelectedFile | null>(null);
  const [data, setData] = useState<ParsedClinicalData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('khu1');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('tabs');
  const [searchQuery, setSearchQuery] = useState('');
  const [showHeaderEditor, setShowHeaderEditor] = useState(false);
  const [customDate, setCustomDate] = useState('');
  const [customHospital, setCustomHospital] = useState('');
  const [customDept, setCustomDept] = useState('');

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printConfig, setPrintConfig] = useState<PrintConfig>({
    template: 'matrix',
    orientation: 'landscape',
    scope: 'all',
    selectedRoom: '',
    showWritingLine: true,
    showSignatureBlock: true,
    includeReconcile: false,
  });

  const handleProcess = () => {
    if (!file1 || !file2) return;
    setError(null);
    setIsProcessing(true);

    try {
      const result = processClinicalFiles(
        { name: file1.name, buffer: file1.buffer },
        { name: file2.name, buffer: file2.buffer }
      );
      setData(result);
      setCustomDate(result.reportDate);
      setCustomHospital(result.hospitalName);
      setCustomDept(result.departmentName);
      setActiveTab('khu1');
      setSearchQuery('');
      setShowHeaderEditor(false);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Đã xảy ra lỗi không xác định khi đọc file Excel.';
      setError(message);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setData(null);
    setError(null);
    setSearchQuery('');
    setIsPrintModalOpen(false);
  };

  const handleExecutePrint = () => {
    window.print();
  };

  const handleExportExcel = () => {
    if (!data) return;
    exportClinicalWorkbook(data, customDate, customDept);
  };

  const effectiveDate = customDate.trim() || data?.reportDate || '';
  const effectiveHospital = customHospital.trim() || data?.hospitalName || '';
  const effectiveDept = customDept.trim() || data?.departmentName || '';

  const printLedgers = useMemo((): ZoneLedger[] => {
    if (!data) return [];
    if (printConfig.scope === 'khu1') return [data.khu1];
    if (printConfig.scope === 'khu2') return [data.khu2];
    if (printConfig.scope === 'room' && printConfig.selectedRoom) {
      const allRows = [...data.khu1.rows, ...data.khu2.rows].filter(
        (r) => r.roomCode === printConfig.selectedRoom
      );
      if (allRows.length === 0) return [];
      const isKhu1 = allRows[0].zone === 'KHU_1';
      const sourceCols = isKhu1 ? data.khu1.columns : data.khu2.columns;
      const activeCols = sourceCols.filter((col) =>
        allRows.some((r) => Boolean(r.doses[col.key]))
      );
      return [
        {
          zone: isKhu1 ? 'KHU_1' : 'KHU_2',
          title: `SỔ THUỐC TIÊM — PHÒNG ${printConfig.selectedRoom}`,
          subtitle: `${isKhu1 ? 'Khu 1' : 'Khu 2'} · Phòng ${printConfig.selectedRoom}`,
          columns: activeCols,
          rows: allRows.map((r, idx) => ({ ...r, stt: idx + 1 })),
        },
      ];
    }
    return [data.khu1, data.khu2];
  }, [data, printConfig.scope, printConfig.selectedRoom]);

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-900">
      <style>{`@media print { @page { size: A4 ${printConfig.orientation}; margin: 8mm 8mm 10mm 8mm; } }`}</style>

      {/* Top Navigation Bar — Clean 3-Zone Contract */}
      <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              if (data) setActiveTab('khu1');
            }}
            className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Sổ Thuốc Tiêm Lâm Sàng
          </a>

          {data ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => {
                  setLayoutMode('tabs');
                  setActiveTab('khu1');
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layoutMode === 'tabs' && activeTab === 'khu1'
                    ? 'border-teal-700 text-teal-800 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Khu 1 ({data.khu1.rows.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLayoutMode('tabs');
                  setActiveTab('khu2');
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layoutMode === 'tabs' && activeTab === 'khu2'
                    ? 'border-teal-700 text-teal-800 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Khu 2 ({data.khu2.rows.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLayoutMode('tabs');
                  setActiveTab('reconcile');
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  layoutMode === 'tabs' && activeTab === 'reconcile'
                    ? 'border-teal-700 text-teal-800 font-semibold'
                    : data.missingPatients.length > 0
                    ? 'border-transparent text-red-700 hover:text-red-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Đối chiếu ({data.missingPatients.length} sót)
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Đổi file khác
              </button>
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-500">
              <span className="whitespace-nowrap shrink-0">Khu 1 · Khu 2</span>
              <span className="whitespace-nowrap shrink-0">Chuẩn in A4 ngang</span>
              <span className="whitespace-nowrap shrink-0">Đối chiếu Y lệnh</span>
            </nav>
          )}

          <div className="flex items-center shrink-0">
            {data ? (
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>Xem &amp; In A4 Ngang</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!file1 || !file2 || isProcessing}
                onClick={handleProcess}
                className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  file1 && file2 && !isProcessing
                    ? 'bg-teal-700 hover:bg-teal-800 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                Tạo Sổ Thuốc Tiêm
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Upload Screen */}
      {!data && (
        <main className="no-print">
          <FileDropZone
            file1={file1}
            file2={file2}
            onSelectFile1={setFile1}
            onSelectFile2={setFile2}
            onProcess={handleProcess}
            error={error}
            isProcessing={isProcessing}
          />
        </main>
      )}

      {/* Workspace Screen */}
      {data && (
        <>
          <main className="no-print max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
            {data.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900 space-y-1">
                {data.warnings.map((w, i) => (
                  <p key={i} className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>
            )}

            {/* 4-Column Flat Clinical Summary Strip */}
            <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setLayoutMode('tabs');
                  setActiveTab('khu1');
                }}
                className="px-4 py-3.5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-500">
                  Khu 1 · HS1, HS2, P1–P5
                </div>
                <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-xl font-extrabold text-slate-900">
                    {data.khu1.rows.length}
                  </span>
                  <span className="text-xs text-slate-600">
                    bệnh nhân · {data.khu1.columns.length} loại thuốc
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLayoutMode('tabs');
                  setActiveTab('khu2');
                }}
                className="px-4 py-3.5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-500">
                  Khu 2 · P6–P7, LK, N1–N2
                </div>
                <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-xl font-extrabold text-slate-900">
                    {data.khu2.rows.length}
                  </span>
                  <span className="text-xs text-slate-600">
                    bệnh nhân · {data.khu2.columns.length} loại thuốc
                  </span>
                </div>
              </button>

              <div className="px-4 py-3.5">
                <div className="text-xs font-medium text-slate-500">
                  Sổ Y Lệnh (Lọ / Ống / Chai)
                </div>
                <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-xl font-extrabold text-slate-900">
                    {data.orderBookPatients.length}
                  </span>
                  <span className="text-xs text-slate-600">
                    bệnh nhân có lĩnh thuốc tiêm
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setLayoutMode('tabs');
                  setActiveTab('reconcile');
                }}
                className={`px-4 py-3.5 text-left transition-colors cursor-pointer ${
                  data.missingPatients.length > 0
                    ? 'bg-red-50/70 hover:bg-red-50'
                    : 'hover:bg-slate-50/80'
                }`}
              >
                <div className="text-xs font-medium text-slate-500">
                  Đối chiếu sót y lệnh
                </div>
                <div className="mt-1 flex items-center gap-2 tabular-nums">
                  {data.missingPatients.length === 0 ? (
                    <>
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span className="text-sm font-bold text-emerald-800">
                        Khớp 100% (0 sót)
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
                      <span className="text-xl font-extrabold text-red-700">
                        {data.missingPatients.length}
                      </span>
                      <span className="text-xs font-semibold text-red-800">
                        BN chưa có trong sổ
                      </span>
                    </>
                  )}
                </div>
              </button>
            </div>

            {/* Streamlined Single-Row Action Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                {/* Search */}
                <div className="relative w-full lg:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm tên BN, phòng, giường..."
                    aria-label="Tìm kiếm bệnh nhân hoặc phòng giường"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                  />
                </div>

                {/* Right Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowHeaderEditor((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showHeaderEditor
                        ? 'bg-teal-50 text-teal-900 border-teal-300'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>Tiêu đề trang in</span>
                  </button>

                  <div className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setLayoutMode('tabs')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        layoutMode === 'tabs'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Theo Tab
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayoutMode('stacked')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        layoutMode === 'stacked'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Hiển thị nối tiếp
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Xuất Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Tải lại file</span>
                  </button>
                </div>
              </div>

              {/* Collapsible Header Editor */}
              {showHeaderEditor && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-medium whitespace-nowrap">Ngày lập sổ:</span>
                    <input
                      type="text"
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md text-slate-900 w-28 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-medium whitespace-nowrap">Tên Bệnh viện / TTYT:</span>
                    <input
                      type="text"
                      value={customHospital}
                      onChange={(e) => setCustomHospital(e.target.value)}
                      placeholder="Nhập tên đơn vị..."
                      className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-900 w-56 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-medium whitespace-nowrap">Khoa lâm sàng:</span>
                    <input
                      type="text"
                      value={customDept}
                      onChange={(e) => setCustomDept(e.target.value)}
                      placeholder="Nhập tên khoa..."
                      className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-900 w-56 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:bg-white"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Section Tabs */}
            {layoutMode === 'tabs' && (
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/80 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setActiveTab('khu1')}
                  className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'khu1'
                      ? 'bg-white text-teal-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Phần 1A · Khu 1 ({data.khu1.rows.length} BN)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('khu2')}
                  className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'khu2'
                      ? 'bg-white text-teal-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Phần 1B · Khu 2 ({data.khu2.rows.length} BN)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('reconcile')}
                  className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    activeTab === 'reconcile'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : data.missingPatients.length > 0
                      ? 'text-red-700 hover:text-red-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Phần 2 · Đối chiếu Y lệnh</span>
                  {data.missingPatients.length > 0 ? (
                    <span className="font-mono tabular-nums text-red-700">
                      ({data.missingPatients.length} sót)
                    </span>
                  ) : (
                    <span className="font-mono tabular-nums text-emerald-700">(0 sót)</span>
                  )}
                </button>
              </div>
            )}

            {/* Screen Content */}
            {layoutMode === 'tabs' ? (
              <div>
                {activeTab === 'khu1' && (
                  <InjectionLedgerTable
                    ledger={data.khu1}
                    reportDate={effectiveDate}
                    hospitalName={effectiveHospital}
                    departmentName={effectiveDept}
                    searchQuery={searchQuery}
                    template={printConfig.template}
                    showWritingLine={printConfig.showWritingLine}
                    showSignatureBlock={false}
                  />
                )}
                {activeTab === 'khu2' && (
                  <InjectionLedgerTable
                    ledger={data.khu2}
                    reportDate={effectiveDate}
                    hospitalName={effectiveHospital}
                    departmentName={effectiveDept}
                    searchQuery={searchQuery}
                    template={printConfig.template}
                    showWritingLine={printConfig.showWritingLine}
                    showSignatureBlock={false}
                  />
                )}
                {activeTab === 'reconcile' && (
                  <ReconciliationTable
                    missingPatients={data.missingPatients}
                    orderBookPatients={data.orderBookPatients}
                    matchedCount={data.matchedCount}
                    file1TotalPatients={data.file1TotalPatients}
                    reportDate={effectiveDate}
                    searchQuery={searchQuery}
                  />
                )}
              </div>
            ) : (
              <div className="space-y-8">
                <InjectionLedgerTable
                  ledger={data.khu1}
                  reportDate={effectiveDate}
                  hospitalName={effectiveHospital}
                  departmentName={effectiveDept}
                  searchQuery={searchQuery}
                  template={printConfig.template}
                  showWritingLine={printConfig.showWritingLine}
                  showSignatureBlock={false}
                />
                <InjectionLedgerTable
                  ledger={data.khu2}
                  reportDate={effectiveDate}
                  hospitalName={effectiveHospital}
                  departmentName={effectiveDept}
                  searchQuery={searchQuery}
                  template={printConfig.template}
                  showWritingLine={printConfig.showWritingLine}
                  showSignatureBlock={false}
                />
                <ReconciliationTable
                  missingPatients={data.missingPatients}
                  orderBookPatients={data.orderBookPatients}
                  matchedCount={data.matchedCount}
                  file1TotalPatients={data.file1TotalPatients}
                  reportDate={effectiveDate}
                  searchQuery={searchQuery}
                />
              </div>
            )}
          </main>

          <PrintPreviewModal
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
            data={data}
            hospitalName={effectiveHospital}
            departmentName={effectiveDept}
            reportDate={effectiveDate}
            config={printConfig}
            onChangeConfig={setPrintConfig}
            onExecutePrint={handleExecutePrint}
          />

          <section className="hidden print:block" aria-label="Bản in A4">
            {printLedgers.map((ledger, idx) => (
              <div
                key={`print-${ledger.zone}-${idx}`}
                className={idx > 0 ? 'print-break-before' : ''}
              >
                <InjectionLedgerTable
                  ledger={ledger}
                  reportDate={effectiveDate}
                  hospitalName={effectiveHospital}
                  departmentName={effectiveDept}
                  isPrintBlock
                  template={printConfig.template}
                  showWritingLine={printConfig.showWritingLine}
                  showSignatureBlock={printConfig.showSignatureBlock}
                  showPaperHeader
                  pageLabel={`Trang ${idx + 1}/${
                    printLedgers.length + (printConfig.includeReconcile ? 1 : 0)
                  }`}
                />
              </div>
            ))}

            {printConfig.includeReconcile && (
              <div className={printLedgers.length > 0 ? 'print-break-before' : ''}>
                <ReconciliationTable
                  missingPatients={data.missingPatients}
                  orderBookPatients={data.orderBookPatients}
                  matchedCount={data.matchedCount}
                  file1TotalPatients={data.file1TotalPatients}
                  reportDate={effectiveDate}
                />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
