import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { MissingPatientRow, OrderBookPatient } from '../types/clinical';

interface ReconciliationTableProps {
  missingPatients: MissingPatientRow[];
  orderBookPatients: OrderBookPatient[];
  matchedCount: number;
  file1TotalPatients: number;
  reportDate: string;
  searchQuery?: string;
}

export const ReconciliationTable: React.FC<ReconciliationTableProps> = ({
  missingPatients,
  orderBookPatients,
  matchedCount,
  file1TotalPatients,
  reportDate,
  searchQuery = '',
}) => {
  const query = searchQuery.trim().toLowerCase();
  const visibleMissing = query
    ? missingPatients.filter(
        (m) =>
          m.fullName.toLowerCase().includes(query) ||
          m.recordCode.toLowerCase().includes(query) ||
          m.drugDetails.toLowerCase().includes(query)
      )
    : missingPatients;

  return (
    <div className="ledger-sheet bg-white border border-slate-200 rounded-lg p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-3 mb-4 border-b border-slate-200">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            BẢNG ĐỐI CHIẾU Y LỆNH — TÌM BỆNH NHÂN BỊ SÓT
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            So sánh danh sách bệnh nhân có lĩnh thuốc dạng Lọ / Ống / Chai từ Sổ Y Lệnh (File 2) với Sổ Thuốc Tiêm (File 1) · Ngày {reportDate}
          </p>
        </div>

        <div className="text-xs text-slate-600 tabular-nums whitespace-nowrap">
          <span>Sổ Y Lệnh (Lọ/Ống/Chai): <strong className="text-slate-900">{orderBookPatients.length}</strong></span>
          <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
          <span>Đã có trong Sổ tiêm: <strong className="text-emerald-700">{matchedCount}</strong></span>
          <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
          <span>Sổ tiêm (File 1): <strong className="text-slate-900">{file1TotalPatients}</strong></span>
        </div>
      </div>

      {missingPatients.length === 0 ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-5 py-6 flex items-center gap-3.5 text-emerald-900"
        >
          <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
          <div>
            <p className="text-base font-bold">
              Khớp dữ liệu 100%: Không có bệnh nhân nào bị sót.
            </p>
            <p className="text-xs text-emerald-800 mt-1">
              Tất cả {orderBookPatients.length} bệnh nhân có lĩnh thuốc Lọ / Ống / Chai trong File 2 (soylenh) đều đã có tên trong Sổ thuốc tiêm (File 1).
            </p>
          </div>
        </div>
      ) : (
        <>
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 flex items-center gap-3 text-sm text-red-900"
          >
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0" />
            <p>
              Phát hiện <strong className="tabular-nums">{missingPatients.length}</strong> bệnh nhân có lĩnh thuốc tiêm (Lọ / Ống / Chai) trong Sổ Y Lệnh nhưng <strong>chưa có tên trong Sổ thuốc tiêm</strong>.
            </p>
          </div>

          {visibleMissing.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-md">
              Không tìm thấy kết quả phù hợp với từ khóa &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="ledger-scroll-container overflow-x-auto">
              <table className="ledger-table w-full border-collapse border border-slate-300 text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 text-slate-900">
                    <th
                      scope="col"
                      className="border border-slate-300 px-2.5 py-2.5 text-center font-bold w-12 tabular-nums"
                    >
                      STT
                    </th>
                    <th
                      scope="col"
                      className="border border-slate-300 px-3 py-2.5 text-left font-bold w-32"
                    >
                      Mã Bệnh Án
                    </th>
                    <th
                      scope="col"
                      className="border border-slate-300 px-3 py-2.5 text-left font-bold min-w-[180px]"
                    >
                      Tên Bệnh Nhân
                    </th>
                    <th
                      scope="col"
                      className="border border-slate-300 px-2.5 py-2.5 text-center font-bold w-16 tabular-nums"
                    >
                      Tuổi
                    </th>
                    <th
                      scope="col"
                      className="border border-slate-300 px-3 py-2.5 text-left font-bold min-w-[280px]"
                    >
                      Chi tiết thuốc (Lọ / Ống / Chai) đã lĩnh trong Sổ Y Lệnh
                    </th>
                    <th
                      scope="col"
                      className="border border-slate-300 px-3 py-2.5 text-center font-bold w-56"
                    >
                      Trạng thái cảnh báo
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleMissing.map((item, idx) => (
                    <tr
                      key={`${item.recordCode}-${item.fullName}-${idx}`}
                      className={`${
                        idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                      } hover:bg-red-50/30 transition-colors`}
                    >
                      <td className="border border-slate-300 px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-700 align-top">
                        {item.stt}
                      </td>
                      <td className="border border-slate-300 px-3 py-2.5 text-left font-mono tabular-nums text-slate-800 whitespace-nowrap align-top">
                        {item.recordCode || '—'}
                      </td>
                      <td className="border border-slate-300 px-3 py-2.5 text-left font-semibold text-slate-900 whitespace-nowrap align-top">
                        {item.fullName}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2.5 text-center font-mono tabular-nums text-slate-800 align-top">
                        {item.age || '—'}
                      </td>
                      <td className="border border-slate-300 px-3 py-2.5 text-left text-slate-800 leading-relaxed align-top">
                        {item.drugDetails}
                      </td>
                      <td className="border border-slate-300 px-3 py-2.5 text-center align-top">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          Chưa có trong Sổ thuốc tiêm
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};
