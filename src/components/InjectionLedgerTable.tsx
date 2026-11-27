import React from 'react';
import type { ZoneLedger } from '../types/clinical';

export type PrintTemplateType = 'matrix' | 'standard' | 'detail';

interface InjectionLedgerTableProps {
  ledger: ZoneLedger;
  reportDate: string;
  hospitalName?: string;
  departmentName: string;
  searchQuery?: string;
  isPrintBlock?: boolean;
  template?: PrintTemplateType;
  showWritingLine?: boolean;
  showSignatureBlock?: boolean;
  showPaperHeader?: boolean;
  pageLabel?: string;
}

const TEMPLATE_LABELS: Record<PrintTemplateType, string> = {
  matrix: 'SỔ TIÊM MA TRẬN Ô LY',
  standard: 'SỔ 4 CỘT CHUẨN Y KHOA',
  detail: 'DANH SÁCH CHI TIẾT',
};

export const InjectionLedgerTable: React.FC<InjectionLedgerTableProps> = ({
  ledger,
  reportDate,
  hospitalName = '',
  departmentName,
  searchQuery = '',
  isPrintBlock = false,
  template = 'matrix',
  showWritingLine = true,
  showSignatureBlock = false,
  showPaperHeader = true,
  pageLabel,
}) => {
  const query = searchQuery.trim().toLowerCase();
  const visibleRows = query
    ? ledger.rows.filter(
        (r) =>
          r.fullName.toLowerCase().includes(query) ||
          r.roomCode.toLowerCase().includes(query) ||
          r.bedDisplay.toLowerCase().includes(query)
      )
    : ledger.rows;

  const zoneShortLabel = ledger.zone === 'KHU_1' ? 'KHU 1' : 'KHU 2';
  const todayStr = (() => {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}/${d.getFullYear()}`;
  })();

  // Build detail rows when template === 'detail'
  const detailItems =
    template === 'detail'
      ? visibleRows.flatMap((patient) =>
          ledger.columns
            .filter((col) => Boolean(patient.doses[col.key]))
            .map((col) => ({
              patient,
              col,
              dose: patient.doses[col.key],
              notes: patient.rawNotes[col.key]?.join('; ') || '',
            }))
        )
      : [];

  return (
    <div
      className={`ledger-sheet bg-white ${
        isPrintBlock
          ? 'border border-slate-300 rounded-md p-5 sm:p-6'
          : 'border border-slate-200 rounded-xl p-4 sm:p-5'
      }`}
    >
      {/* Formal Clinical Paper Header */}
      {showPaperHeader ? (
        <div className="mb-4">
          <div className="flex items-start justify-between gap-4 pb-2.5 border-b-2 border-slate-900">
            <div className="text-left">
              {hospitalName && (
                <div className="text-[11px] sm:text-xs font-medium uppercase tracking-wide text-slate-700">
                  {hospitalName}
                </div>
              )}
              <div className="text-xs sm:text-sm font-bold uppercase tracking-wide text-slate-900">
                {departmentName || 'KHOA LÂM SÀNG'}
              </div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                {ledger.subtitle}
              </div>
            </div>

            <div className="text-right text-[11px] text-slate-700 tabular-nums shrink-0 leading-snug">
              <div>
                Mẫu: <strong className="text-slate-900">{TEMPLATE_LABELS[template]}</strong>
              </div>
              <div>
                Phạm vi: <strong className="text-slate-900">{zoneShortLabel}</strong>
                {pageLabel ? ` · ${pageLabel}` : ''}
              </div>
              <div>Ngày in: {todayStr}</div>
            </div>
          </div>

          <div className="text-center mt-3 mb-2">
            <h2 className="text-base sm:text-lg font-extrabold uppercase tracking-tight text-slate-900">
              {ledger.title}
            </h2>
            <p className="text-xs italic text-slate-700 mt-0.5 tabular-nums">
              Ngày lập sổ: {reportDate || '................................'} · Tổng BN:{' '}
              {ledger.rows.length} · Số cột thuốc: {ledger.columns.length}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-3 mb-3 border-b border-slate-300">
          <div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                {ledger.title}
              </h2>
              <span className="text-xs sm:text-sm font-mono font-semibold text-slate-800 tabular-nums">
                Ngày: {reportDate}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {departmentName ? `${departmentName} · ` : ''}
              {ledger.subtitle}
            </p>
          </div>
          <div className="text-xs text-slate-600 tabular-nums whitespace-nowrap">
            <span>
              Tổng bệnh nhân: <strong className="text-slate-900">{ledger.rows.length}</strong>
            </span>
            <span className="mx-2 text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>
              Số cột thuốc: <strong className="text-slate-900">{ledger.columns.length}</strong>
            </span>
          </div>
        </div>
      )}

      {ledger.rows.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded">
          Không có bệnh nhân có thuốc tiêm thuộc khu vực này trong File 1.
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded">
          Không tìm thấy bệnh nhân phù hợp với từ khóa &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : template === 'matrix' ? (
        /* TEMPLATE 1: SỔ TIÊM MA TRẬN Ô LY (chuẩn mẫu sổ tay & bản in A4 ngang) */
        <div>
          {!isPrintBlock && ledger.columns.length > 5 && (
            <p className="no-print text-[11px] text-slate-500 mb-1.5">
              Cố định cột <strong className="text-slate-700">TT · Họ và tên · Tuổi · Phòng</strong> · Kéo thanh cuộn ngang bên dưới để xem đủ {ledger.columns.length} cột thuốc
            </p>
          )}
          <div className="ledger-scroll-container overflow-x-auto pb-1.5">
            <table className="ledger-table w-full border-collapse border border-slate-800 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th
                    scope="col"
                    className={`border border-slate-800 px-1 py-2 text-center font-bold w-[36px] min-w-[36px] max-w-[36px] tabular-nums align-middle bg-slate-100 ${
                      !isPrintBlock ? 'sticky-col sticky left-0 z-20' : ''
                    }`}
                  >
                    TT
                  </th>
                  <th
                    scope="col"
                    className={`border border-slate-800 px-2.5 py-2 text-left font-bold w-[172px] min-w-[172px] max-w-[172px] align-middle bg-slate-100 ${
                      !isPrintBlock ? 'sticky-col sticky left-[36px] z-20' : ''
                    }`}
                  >
                    Họ và tên người bệnh
                  </th>
                  <th
                    scope="col"
                    className={`border border-slate-800 px-1 py-2 text-center font-bold w-[48px] min-w-[48px] max-w-[48px] tabular-nums align-middle bg-slate-100 ${
                      !isPrintBlock ? 'sticky-col sticky left-[208px] z-20' : ''
                    }`}
                  >
                    Tuổi
                  </th>
                  <th
                    scope="col"
                    className={`border border-slate-800 px-1 py-2 text-center font-bold w-[58px] min-w-[58px] max-w-[58px] align-middle bg-slate-100 ${
                      !isPrintBlock
                        ? 'sticky-col sticky left-[256px] z-20 border-r-2 border-r-slate-700 shadow-[3px_0_6px_-2px_rgba(15,23,42,0.14)]'
                        : ''
                    }`}
                  >
                    <div className="leading-tight">Phòng</div>
                    <div className="text-[10px] font-medium text-slate-600 leading-tight mt-0.5">
                      Giường
                    </div>
                  </th>
                  {ledger.columns.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      title={col.fullName}
                      className="border border-slate-800 px-1.5 py-1.5 text-center align-middle min-w-[82px] bg-slate-100"
                    >
                      <div className="font-bold text-slate-900 leading-tight break-words">
                        {col.shortName}
                      </div>
                      {col.route && (
                        <div className="mt-0.5 font-mono text-[10px] font-semibold text-slate-700 tracking-wide">
                          {col.route}
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((patient, index) => {
                  const isEven = index % 2 === 1;
                  const rowBg = isEven ? 'bg-slate-50' : 'bg-white';
                  return (
                    <tr
                      key={`${isPrintBlock ? 'print-' : ''}${patient.id}`}
                      className={`${rowBg} hover:bg-cyan-50 transition-colors group`}
                    >
                      <td
                        className={`border border-slate-800 px-1 py-1.5 text-center font-mono tabular-nums text-slate-700 align-middle w-[36px] min-w-[36px] max-w-[36px] ${rowBg} group-hover:bg-cyan-50 ${
                          !isPrintBlock ? 'sticky-col sticky left-0 z-10' : ''
                        }`}
                      >
                        {patient.stt}
                      </td>
                      <td
                        title={patient.fullName}
                        className={`border border-slate-800 px-2.5 py-1.5 text-left font-bold text-slate-900 align-middle w-[172px] min-w-[172px] max-w-[172px] truncate ${rowBg} group-hover:bg-cyan-50 ${
                          !isPrintBlock ? 'sticky-col sticky left-[36px] z-10' : ''
                        }`}
                      >
                        {patient.fullName}
                      </td>
                      <td
                        className={`border border-slate-800 px-1 py-1.5 text-center font-mono tabular-nums text-slate-800 align-middle w-[48px] min-w-[48px] max-w-[48px] ${rowBg} group-hover:bg-cyan-50 ${
                          !isPrintBlock ? 'sticky-col sticky left-[208px] z-10' : ''
                        }`}
                      >
                        {patient.ageDisplay}
                      </td>
                      <td
                        className={`border border-slate-800 px-1 py-1 text-center align-middle w-[58px] min-w-[58px] max-w-[58px] ${rowBg} group-hover:bg-cyan-50 ${
                          !isPrintBlock
                            ? 'sticky-col sticky left-[256px] z-10 border-r-2 border-r-slate-700 shadow-[3px_0_6px_-2px_rgba(15,23,42,0.14)]'
                            : ''
                        }`}
                      >
                        <div className="font-bold text-slate-900 leading-tight">
                          {patient.roomCode}
                        </div>
                        {patient.bedDisplay && (
                          <div className="font-mono tabular-nums text-[11px] text-slate-700 leading-tight border-t border-dotted border-slate-400 mt-0.5 pt-0.5">
                            {patient.bedDisplay}
                          </div>
                        )}
                      </td>

                      {ledger.columns.map((col) => {
                        const dose = patient.doses[col.key];
                        const orderHours = patient.hours?.[col.key] || '';
                        const notes = patient.rawNotes[col.key];
                        const isSpecialDose = Boolean(
                          dose &&
                            (dose.includes('/') ||
                              dose.toLowerCase().includes('ml') ||
                              dose.toLowerCase().includes('s:') ||
                              dose.length > 6)
                        );
                        return (
                          <td
                            key={col.key}
                            title={notes?.join(' | ') || undefined}
                            className="border border-slate-800 p-0 align-middle min-w-[82px]"
                          >
                            {dose ? (
                              <div
                                className={`flex flex-col ${
                                  showWritingLine ? 'min-h-[44px]' : 'py-1.5'
                                }`}
                              >
                                <div className="px-1.5 pt-1 pb-0.5 text-center leading-tight">
                                  <div
                                    className={`font-mono font-bold text-[12px] tabular-nums ${
                                      isSpecialDose
                                        ? 'text-blue-800 print:text-black'
                                        : 'text-slate-900'
                                    }`}
                                  >
                                    {dose}
                                  </div>
                                  {orderHours && (
                                    <div className="font-mono font-bold text-[11px] text-red-600 tabular-nums mt-0.5">
                                      {orderHours}
                                    </div>
                                  )}
                                </div>
                                {showWritingLine && (
                                  <div
                                    className="mt-auto border-t border-dashed border-slate-400 h-4"
                                    aria-label="Ô trống ghi giờ tiêm thực tế"
                                  />
                                )}
                              </div>
                            ) : (
                              <div
                                className={`${
                                  showWritingLine ? 'min-h-[44px]' : 'py-1.5'
                                } flex items-center justify-center text-slate-300 select-none`}
                              >
                                ·
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : template === 'standard' ? (
        /* TEMPLATE 2: SỔ 4 CỘT CHUẨN Y KHOA (Tên | Tuổi | Phòng | Thuốc) */
        <div className="ledger-scroll-container overflow-x-auto">
          <table className="ledger-table w-full border-collapse border border-slate-800 text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-2 text-center font-bold w-10 tabular-nums">
                  TT
                </th>
                <th className="border border-slate-800 px-3 py-2 text-left font-bold min-w-[180px]">
                  Họ và tên người bệnh
                </th>
                <th className="border border-slate-800 px-2 py-2 text-center font-bold w-14 tabular-nums">
                  Tuổi
                </th>
                <th className="border border-slate-800 px-2 py-2 text-center font-bold w-20">
                  Phòng / Giường
                </th>
                <th className="border border-slate-800 px-3 py-2 text-left font-bold">
                  Y lệnh thuốc tiêm &amp; Giờ thực hiện
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((patient, index) => {
                const meds = ledger.columns.filter((c) => Boolean(patient.doses[c.key]));
                return (
                  <tr
                    key={`${isPrintBlock ? 'print-std-' : ''}${patient.id}`}
                    className={index % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}
                  >
                    <td className="border border-slate-800 px-2 py-2 text-center font-mono tabular-nums align-top">
                      {patient.stt}
                    </td>
                    <td className="border border-slate-800 px-3 py-2 font-bold text-slate-900 whitespace-nowrap align-top">
                      {patient.fullName}
                    </td>
                    <td className="border border-slate-800 px-2 py-2 text-center font-mono tabular-nums align-top">
                      {patient.ageDisplay}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-center align-top">
                      <div className="font-bold text-slate-900">{patient.roomCode}</div>
                      {patient.bedDisplay && (
                        <div className="font-mono text-[11px] text-slate-700">
                          G.{patient.bedDisplay}
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-800 px-3 py-2 align-top">
                      <div className="space-y-1.5">
                        {meds.map((col) => (
                          <div
                            key={col.key}
                            className="flex items-baseline justify-between gap-4 border-b border-dotted border-slate-300 last:border-b-0 pb-1 last:pb-0"
                          >
                            <div>
                              <span className="font-semibold text-slate-900">
                                {col.shortName}
                              </span>
                              {col.route && (
                                <span className="ml-1.5 font-mono text-[11px] text-slate-600">
                                  ({col.route})
                                </span>
                              )}
                              <span className="ml-2 font-mono font-bold text-slate-900">
                                — {patient.doses[col.key]}
                              </span>
                              {patient.hours?.[col.key] && (
                                <span className="ml-2 font-mono font-semibold text-red-600 text-[11px]">
                                  [{patient.hours[col.key]}]
                                </span>
                              )}
                            </div>
                            {showWritingLine && (
                              <span className="text-[11px] text-slate-400 font-mono whitespace-nowrap">
                                Giờ tiêm: .........................
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* TEMPLATE 3: DANH SÁCH CHI TIẾT */
        <div className="ledger-scroll-container overflow-x-auto">
          <table className="ledger-table w-full border-collapse border border-slate-800 text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-800 px-2 py-2 text-center font-bold w-10 tabular-nums">
                  STT
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-left font-bold">
                  Họ và tên người bệnh
                </th>
                <th className="border border-slate-800 px-2 py-2 text-center font-bold w-12 tabular-nums">
                  Tuổi
                </th>
                <th className="border border-slate-800 px-2 py-2 text-center font-bold w-16">
                  Phòng
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-left font-bold">
                  Tên thuốc (VNPT-HIS)
                </th>
                <th className="border border-slate-800 px-2 py-2 text-center font-bold w-16">
                  Đường dùng
                </th>
                <th className="border border-slate-800 px-2 py-2 text-center font-bold w-24">
                  Liều / Cữ
                </th>
                <th className="border border-slate-800 px-2.5 py-2 text-left font-bold">
                  Ghi chú / Giờ thực hiện
                </th>
              </tr>
            </thead>
            <tbody>
              {detailItems.map((item, idx) => (
                <tr
                  key={`${item.patient.id}-${item.col.key}-${idx}`}
                  className={idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'}
                >
                  <td className="border border-slate-800 px-2 py-1.5 text-center font-mono tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-800 px-2.5 py-1.5 font-semibold text-slate-900 whitespace-nowrap">
                    {item.patient.fullName}
                  </td>
                  <td className="border border-slate-800 px-2 py-1.5 text-center font-mono tabular-nums">
                    {item.patient.ageDisplay}
                  </td>
                  <td className="border border-slate-800 px-2 py-1.5 text-center">
                    <span className="font-bold">{item.patient.roomCode}</span>
                    {item.patient.bedDisplay ? `/${item.patient.bedDisplay}` : ''}
                  </td>
                  <td className="border border-slate-800 px-2.5 py-1.5 text-slate-900">
                    {item.col.fullName}
                  </td>
                  <td className="border border-slate-800 px-2 py-1.5 text-center font-mono font-semibold">
                    {item.col.route || '—'}
                  </td>
                  <td className="border border-slate-800 px-2 py-1.5 text-center font-mono font-bold">
                    {item.dose}
                  </td>
                  <td className="border border-slate-800 px-2.5 py-1.5 text-slate-600">
                    {item.notes || (showWritingLine ? '......................' : '')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Optional Nurse Signature Footer */}
      {showSignatureBlock && visibleRows.length > 0 && (
        <div className="mt-5 pt-3 grid grid-cols-2 gap-8 text-center text-xs text-slate-900 break-inside-avoid">
          <div>
            <p className="font-bold uppercase">Điều dưỡng lập sổ</p>
            <p className="italic text-[11px] text-slate-600 mt-0.5">(Ký và ghi rõ họ tên)</p>
            <div className="h-14" />
          </div>
          <div>
            <p className="font-bold uppercase">Điều dưỡng thực hiện / kiểm tra</p>
            <p className="italic text-[11px] text-slate-600 mt-0.5">(Ký và ghi rõ họ tên)</p>
            <div className="h-14" />
          </div>
        </div>
      )}
    </div>
  );
};
