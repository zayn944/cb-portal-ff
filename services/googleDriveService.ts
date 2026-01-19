
import { RawRow, DriveConfig } from '../types';

/**
 * Service to handle Google Drive and Folder Polling integrations.
 */

export const getDriveFileUrl = (input: string): string => {
  if (!input) return '';
  const trimmed = input.trim();
  
  // Basic URL formatting
  let url = trimmed;
  if (!trimmed.includes('/pub?output=xlsx') && !trimmed.includes('export?format=xlsx') && !trimmed.includes('/exec')) {
    const idMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (idMatch) {
      url = `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=xlsx`;
    } else if (/^[a-zA-Z0-9-_]+$/.test(trimmed)) {
      url = `https://docs.google.com/spreadsheets/d/${trimmed}/export?format=xlsx`;
    }
  }

  // ADD CACHE BUSTER - CRITICAL for Live Watching
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}_cb=${Date.now()}`;
};

export const fetchDriveFile = async (input: string, fileName: string = 'cloud_sync.xlsx'): Promise<{file: File, timestamp: number} | null> => {
  if (!input || input.length < 5) return null;
  
  const url = getDriveFileUrl(input);
  const isBridge = url.includes('/exec');

  try {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      cache: 'no-store'
    });
    
    if (!response.ok) {
      const errorMsg = isBridge 
        ? `Bridge script returned status ${response.status}. Deployment might be private.`
        : `Drive link returned status ${response.status}. Ensure file is 'Published to Web'.`;
      throw new Error(errorMsg);
    }

    if (isBridge) {
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('text/html')) {
        throw new Error("Identity Verification Required: Received an HTML login page. Use the 'Web App' URL from the 'Deploy' menu (set to 'Anyone').");
      }

      const result = await response.json();
      if (result.error) throw new Error(result.error);
      
      const byteCharacters = atob(result.data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: result.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      return {
        file: new File([blob], result.name || fileName, { type: blob.type }),
        timestamp: result.updated || Date.now()
      };
    }

    const blob = await response.blob();
    return {
      file: new File([blob], fileName, { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      }),
      timestamp: Date.now()
    };
  } catch (error: any) {
    console.error(`[Watcher] Error for ${fileName}:`, error.message);
    throw error;
  }
};

/**
 * Specialized fetch for the Evidence Bridge which might return multiple files.
 */
export const fetchEvidenceBridge = async (url: string): Promise<Array<{name: string, data: string, type: string, updated: number}> | null> => {
  if (!url) return null;
  const finalUrl = `${url}${url.includes('?') ? '&' : '?'}_cb=${Date.now()}`;
  
  try {
    const response = await fetch(finalUrl, { redirect: 'follow' });
    if (!response.ok) return null;
    const result = await response.json();
    if (result.error) return null;
    
    // The evidence bridge script returns an array of file objects
    return Array.isArray(result) ? result : [result];
  } catch (e) {
    return null;
  }
};

const DRIVE_CONFIG_KEY = 'chargeback_portal_drive_config_v1';

export const saveDriveConfig = (config: DriveConfig) => {
  localStorage.setItem(DRIVE_CONFIG_KEY, JSON.stringify(config));
};

export const getDriveConfig = (): DriveConfig => {
  const raw = localStorage.getItem(DRIVE_CONFIG_KEY);
  return raw ? JSON.parse(raw) : { 
    baseFileId: '',
    autoSync: true,
    autoProcess: true,
    opayoBridgeUrl: '',
    opayoFolderName: 'opayo_exports',
    batchBridgeUrl: '',
    batchFolderName: 'new_chargebacks',
    penairBridgeUrl: '',
    penairFolderName: 'penair_reports',
    evidenceBridgeUrl: '',
    evidenceFolderName: 'CB_Evidence_Auto'
  };
};

export const getBridgeScriptCode = (folderName: string, type: 'spreadsheets' | 'evidence' = 'spreadsheets') => {
  if (type === 'evidence') {
    return `
/**
 * EVIDENCE BRIDGE SCRIPT
 * For Folder: ${folderName}
 */
function doGet(e) {
  try {
    const folderName = "${folderName}";
    const folders = DriveApp.getFoldersByName(folderName);
    if (!folders.hasNext()) return createResponse({ error: "Folder not found" });
    
    const folder = folders.next();
    const files = folder.getFiles();
    const results = [];
    
    // Only return files modified in the last 24 hours to keep the payload small
    const yesterday = new Date(Date.now() - (24 * 60 * 60 * 1000));
    
    while (files.hasNext()) {
      const file = files.next();
      if (file.getLastUpdated() > yesterday) {
        results.push({
          name: file.getName(),
          data: "data:" + file.getMimeType() + ";base64," + Utilities.base64Encode(file.getBlob().getBytes()),
          type: file.getMimeType(),
          updated: file.getLastUpdated().getTime()
        });
      }
    }
    
    return createResponse(results);
  } catch (e) {
    return createResponse({ error: e.toString() });
  }
}

function createResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
    `;
  }

  return `
/**
 * SPREADSHEET BRIDGE SCRIPT
 * For Folder: ${folderName}
 */
function doGet(e) {
  try {
    const folderName = "${folderName}";
    const folders = DriveApp.getFoldersByName(folderName);
    if (!folders.hasNext()) return createResponse({ error: "Folder not found" });
    
    const folder = folders.next();
    const files = folder.getFiles();
    let latestFile = null;
    
    while (files.hasNext()) {
      const file = files.next();
      const name = file.getName().toLowerCase();
      if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) {
        if (!latestFile || file.getLastUpdated() > latestFile.getLastUpdated()) {
          latestFile = file;
        }
      }
    }
    
    if (!latestFile) return createResponse({ error: "No files found" });
    
    return createResponse({
      name: latestFile.getName(),
      data: Utilities.base64Encode(latestFile.getBlob().getBytes()),
      type: latestFile.getMimeType(),
      updated: latestFile.getLastUpdated().getTime()
    });
  } catch (e) {
    return createResponse({ error: e.toString() });
  }
}

function createResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
`;
};
