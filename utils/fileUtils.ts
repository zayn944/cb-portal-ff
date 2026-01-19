
/**
 * Smart File Preparation for the Universal Viewer
 */

declare const XLSX: any;

export interface PreviewData {
  name: string;
  type: 'image' | 'pdf' | 'excel' | 'text' | 'unsupported';
  content: string; // Blob URL or HTML string
  originalData?: string;
  originalType?: string;
}

/**
 * Prepares a file for the internal portal previewer.
 */
export const prepareFilePreview = async (file?: { name: string, data: string, type: string }): Promise<PreviewData | null> => {
  if (!file || !file.data) return null;

  try {
    const fileNameLower = file.name.toLowerCase();
    const isExcel = file.type.includes('spreadsheet') || file.type.includes('excel') || 
                    fileNameLower.endsWith('.xlsx') || fileNameLower.endsWith('.xls') || fileNameLower.endsWith('.csv');
    const isPDF = file.type === 'application/pdf' || fileNameLower.endsWith('.pdf');
    const isImage = file.type.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|tiff|tif|bmp|svg)$/i.test(file.name);

    // 1. Handle Excel Conversion to HTML for Internal Viewing
    if (isExcel && typeof XLSX !== 'undefined') {
      try {
        const parts = file.data.split(';base64,');
        const bstr = window.atob(parts[1]);
        const workbook = XLSX.read(bstr, { type: 'binary' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const htmlTable = XLSX.utils.sheet_to_html(worksheet);

        return {
          name: file.name,
          type: 'excel',
          content: htmlTable,
          originalData: file.data
        };
      } catch (e) {
        console.error("Excel conversion error", e);
      }
    }

    // 2. Handle PDF/Image via Blob URLs
    const parts = file.data.split(';base64,');
    const contentType = parts[0].split(':')[1] || file.type;
    const raw = window.atob(parts[1]);
    const uInt8Array = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; ++i) uInt8Array[i] = raw.charCodeAt(i);
    const blob = new Blob([uInt8Array], { type: contentType });
    const url = URL.createObjectURL(blob);

    return {
      name: file.name,
      type: isPDF ? 'pdf' : (isImage ? 'image' : 'unsupported'),
      content: url,
      originalData: file.data,
      originalType: file.type
    };

  } catch (error) {
    console.error("File preparation failed:", error);
    return null;
  }
};
