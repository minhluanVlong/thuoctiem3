import * as XLSX from 'xlsx';
import type { ParsedClinicalData, ZoneLedger } from '../types/clinical';

function buildZoneSheet(
  ledger: ZoneLedger,
  reportDate: string,
  departmentName: string
): XLSX.WorkSheet {
  const rows: (string | number)[][] = [];

  const headerTitle = departmentName
    ? `${ledger.title} — ${departmentName}`
    : ledger.title;

  rows.push([headerTitle]);
  rows.push([`Ngày lập sổ: ${reportDate}`]);
  rows.push([]);

  const tableHeaders = [
    'TT',
    'Họ và tên',
    'Tuổi',
    'Phòng / Giường',
    ...ledger.columns.map((col) =>
      col.route ? `${col.shortName}\n(${col.route})` : col.shortName
    ),
  ];
  rows.push(tableHeaders);

  if (ledger.rows.length === 0) {
    rows.push(['', 'Không có bệnh nhân trong khu vực này']);
  } else {
    for (const p of ledger.rows) {
      const roomBed = p.bedDisplay
        ? `${p.roomCode}\nGiường ${p.bedDisplay}`
        : p.roomCode;
      const rowData: (string | number)[] = [
        p.stt,
        p.fullName,
        p.ageDisplay,
        roomBed,
        ...ledger.columns.map((col) => {
          const dose = p.doses[col.key] || '';
          const hrs = p.hours?.[col.key] || '';
          if (!dose) return '';
          return hrs ? `${dose}\n${hrs}` : dose;
        }),
      ];
      rows.push(rowData);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Set column widths for clean readability
  const colWidths: XLSX.ColInfo[] = [
    { wch: 5 },  // TT
    { wch: 26 }, // Họ và tên
    { wch: 8 },  // Tuổi
    { wch: 14 }, // Phòng / Giường
    ...ledger.columns.map((col) => ({
      wch: Math.max(14, col.shortName.length + 4),
    })),
  ];
  ws['!cols'] = colWidths;

  // Set page setup for A4 Landscape printing in Excel
  ws['!pageSetup'] = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToWidth: 1,
    fitToHeight: 0,
  };

  return ws;
}

function buildReconciliationSheet(data: ParsedClinicalData): XLSX.WorkSheet {
  const rows: (string | number)[][] = [];

  rows.push(['BẢNG ĐỐI CHIẾU Y LỆNH — PHÁT HIỆN BỆNH NHÂN BỊ SÓT']);
  rows.push([
    `Ngày: ${data.reportDate}${data.departmentName ? ` | ${data.departmentName}` : ''}`,
  ]);
  rows.push([
    `Tổng BN lĩnh thuốc tiêm (File 2): ${data.orderBookPatients.length} | Đã khớp (File 1): ${data.matchedCount} | Chưa có trong sổ: ${data.missingPatients.length}`,
  ]);
  rows.push([]);

  rows.push([
    'STT',
    'Mã Bệnh Án',
    'Tên Bệnh Nhân',
    'Tuổi',
    'Chi tiết thuốc (Lọ / Ống / Chai) đã lĩnh trong Sổ Y Lệnh',
    'Trạng thái cảnh báo',
  ]);

  if (data.missingPatients.length === 0) {
    rows.push([
      '',
      '',
      'Khớp dữ liệu 100%: Không có bệnh nhân nào bị sót.',
      '',
      '',
      'Đạt đối chiếu',
    ]);
  } else {
    for (const item of data.missingPatients) {
      rows.push([
        item.stt,
        item.recordCode,
        item.fullName,
        item.age,
        item.drugDetails,
        'Chưa có trong Sổ thuốc tiêm',
      ]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 26 },
    { wch: 8 },
    { wch: 56 },
    { wch: 28 },
  ];

  ws['!pageSetup'] = {
    paperSize: 9,
    orientation: 'landscape',
    fitToWidth: 1,
    fitToHeight: 0,
  };

  return ws;
}

export function exportClinicalWorkbook(
  data: ParsedClinicalData,
  customDate?: string,
  customDept?: string
): void {
  const reportDate = customDate?.trim() || data.reportDate;
  const deptName = customDept?.trim() || data.departmentName;

  const wb = XLSX.utils.book_new();
  const wsKhu1 = buildZoneSheet(data.khu1, reportDate, deptName);
  const wsKhu2 = buildZoneSheet(data.khu2, reportDate, deptName);
  const wsReconcile = buildReconciliationSheet({
    ...data,
    reportDate,
    departmentName: deptName,
  });

  XLSX.utils.book_append_sheet(wb, wsKhu1, 'Khu_1');
  XLSX.utils.book_append_sheet(wb, wsKhu2, 'Khu_2');
  XLSX.utils.book_append_sheet(wb, wsReconcile, 'Doi_Chieu_Sot');

  const safeDate = reportDate.replace(/[\/\\:]/g, '-');
  const filename = `So_Thuoc_Tiem_VNPT_${safeDate}.xlsx`;
  XLSX.writeFile(wb, filename);
}
