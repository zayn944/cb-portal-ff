
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { 
  ShieldCheck, HardDrive, Wifi, RefreshCw, Zap, X, Terminal, 
  Building2, Calendar, Tag, CreditCard, Plane, Mail as MailIcon, 
  Settings as SettingsIcon, Cloud, ShieldAlert, Clock, Fingerprint, Activity,
  ArrowRightLeft,
  CheckCircle2,
  AlertTriangle,
  Info,
  ChevronRight,
  ShieldOff,
  LockOpen,
  MapPin,
  FileText,
  User,
  Users,
  Hash,
  ArrowUpRight,
  Link as LinkIcon,
  DollarSign,
  ToggleLeft,
  ToggleRight,
  Shield,
  UserPlus,
  Trash2,
  MoreVertical,
  Circle,
  Ticket,
  Undo2,
  MonitorCheck,
  ChevronDown,
  Star,
  Loader2,
  Lock,
  Database,
  Banknote,
  MessageSquare,
  ShieldHalf,
  UserCheck,
  Globe,
  Navigation,
  FileSearch,
  Receipt,
  ClipboardEdit,
  FilePlus,
  FileCheck,
  Download,
  Maximize2,
  Eye,
  FileSpreadsheet,
  ExternalLink,
  BellRing,
  Send,
  ImageIcon,
  CheckCircle,
  AlertCircle,
  Trash,
  Ban,
  AtSign,
  Reply,
  ShieldQuestion,
  CalendarCheck,
  Navigation2,
  Map,
  DatabaseBackup,
  Radio,
  PlaneTakeoff,
  Bell,
  Cpu,
  Layers,
  SearchCode,
  BrainCircuit,
  FileCheck2,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  Timer,
  LayoutGrid,
  ArrowLeft
} from 'lucide-react';
import { DropZone } from './components/DropZone';
import { ResultTable } from './components/ResultTable';
import { DashboardStats } from './components/DashboardStats';
import { StatusBubble } from './components/StatusBubble';
import { HistorySidebar } from './components/HistorySidebar';
import { HistoryArchive } from './components/HistoryArchive';
import { ChatSidebar } from './components/ChatSidebar';
import { DisputeCard } from './components/DisputeCard';
import { parseFile, normalizeData, parseOpayoData, parsePenairData } from './utils/excel';
import { findAnomalies, crossReferenceOpayo, crossReferencePenair } from './utils/comparator';
import { prepareFilePreview, PreviewData } from './utils/fileUtils';
import { analyzeAnomalies } from './services/geminiService';
import { 
  saveReport, getSavedReports, deleteReport, renameReport, clearAllReports, 
  getCloudConfig, subscribeToChanges, restoreReport, getEmailConfig, saveEmailConfig,
  listPortalUsers, createPortalUser, deletePortalUser, updatePortalUserStatus, trackUserLogin,
  updateReport, saveCloudConfig, testConnection, updatePortalUserRole, pushNotificationToUser, markNotificationsAsRead,
  subscribeToAllMessages, ChatMessage
} from './services/storageService';
import { fetchDriveFile, getDriveConfig, saveDriveConfig, fetchEvidenceBridge } from './services/googleDriveService';
import { DisputeRecord, SavedReport, DriveConfig, EmailConfig, PortalUser, UserRole, CloudConfig, DisputeComment, Notification } from './types';

declare var process: any;
declare const XLSX: any;
const PORTAL_ACCESS_KEY = process.env.PORTAL_MASTER_KEY || "admin123"; 

type AuthStep = 'email' | 'mfa' | 'master-key';
type ViewMode = 'analysis' | 'archive' | 'priority';

interface GlobalToast {
  id: string;
  sender: string;
  text: string;
  role: string;
}

const ProcessingPill = ({ stage, error }: { stage: number, error: string | null }) => {
  const stageMap: Record<number, string> = {
    1: 'INITIALIZING NEURAL ENGINE...',
    2: 'INGESTING MASTER DATA...',
    3: 'FINGERPRINTING DISCREPANCIES...',
    4: 'ENRICHING DATA (OPAYO/PENAIR)...',
    5: 'INVOKING GEMINI AI ANALYSIS...',
    6: 'FINALIZING DELTA REPORT...'
  };

  return (
    <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[1000] animate-bounce-in">
       <div className={`bg-white/90 backdrop-blur-xl border ${error ? 'border-red-200' : 'border-indigo-100'} px-8 py-4 rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.15)] flex items-center gap-4`}>
          <div className={`w-10 h-10 ${error ? 'bg-red-50 text-red-600' : 'bg-indigo-50 text-indigo-600'} rounded-full flex items-center justify-center`}>
             {error ? <AlertTriangle size={18} /> : <RefreshCw size={18} className="text-indigo-600 animate-spin" />}
          </div>
          <div className="flex flex-col">
             <span className={`text-[10px] font-black uppercase tracking-[0.2em] ${error ? 'text-red-600' : 'text-indigo-600 animate-pulse'}`}>
                {error ? 'SCAN ENGINE CRITICAL FAILURE' : (stageMap[stage] || 'SCANNING IN PROGRESS...')}
             </span>
             {error ? (
               <p className="text-[9px] font-bold text-red-400 mt-1 max-w-[200px] truncate">{error}</p>
             ) : (
               <div className="w-48 h-1 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                  <div 
                    className="h-full bg-indigo-600 transition-all duration-500 ease-out shadow-[0_0_8px_rgba(79,70,229,0.4)]"
                    style={{ width: `${(stage / 6) * 100}%` }}
                  />
               </div>
             )}
          </div>
          {error && <button onClick={() => window.location.reload()} className="p-2 hover:bg-red-50 rounded-full text-red-400"><X size={14}/></button>}
       </div>
    </div>
  );
};

const DataRow = ({ label, value, isMono, icon: Icon }: { label: string, value?: string | number, isMono?: boolean, icon?: any }) => (
  <div className="group flex flex-col gap-1.5 py-3 border-b border-slate-50 last:border-0">
    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
      {Icon && <Icon size={10} className="text-slate-300" />}
      {label}
    </span>
    <span className={`text-xs font-bold text-slate-900 ${isMono ? 'font-mono' : ''}`}>
      {value || '—'}
    </span>
  </div>
);

const TextAreaInput = ({ label, value, onChange, disabled, icon: LabelIcon, theme = 'slate' }: any) => {
  const [localVal, setLocalVal] = useState(value || "");
  useEffect(() => setLocalVal(value || ""), [value]);
  const themeClasses = theme === 'indigo' ? 'focus:border-indigo-600 focus:ring-indigo-50/50' : theme === 'purple' ? 'focus:border-purple-600 focus:ring-purple-50/50' : theme === 'red' ? 'focus:border-red-600 focus:ring-red-50/50' : 'focus:border-emerald-600 focus:ring-emerald-50/50';
  return (
    <div className={`relative group ${disabled ? 'opacity-70' : ''}`}>
      <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1.5 ml-1 flex items-center gap-1">
        {LabelIcon && <LabelIcon size={10} className="mr-1 text-slate-400" />}
        {label}
        {disabled && <Lock size={8} className="ml-1 text-slate-400" />}
      </label>
      <textarea
        value={localVal}
        onChange={(e) => setLocalVal(e.target.value)}
        onBlur={() => !disabled && onChange(localVal)}
        disabled={disabled}
        placeholder={disabled ? "Locked by another user" : "Enter notes..."}
        className={`w-full bg-slate-50 border-2 rounded-2xl px-5 py-4 text-xs font-bold text-slate-900 outline-none transition-all min-h-[100px] resize-none ${disabled ? 'cursor-not-allowed bg-slate-100/50 border-slate-200' : `focus:bg-white focus:ring-4 border-slate-200 ${themeClasses}`}`}
      />
    </div>
  );
};

const DropdownItem = ({ label, value, options, onChange, isMandatory, disabled, icon: LabelIcon }: any) => {
  const id = React.useId();
  return (
    <div className={`relative group ${disabled ? 'opacity-70' : ''}`}>
      <label htmlFor={id} className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1.5 ml-1 cursor-pointer flex items-center gap-1 group-focus-within:text-indigo-600 transition-colors">
        {LabelIcon && <LabelIcon size={10} className="mr-1 text-slate-400" />}
        {label}
        {isMandatory && <Star size={8} className="text-red-500 fill-red-500" />}
        {disabled && <Lock size={8} className="ml-1 text-slate-400" />}
      </label>
      <div className="relative flex items-center">
        <select 
          id={id}
          value={value || ""} 
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className={`w-full bg-slate-50 border-2 rounded-2xl px-5 py-4 text-xs font-bold text-slate-900 outline-none transition-all cursor-pointer shadow-sm pr-12 appearance-none -webkit-appearance-none relative z-10 ${disabled ? 'cursor-not-allowed bg-slate-100/50' : 'focus:border-indigo-600 focus:bg-white focus:ring-4 focus:ring-indigo-50/50'} ${!value && isMandatory ? 'border-red-100' : 'border-slate-200'}`}
          aria-label={label}
        >
          <option value="" disabled className="text-slate-400">Select status...</option>
          {options.map((opt: string) => (
            <option key={opt} value={opt} className="text-slate-900 font-bold bg-white">{opt}</option>
          ))}
        </select>
        <div className="absolute right-5 pointer-events-none text-slate-400 group-hover:text-indigo-600 z-20 transition-colors flex items-center justify-center">
          {disabled ? <Lock size={14} className="text-slate-300" /> : <ChevronDown size={18} />}
        </div>
      </div>
    </div>
  );
};

const DetailSection = ({ title, icon: Icon, colorClass, children, className }: any) => (
  <div className={`flex flex-col gap-4 ${className || ''}`}>
    <div className="flex items-center gap-3 mb-2">
      <div className={`p-2.5 rounded-xl ${colorClass?.replace('text-', 'bg-').replace('-600', '-50') || 'bg-slate-50'} ${colorClass || 'text-slate-600'} shadow-sm border border-current opacity-80`}>
        <Icon size={18} />
      </div>
      <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">{title}</h4>
    </div>
    <div className="bg-white/50 rounded-3xl p-6 border border-slate-100 shadow-sm space-y-2">
      {children}
    </div>
  </div>
);

const EvidenceDropZone = ({ onFileSelect, onPreview, existingFile, disabled, label = "Supporting Evidence", sublabel = "Drag & drop receipts or documents" }: any) => {
  const [isOver, setIsOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsOver(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelect(file);
  };
  return (
    <div 
      onDragOver={(e) => { e.preventDefault(); setIsOver(true); }}
      onDragLeave={() => setIsOver(false)}
      onDrop={handleDrop}
      onClick={() => !disabled && !existingFile && inputRef.current?.click()}
      className={`relative border-2 border-dashed rounded-3xl p-6 transition-all duration-300 flex flex-col items-center justify-center text-center gap-3 ${existingFile ? 'bg-purple-50 border-purple-200' : isOver ? 'bg-purple-100 border-purple-400' : 'bg-slate-50 border-slate-200 hover:border-purple-400 hover:bg-purple-50/30'} ${disabled && !existingFile ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <input type="file" ref={inputRef} className="hidden" onChange={(e) => e.target.files?.[0] && onFileSelect(e.target.files[0])} />
      {existingFile ? (
        <>
          <div className="p-3 bg-white rounded-2xl shadow-sm text-purple-600 border border-purple-100"><FileCheck size={28} /></div>
          <div>
            <p className="text-xs font-black text-slate-900 truncate max-w-[200px] mb-1">{existingFile.name}</p>
            <button onClick={(e) => { e.stopPropagation(); onPreview(existingFile); }} className="text-[10px] font-black text-purple-600 uppercase tracking-widest hover:underline flex items-center gap-2 justify-center w-full mt-2"><Eye size={12} /> Preview Document</button>
            {!disabled && <button onClick={(e) => { e.stopPropagation(); onFileSelect(null); }} className="block mx-auto mt-4 text-[8px] font-black text-red-400 uppercase tracking-widest hover:text-red-600">Remove</button>}
          </div>
        </>
      ) : (
        <>
          <div className={`p-3 bg-white rounded-2xl shadow-sm border border-slate-100 ${isOver ? 'text-purple-600' : 'text-slate-400'}`}><FilePlus size={28} /></div>
          <div>
            <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest mb-1">{disabled ? (existingFile ? label : 'Action Restricted') : label}</p>
            {!disabled && <p className="text-[9px] font-bold text-slate-400">{sublabel}</p>}
            {disabled && !existingFile && <p className="text-[9px] font-bold text-slate-400 italic">Editing is locked</p>}
          </div>
        </>
      )}
    </div>
  );
};

const UniversalPreviewModal = ({ preview, onDismiss }: { preview: PreviewData, onDismiss: () => void }) => {
  const isSpecialImage = preview.name.toLowerCase().endsWith('.tif') || preview.name.toLowerCase().endsWith('.tiff');
  const handleDownload = () => {
    if (!preview.originalData) return;
    const link = document.body.appendChild(document.createElement('a'));
    link.href = preview.originalData;
    link.download = preview.name;
    link.click();
    document.body.removeChild(link);
  };
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/90 backdrop-blur-xl animate-fade-in p-8" onClick={onDismiss}>
       <div className="w-full h-full max-w-[95vw] max-h-[90vh] bg-white rounded-[3rem] shadow-2xl flex flex-col overflow-hidden animate-bounce-in" onClick={e => e.stopPropagation()}>
          <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-white/50 backdrop-blur-md">
             <div className="flex items-center gap-4">
                <div className="p-3 bg-indigo-600 text-white rounded-2xl shadow-lg shadow-indigo-100">{preview.type === 'excel' ? <FileSpreadsheet size={24}/> : <FileText size={24}/>}</div>
                <div>
                   <h2 className="text-xl font-black text-slate-900 tracking-tight leading-none">{preview.name}</h2>
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-2">Internal Portal Previewer &bull; {preview.type}</p>
                </div>
             </div>
             <div className="flex items-center gap-4">
                <button onClick={handleDownload} className="flex items-center gap-2 px-6 py-3.5 bg-slate-100 text-slate-700 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-200 transition-all"><Download size={16}/> Download Original</button>
                <button onClick={onDismiss} className="p-4 bg-slate-900 text-white rounded-2xl hover:bg-red-600 transition-all shadow-xl"><X size={20}/></button>
             </div>
          </div>
          <div className="flex-1 overflow-auto bg-slate-50 custom-scrollbar flex items-center justify-center p-8">
             {preview.type === 'excel' ? (
                <div className="w-full max-w-6xl bg-white shadow-2xl rounded-3xl p-10 overflow-x-auto border border-slate-200">
                   <style>{`.excel-preview table { border-collapse: collapse; width: 100%; border: 1px solid #e2e8f0; } .excel-preview th { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; text-align: left; font-size: 11px; font-weight: 800; text-transform: uppercase; color: #64748b; } .excel-preview td { border: 1px solid #f1f5f9; padding: 12px; font-size: 13px; color: #1e293b; font-weight: 500; } .excel-preview tr:nth-child(even) { background: #fbfcfe; }`}</style>
                   <div className="excel-preview" dangerouslySetInnerHTML={{ __html: preview.content }} />
                </div>
             ) : preview.type === 'pdf' ? (
                <iframe src={preview.content} className="w-full h-full rounded-2xl border-none shadow-2xl" />
             ) : preview.type === 'image' && !isSpecialImage ? (
                <div className="relative group max-w-full"><img src={preview.content} alt={preview.name} className="max-w-full max-h-[70vh] rounded-2xl shadow-2xl transition-transform cursor-zoom-in" /></div>
             ) : isSpecialImage ? (
                <div className="text-center p-20 bg-white rounded-[3rem] shadow-2xl border border-slate-100 max-w-2xl">
                   <div className="p-8 bg-indigo-50 text-indigo-600 rounded-3xl inline-block mb-8"><FileText size={64}/></div>
                   <h3 className="text-3xl font-black text-slate-900 mb-4">High-Res Imaging Case</h3>
                   <p className="text-slate-500 font-medium text-lg leading-relaxed mb-8">This is a <b>TIFF / Raw Evidence File</b>. Browsers cannot render these natively, but your portal has successfully linked it.</p>
                   <div className="flex gap-4 justify-center">
                     <button onClick={() => window.open(preview.content, '_blank')} className="px-10 py-5 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl hover:bg-indigo-700 transition-all flex items-center gap-3"><ExternalLink size={20} /> Open in Browser</button>
                     <button onClick={handleDownload} className="px-10 py-5 bg-slate-900 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl hover:bg-black transition-all flex items-center gap-3"><Download size={20} /> Save to PC</button>
                   </div>
                </div>
             ) : (
                <div className="text-center space-y-4">
                   <div className="p-8 bg-amber-50 text-amber-600 rounded-full inline-block mb-4"><AlertTriangle size={48}/></div>
                   <h3 className="text-2xl font-black text-slate-900">Preview Unsupported</h3>
                   <p className="text-slate-500 font-medium">This file type cannot be rendered in the portal window.</p>
                   <button onClick={handleDownload} className="px-10 py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl">Download to PC</button>
                </div>
             )}
          </div>
       </div>
    </div>
  );
};

function App() {
  const [currentUser, setCurrentUser] = useState<PortalUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loginMethod, setLoginMethod] = useState<'MFA' | 'BYPASS' | null>(null);
  const [authStep, setAuthStep] = useState<AuthStep>('email');
  const [passwordInput, setPasswordInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [mfaInput, setMfaInput] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [showVirtualInbox, setShowVirtualInbox] = useState(false);
  const [emailStatus, setEmailStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [authError, setAuthError] = useState(false);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dataQualityError, setDataQualityError] = useState<boolean>(false);
  const [canBypass, setCanBypass] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('analysis');
  const [baseFile, setBaseFile] = useState<File | null>(null);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [opayoFile, setOpayoFile] = useState<File | null>(null); 
  const [penairFile, setPenairFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState(0); 
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [anomalies, setAnomalies] = useState<DisputeRecord[]>([]);
  const [hasCompared, setHasCompared] = useState(false);
  const [showNoChange, setShowNoChange] = useState(false);
  
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [currentReportId, setCurrentReportId] = useState<string | null>(null);

  const [selectedRecord, setSelectedRecord] = useState<DisputeRecord | null>(null);
  const [activePreview, setActivePreview] = useState<PreviewData | null>(null);
  const [rfiInput, setRfiInput] = useState("");
  
  // Advanced Chat States
  const [chatInput, setChatInput] = useState("");
  const [replyingTo, setReplyingTo] = useState<DisputeComment | null>(null);
  const [mentionSearch, setMentionSearch] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global Toast Notifications
  const [globalToasts, setGlobalToasts] = useState<GlobalToast[]>([]);

  // Notification States
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationTab, setNotificationTab] = useState<'mentions' | 'future' | 'sla'>('mentions');
  const unreadCount = useMemo(() => currentUser?.notifications?.filter(n => !n.isRead).length || 0, [currentUser]);

  const [driveConfig, setDriveConfig] = useState<DriveConfig>(getDriveConfig());
  const [emailConfig, setEmailConfig] = useState<EmailConfig>(getEmailConfig());
  const [cloudConfig, setCloudConfigState] = useState<CloudConfig>(getCloudConfig() || { url: '', key: '', tableName: 'disputes', enabled: false });
  const [showSyncSettings, setShowSyncSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'cloud' | 'security' | 'users'>('cloud');
  const [isSyncing, setIsSyncing] = useState<{ [key: string]: boolean }>({});
  const [syncErrors, setSyncErrors] = useState<{ [key: string]: boolean }>({});

  const [portalUsers, setPortalUsers] = useState<PortalUser[]>([]);
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("ANALYST");
  const [isAuthorizing, setIsAuthorizing] = useState(false);

  const pollingRef = useRef<boolean>(false);
  const effectiveRole = loginMethod === 'BYPASS' ? 'ADMIN' : (currentUser?.role || 'ANALYST');
  const canEditTicketing = effectiveRole === 'ADMIN' || effectiveRole === 'TICKETING' || effectiveRole === 'ANALYST';
  const canEditRefunds = effectiveRole === 'ADMIN' || effectiveRole === 'REFUNDS' || effectiveRole === 'ANALYST';
  const canEditChargeback = effectiveRole === 'ANALYST' || effectiveRole === 'ADMIN';
  const canFulfillRequests = effectiveRole === 'ADMIN' || effectiveRole === 'TICKETING';

  const pendingRequests = useMemo(() => {
    return savedReports.flatMap(report => 
      report.anomalies
        .filter(rec => rec.rfiStatus === 'PENDING')
        .map(rec => ({ ...rec, reportId: report.id }))
    );
  }, [savedReports]);

  const globalAnomalies = useMemo(() => savedReports.filter(r => !r.isDeleted).flatMap(r => r.anomalies), [savedReports]);

  // SLA BREACH CALCULATION (> 6 Days)
  const slaAlerts = useMemo(() => {
    if (effectiveRole !== 'ADMIN' && effectiveRole !== 'ANALYST') return [];
    const sixDaysMs = 6 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    return savedReports.filter(r => !r.isDeleted).flatMap(report => 
      report.anomalies
        .filter(rec => (now - report.timestamp) > sixDaysMs && !rec.internalSlaStatus)
        .map(rec => ({ ...rec, reportId: report.id }))
    );
  }, [savedReports, effectiveRole]);

  const futureTravelAlerts = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return savedReports.filter(r => !r.isDeleted).flatMap(report => 
      report.anomalies
        .filter(rec => {
          if (rec.futureTravelStatus) return false;
          
          const isFuture = (dateStr?: string) => {
            if (!dateStr || dateStr === 'N/A') return false;
            const parts = dateStr.split('/');
            if (parts.length !== 3) return false;
            try {
              const dateObj = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
              return dateObj > now;
            } catch (e) { return false; }
          };

          const travelIsFuture = isFuture(rec.travelDate);
          const returnIsFuture = isFuture(rec.returnDate);
          
          return travelIsFuture || returnIsFuture;
        })
        .map(rec => ({ ...rec, reportId: report.id }))
    );
  }, [savedReports]);

  const totalNotifications = useMemo(() => unreadCount + futureTravelAlerts.length + slaAlerts.length, [unreadCount, futureTravelAlerts.length, slaAlerts.length]);

  // LOAD HISTORY HANDLER
  const loadHistory = useCallback(async () => {
    const reports = await getSavedReports(true);
    setSavedReports(reports);
    const config = getCloudConfig();
    if (config) setCloudConfigState(config);
    setEmailConfig(getEmailConfig());
    if (config?.enabled) {
      const users = await listPortalUsers();
      setPortalUsers(users);
      
      setCurrentUser(prev => {
        if (!prev) return null;
        const refreshedUser = users.find(u => u.id === prev.id);
        if (refreshedUser) {
           localStorage.setItem('portal_user', JSON.stringify(refreshedUser));
           return refreshedUser;
        }
        return prev;
      });
    }
  }, []);

  // Utility to format name from email
  const formattedUserName = useMemo(() => {
    if (!currentUser?.email) return 'Administrator';
    const namePart = currentUser.email.split('@')[0];
    return namePart
      .split(/[._-]/)
      .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  }, [currentUser]);

  // Utility to format role title
  const formattedRoleTitle = useMemo(() => {
    const role = loginMethod === 'BYPASS' ? 'ADMIN' : (currentUser?.role || 'ANALYST');
    const titles: Record<string, string> = {
      'ADMIN': 'System Administrator',
      'ANALYST': 'Dispute Analyst',
      'TICKETING': 'Ticketing Officer',
      'REFUNDS': 'Refund Specialist'
    };
    return titles[role] || role;
  }, [currentUser, loginMethod]);

  // --- GLOBAL MESSAGE LISTENER ---
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;
    const unsubscribe = subscribeToAllMessages((msg: ChatMessage) => {
      if (msg.sender_email === currentUser.email) return;

      const newToast: GlobalToast = {
        id: msg.id || Math.random().toString(36),
        sender: msg.sender_email.split('@')[0],
        role: msg.sender_role,
        text: msg.text
      };

      setGlobalToasts(prev => [newToast, ...prev].slice(0, 5));
      setTimeout(() => {
        setGlobalToasts(prev => prev.filter(t => t.id !== newToast.id));
      }, 5000);
    });
    return () => { if (unsubscribe) unsubscribe(); };
  }, [isAuthenticated, currentUser?.email]);

  // --- LIVE REALTIME SYNC HOOK ---
  useEffect(() => {
    if (!isAuthenticated) return;
    const unsubscribe = subscribeToChanges(async () => {
      const refreshedReports = await getSavedReports(true);
      setSavedReports(prevReports => {
        if (currentReportId) {
          const matchingReport = refreshedReports.find(r => r.id === currentReportId);
          if (matchingReport) setAnomalies(matchingReport.anomalies);
        }
        return refreshedReports;
      });
      setSelectedRecord(prevSelected => {
        if (!prevSelected) return null;
        for (const report of refreshedReports) {
          const updatedRec = report.anomalies.find(a => a.caseReference === prevSelected.caseReference);
          if (updatedRec) return updatedRec;
        }
        return prevSelected;
      });
      const users = await listPortalUsers();
      setPortalUsers(users);
      
      setCurrentUser(prev => {
        if (!prev) return null;
        const updatedMe = users.find(u => u.id === prev.id);
        if (updatedMe) {
          localStorage.setItem('portal_user', JSON.stringify(updatedMe));
          return updatedMe;
        }
        return prev;
      });
    });
    return () => { if (unsubscribe) unsubscribe(); };
  }, [isAuthenticated, currentReportId]);

  useEffect(() => {
    const session = localStorage.getItem('portal_session');
    const storedUser = localStorage.getItem('portal_user');
    const storedMethod = localStorage.getItem('portal_login_method') as 'MFA' | 'BYPASS';
    if (session === btoa(PORTAL_ACCESS_KEY)) {
      setIsAuthenticated(true);
      setLoginMethod(storedMethod || 'MFA');
      if (storedUser) {
         try { setCurrentUser(JSON.parse(storedUser)); } catch (e) {}
      }
    }
    loadHistory();
  }, [loadHistory]);

  const handleLogout = () => {
    localStorage.removeItem('portal_session');
    localStorage.removeItem('portal_user');
    setIsAuthenticated(false);
    setCurrentUser(null);
    setLoginMethod(null);
    setAuthStep('email');
    setEmailInput("");
    setPasswordInput("");
    setMfaInput("");
    setIsSidebarOpen(false);
    setIsChatOpen(false);
    setViewMode('analysis');
  };

  const handleLoginSuccess = async (email: string, method: 'MFA' | 'BYPASS' = 'MFA') => {
    const cloud = getCloudConfig();
    if (cloud?.enabled && email) {
      const user = await trackUserLogin(email, method);
      if (user) {
        setCurrentUser(user);
        localStorage.setItem('portal_user', JSON.stringify(user));
      }
    } else if (method === 'BYPASS') {
      const virtualAdmin: PortalUser = {
        id: 'virtual-admin',
        email: 'master.admin@internal.portal',
        role: 'ADMIN',
        status: 'ACTIVE',
        createdAt: Date.now()
      };
      setCurrentUser(virtualAdmin);
      localStorage.setItem('portal_user', JSON.stringify(virtualAdmin));
    }
    setLoginMethod(method);
    localStorage.setItem('portal_login_method', method);
    localStorage.setItem('portal_session', btoa(PORTAL_ACCESS_KEY));
    setIsAuthenticated(true);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setCanBypass(false);
    if (!emailInput.includes('@')) { setErrorMessage("Enter a valid company email."); return; }
    const cloud = getCloudConfig();
    if (cloud?.enabled) {
      const users = await listPortalUsers();
      const existing = users.find(u => u.email.toLowerCase() === emailInput.toLowerCase().trim());
      if (!existing) { setErrorMessage(`Identity ${emailInput} not registered.`); return; }
      if (existing.status === 'SUSPENDED') { setErrorMessage(`Account locked by administrator.`); return; }
    }
    if (!emailConfig.publicKey || !emailConfig.serviceId || !emailConfig.templateId) {
       setErrorMessage("MFA dispatch not configured."); setCanBypass(true); return;
    }
    setIsSendingCode(true);
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    try {
      setEmailStatus('sending');
      const resp = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: emailConfig.serviceId, template_id: emailConfig.templateId, user_id: emailConfig.publicKey,
          template_params: { to_email: emailInput, code: code, timestamp: new Date().toLocaleString() }
        })
      });
      setIsSendingCode(false);
      if (resp.ok) { 
        setEmailStatus('success'); setGeneratedCode(code); setAuthStep('mfa'); setShowVirtualInbox(!emailConfig.enabled);
      } else {
        setEmailStatus('error'); setErrorMessage(`MFA Dispatch failed.`); setCanBypass(true);
      }
    } catch (e: any) { 
      setIsSendingCode(false); setEmailStatus('error'); setErrorMessage(`Identity timeout.`); setCanBypass(true);
    }
  };

  const updateTicketingField = async (field: keyof DisputeRecord, value: any, recordToUpdate: DisputeRecord | null = selectedRecord) => {
    if (!recordToUpdate) return;
    const now = Date.now();
    const lockValidTime = 30 * 1000; 
    if (field !== 'currentLock' && recordToUpdate.currentLock && recordToUpdate.currentLock.user !== currentUser?.email && (now - recordToUpdate.currentLock.timestamp) < lockValidTime) {
       alert("Sync Conflict: Case locked by another user."); return;
    }
    
    const updatedRecord = { ...recordToUpdate, [field]: value };
    if (selectedRecord && selectedRecord.caseReference === recordToUpdate.caseReference) setSelectedRecord(updatedRecord);
    
    setIsSaving(true);
    const targetReportId = (recordToUpdate as any).reportId || currentReportId;
    if (!targetReportId) {
       const reportWithRec = savedReports.find(r => r.anomalies.some(a => a.caseReference === recordToUpdate.caseReference));
       if (reportWithRec) {
          const report = reportWithRec;
          const recordIndex = report.anomalies.findIndex(a => a.caseReference === recordToUpdate.caseReference);
          const updatedAnomalies = [...report.anomalies];
          updatedAnomalies[recordIndex] = updatedRecord;
          const updatedReportObj = { ...report, anomalies: updatedAnomalies };
          try {
            await updateReport(updatedReportObj);
            if (currentReportId === report.id) setAnomalies(updatedAnomalies);
            setSavedReports(prev => prev.map(r => r.id === report.id ? updatedReportObj : r));
          } catch (err) {} finally { setIsSaving(false); }
       } else {
         setIsSaving(false);
       }
       return;
    }
    
    const report = savedReports.find(r => r.id === targetReportId);
    if (!report) { setIsSaving(false); return; }
    
    const recordIndex = report.anomalies.findIndex(a => a.caseReference === recordToUpdate.caseReference);
    if (recordIndex === -1) { setIsSaving(false); return; }
    
    const updatedAnomalies = [...report.anomalies];
    updatedAnomalies[recordIndex] = updatedRecord;
    const updatedReportObj = { ...report, anomalies: updatedAnomalies };
    
    try {
      await updateReport(updatedReportObj);
      if (currentReportId === targetReportId) setAnomalies(updatedAnomalies);
      setSavedReports(prev => prev.map(r => r.id === targetReportId ? updatedReportObj : r));
    } catch (err) {} finally { setIsSaving(false); }
  };

  const handleOpenRecord = async (record: DisputeRecord) => {
    const now = Date.now();
    const lockValidTime = 30 * 1000;
    if (record.currentLock && record.currentLock.user !== currentUser?.email && (now - record.currentLock.timestamp) < lockValidTime) {
      setSelectedRecord(record);
    } else {
      setSelectedRecord(record);
      await updateTicketingField('currentLock', { user: currentUser?.email || 'System', timestamp: now }, record);
    }
    if (currentUser) {
      const updatedUser = await markNotificationsAsRead(currentUser.id, record.caseReference);
      if (updatedUser) setCurrentUser(updatedUser);
    }
  };

  const handleCloseRecord = async () => {
    if (selectedRecord && selectedRecord.currentLock?.user === currentUser?.email) {
      await updateTicketingField('currentLock', null, selectedRecord);
    }
    setSelectedRecord(null);
  };

  const handleDownloadSingleRecord = (record: DisputeRecord) => {
    if (typeof XLSX === 'undefined') {
      alert("Spreadsheet engine not loaded. Please check your connection.");
      return;
    }
    const dataToExport = [{
      'Import Date': record.importDate || 'N/A',
      'Source File': record.sourceReport || 'N/A',
      'Cycle': record.cycle,
      'Merchant': record.merchant,
      'Due Date': record.dueDate,
      'Case Reference': record.caseReference,
      'Scam Status': record.scam || 'Unset',
      'Analyst Remarks': record.chargebackRemarks || '',
      'Card Last 4': record.cardLast4,
      'Reason Code': record.reasonCode,
      'Reason Category': record.reasonCategory,
      'Transaction Date': record.transactionDate,
      'Date Post': record.datePost || '',
      'Transaction Amount': record.transactionAmount,
      'Dispute Amount': record.disputeAmount || '',
      'Booking Status': record.bookingStatus || 'Unset',
      'Schedule Change': record.scheduleChange || 'N/A',
      'No Show': record.noShow || 'N/A',
      'Cancellation Penalty': record.cancellationPenalty || 'N/A',
      'Ticketing Remarks': record.ticketingRemarks || '',
      'Refund Status': record.refundStatus || 'N/A',
      'Refund Remarks': record.remarks || '',
      'Opayo Match': record.opayoMatch,
      'Opayo Reference': record.opayoReference || '',
      'Booking Address': record.bookingAddress || '',
      'Trans Address': record.transAddress || '',
      'Penair Folder': record.folderNumber || '',
      'Travel Date': record.travelDate || '',
      'Origin': record.origin || '',
      'Destination': record.destination || '',
      'Airline Code': record.airlineCode || '',
      'Email ID': record.emailId || ''
    }];
    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Case Report");
    XLSX.writeFile(wb, `Dispute_${record.caseReference}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleUpdateRole = async (id: string, role: UserRole) => {
    try {
      await updatePortalUserRole(id, role);
      setPortalUsers(prev => prev.map(u => u.id === id ? { ...u, role } : u));
    } catch (err) { alert("Role update failed."); }
  };

  const handleToggleUserStatus = async (user: PortalUser) => {
    const next = user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await updatePortalUserStatus(user.id, next);
    setPortalUsers(prev => prev.map(u => u.id === user.id ? { ...u, status: next } : u));
  };

  const handleRemoveUser = async (id: string) => {
    if (confirm("Revoke access for this identity?")) {
      await deletePortalUser(id);
      setPortalUsers(prev => prev.filter(u => u.id !== id));
    }
  };

  const isSelectedRecordLocked = useMemo(() => {
    if (!selectedRecord?.currentLock || !currentUser) return false;
    const now = Date.now();
    const lockValidTime = 30 * 1000;
    return selectedRecord.currentLock.user !== currentUser.email && (now - selectedRecord.currentLock.timestamp) < lockValidTime;
  }, [selectedRecord, currentUser]);

  useEffect(() => {
    if (!selectedRecord || isSelectedRecordLocked || !isAuthenticated) return;
    const heartbeatInterval = setInterval(async () => {
       if (selectedRecord.currentLock?.user === currentUser?.email) {
          await updateTicketingField('currentLock', { user: currentUser?.email, timestamp: Date.now() }, selectedRecord);
       }
    }, 15000);
    return () => clearInterval(heartbeatInterval);
  }, [selectedRecord?.caseReference, isSelectedRecordLocked, isAuthenticated]);

  const handleAddComment = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!chatInput.trim() || !selectedRecord || isSelectedRecordLocked) return;
    const newComment: DisputeComment = {
      id: Math.random().toString(36).substr(2, 9),
      user: currentUser?.email || 'System User', role: effectiveRole,
      message: chatInput.trim(), timestamp: Date.now(),
      replyToId: replyingTo?.id, replyToUser: replyingTo?.user,
      replyToSnippet: replyingTo?.message.slice(0, 50) + (replyingTo?.message.length > 50 ? '...' : '')
    };
    
    const mentions = chatInput.match(/@(\w+)/g);
    if (mentions) {
      for (const mention of mentions) {
        const handle = mention.slice(1).toLowerCase();
        const targetUser = portalUsers.find(u => 
           u.email.toLowerCase().split('@')[0] === handle || 
           u.email.toLowerCase() === handle
        );
        
        if (targetUser && targetUser.email !== currentUser?.email) {
          const notification: Notification = {
            id: generateId(),
            fromEmail: currentUser?.email || 'System',
            caseReference: selectedRecord.caseReference,
            reportId: (selectedRecord as any).reportId || currentReportId || '',
            snippet: chatInput.slice(0, 60) + (chatInput.length > 60 ? '...' : ''),
            timestamp: Date.now(),
            isRead: false
          };
          await pushNotificationToUser(targetUser.email, notification);
        }
      }
    }

    const updatedComments = [...(selectedRecord.comments || []), newComment];
    await updateTicketingField('comments', updatedComments);
    setChatInput(""); setReplyingTo(null); inputRef.current?.focus();
  };

  const handleOpenNotification = async (notif: Notification) => {
    setShowNotifications(false);
    const reports = await getSavedReports(true);
    const report = reports.find(r => r.id === notif.reportId);
    if (report) {
      const record = report.anomalies.find(a => a.caseReference === notif.caseReference);
      if (record) {
        setAnomalies(report.anomalies);
        setCurrentReportId(report.id);
        handleOpenRecord({ ...record, reportId: report.id } as DisputeRecord);
      }
    }
  };

  const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

  const handleChatInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value; 
    setChatInput(val);
    const mentionMatch = val.match(/(?:^|\s)@(\w*)$/);
    if (mentionMatch) {
      setMentionSearch(mentionMatch[1].toLowerCase());
    } else {
      setMentionSearch(null);
    }
  };

  const insertMention = (user: PortalUser) => {
    const lastAt = chatInput.lastIndexOf('@');
    if (lastAt === -1) return;
    const name = user.email.split('@')[0];
    const prefix = chatInput.slice(0, lastAt);
    setChatInput(`${prefix}@${name} `); 
    setMentionSearch(null); 
    if (inputRef.current) inputRef.current.focus();
  };

  const filteredMentionUsers = useMemo(() => {
    if (mentionSearch === null) return [];
    return portalUsers.filter(u => u.email.toLowerCase().includes(mentionSearch)).slice(0, 5);
  }, [mentionSearch, portalUsers]);

  const renderMessageText = (text: string) => {
    const parts = text.split(/(@\w+)/g);
    return parts.map((part, i) => part.startsWith('@') ? <span key={i} className="text-indigo-200 font-black"> {part} </span> : part);
  };

  useEffect(() => { if (selectedRecord) chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [selectedRecord?.comments]);

  const handleRfiFulfillment = async (file: File | null) => {
    if (!file || isSelectedRecordLocked) return;
    const reader = new FileReader(); reader.readAsDataURL(file);
    reader.onload = async () => {
      const attachment = { name: file.name, data: reader.result as string, type: file.type };
      updateTicketingField('rfiAttachment', attachment); updateTicketingField('rfiStatus', 'RESOLVED');
    };
  };

  const handlePreviewFile = async (file: any) => {
    if (!file) return;
    const preview = await prepareFilePreview(file);
    if (preview) setActivePreview(preview);
  };

  // ANALYSIS WORKFLOW - Optimized for production scaling
  const performAnalysis = async (base: File, current: File, opayoFile: File | null, penairFile: File | null) => {
    setIsProcessing(true); 
    setProcessingStage(1); 
    setProcessingError(null);
    setHasCompared(false); 
    setErrorMessage(null);
    
    // Warn if files are massive (> 5MB)
    if (base.size > 5000000 || current.size > 5000000) {
      console.info("Large dataset detected. Calibrating memory engine...");
    }

    try {
      if (typeof XLSX === 'undefined') {
        throw new Error("Neural Engine Handshake Failed: Spreadsheet logic library not found. Refresh and try again.");
      }

      await new Promise(r => setTimeout(r, 600));
      setProcessingStage(2);

      const baseRaw = await parseFile(base);
      const newRaw = await parseFile(current);
      setProcessingStage(3);

      await new Promise(r => setTimeout(r, 400));
      const baseNorm = normalizeData(baseRaw);
      const newNorm = normalizeData(newRaw);
      let foundAnomalies = findAnomalies(baseNorm, newNorm);
      
      if (foundAnomalies.length === 0) {
        setShowNoChange(true); setAnomalies([]); setHasCompared(true); setIsProcessing(false); setProcessingStage(0); return;
      }
      
      if (opayoFile) {
        const opayoRaw = await parseFile(opayoFile);
        foundAnomalies = crossReferenceOpayo(foundAnomalies, parseOpayoData(opayoRaw));
      }
      setProcessingStage(4);

      if (penairFile) {
        await new Promise(r => setTimeout(r, 400));
        const penairRaw = await parseFile(penairFile);
        foundAnomalies = crossReferencePenair(foundAnomalies, parsePenairData(penairRaw));
      }
      setProcessingStage(5);

      try {
        const aiAnalysis = await analyzeAnomalies(foundAnomalies);
        setProcessingStage(6);
        const report = await saveReport(`Delta ${new Date().toLocaleDateString()}`, base.name, current.name, foundAnomalies, aiAnalysis);
        if (report) { 
          setAnomalies(report.anomalies); setCurrentReportId(report.id); loadHistory(); setBaseFile(current); setNewFile(null);
        }
      } catch (aiErr: any) {
        console.warn("Gemini Synthesis failed, continuing with raw data.");
        const report = await saveReport(`Delta ${new Date().toLocaleDateString()}`, base.name, current.name, foundAnomalies, "AI Analysis skipped due to connectivity issue.");
        if (report) { setAnomalies(report.anomalies); setCurrentReportId(report.id); loadHistory(); setBaseFile(current); setNewFile(null); }
      }

      setHasCompared(true);
      setIsProcessing(false);
      setProcessingStage(0);
    } catch (err: any) { 
      setProcessingError(err.message);
      setErrorMessage(err.message);
      setTimeout(() => { setIsProcessing(false); setProcessingStage(0); }, 3000);
    }
  };

  const handleEvidenceSelect = async (file: File | null) => {
    if (!file || isSelectedRecordLocked) return;
    const reader = new FileReader(); reader.readAsDataURL(file);
    reader.onload = async () => {
      updateTicketingField('evidenceFile', { name: file.name, data: reader.result as string, type: file.type });
    };
  };

  const pollCloudFiles = useCallback(async () => {
    if (!driveConfig.autoSync || !isAuthenticated || pollingRef.current) return;
    pollingRef.current = true;
    try {
      if (driveConfig.baseFileId) {
        setIsSyncing(prev => ({ ...prev, base: true }));
        try {
          const result = await fetchDriveFile(driveConfig.baseFileId, 'Master_Live.xlsx');
          if (result && result.timestamp !== driveConfig.lastBaseTimestamp) {
            setBaseFile(result.file); setDriveConfig(prev => { const next = { ...prev, lastBaseTimestamp: result.timestamp }; saveDriveConfig(next); return next; });
          }
        } catch (e) { setSyncErrors(prev => ({ ...prev, base: true })); }
        setIsSyncing(prev => ({ ...prev, base: false }));
      }
      if (driveConfig.batchBridgeUrl) {
        setIsSyncing(prev => ({ ...prev, batch: true }));
        try {
          const result = await fetchDriveFile(driveConfig.batchBridgeUrl, 'New_Disputes.xlsx');
          if (result && result.timestamp !== driveConfig.lastBatchTimestamp) {
            setNewFile(result.file); setDriveConfig(prev => { const next = { ...prev, lastBatchTimestamp: result.timestamp }; saveDriveConfig(next); return next; });
          }
        } catch (e) { setSyncErrors(prev => ({ ...prev, batch: true })); }
        setIsSyncing(prev => ({ ...prev, batch: false }));
      }
      if (driveConfig.evidenceBridgeUrl) {
        try {
          const cloudFiles = await fetchEvidenceBridge(driveConfig.evidenceBridgeUrl);
          if (cloudFiles && cloudFiles.length > 0) {
            const allPastReports = await getSavedReports(false);
            for (const fileObj of cloudFiles) {
              const fileNameLower = fileObj.name.toLowerCase().trim();
              for (const report of allPastReports) {
                let reportWasUpdated = false;
                const updatedAnomalies = report.anomalies.map(record => {
                  const ref = record.caseReference?.toLowerCase().trim();
                  if (ref && ref.length > 3 && !record.evidenceFile && (fileNameLower.includes(ref))) {
                    reportWasUpdated = true;
                    return { ...record, evidenceFile: { name: fileObj.name, data: fileObj.data, type: fileObj.type } };
                  }
                  return record;
                });
                if (reportWasUpdated) {
                  await updateReport({ ...report, anomalies: updatedAnomalies });
                  if (report.id === currentReportId) setAnomalies(updatedAnomalies);
                }
              }
            }
          }
        } catch (e) {}
      }
    } finally { pollingRef.current = false; }
  }, [driveConfig, isAuthenticated, currentReportId]);

  useEffect(() => { if (isAuthenticated) { const interval = setInterval(pollCloudFiles, 60000); pollCloudFiles(); return () => clearInterval(interval); } }, [pollCloudFiles, isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden text-slate-900">
        <div className="bg-white p-10 rounded-[2.5rem] shadow-2xl border border-slate-100 w-full max-md animate-bounce-in">
          <div className="flex justify-center mb-8"><div className="bg-indigo-600 p-4 rounded-3xl shadow-xl"><ShieldCheck className="text-white" size={32} /></div></div>
          <h1 className="text-3xl font-black text-slate-900 mb-2 text-center uppercase tracking-tight">Chargeback Portal</h1>
          <div className="space-y-6">
            {errorMessage && <div className="bg-red-50 border border-red-100 text-red-600 p-5 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-3"><AlertTriangle size={16} /><span>{errorMessage}</span></div>}
            {authStep === 'email' && (
              <form onSubmit={handleEmailSubmit} className="space-y-6">
                 <input type="email" placeholder="name@company.com" className="w-full p-5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-center text-sm outline-none focus:border-indigo-500 text-slate-900" value={emailInput} onChange={(e) => setEmailInput(e.target.value)} required />
                 <button type="submit" disabled={isSendingCode} className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-indigo-700 shadow-xl transition-all flex items-center justify-center gap-3">
                   {isSendingCode ? <RefreshCw className="animate-spin" size={18} /> : <>Verify Identity <ChevronRight size={14}/></>}
                 </button>
                 <div className="pt-4 border-t border-slate-100"><button type="button" onClick={() => setAuthStep('master-key')} className="w-full py-2 text-slate-300 hover:text-slate-500 text-[9px] font-black uppercase tracking-[0.2em]">Setup Bypass</button></div>
              </form>
            )}
            {authStep === 'master-key' && (
              <div className="space-y-6 animate-fade-in">
                <input type="password" placeholder="••••••••" className={`w-full p-5 bg-slate-50 border ${authError ? 'border-red-500' : 'border-slate-200'} rounded-2xl font-mono text-center text-lg outline-none focus:border-indigo-500 text-slate-900`} value={passwordInput} onChange={(e) => { setPasswordInput(e.target.value); setAuthError(false); }} />
                <button onClick={() => { if (passwordInput === PORTAL_ACCESS_KEY) handleLoginSuccess('', 'BYPASS'); else setAuthError(true); }} className="w-full py-5 bg-slate-900 text-white rounded-2xl font-black uppercase tracking-widest text-xs">Authenticate</button>
              </div>
            )}
            {authStep === 'mfa' && (
              <form onSubmit={(e) => { e.preventDefault(); if (mfaInput === generatedCode) handleLoginSuccess(emailInput, 'MFA'); else setAuthError(true); }} className="space-y-6">
                <input type="text" placeholder="000000" className={`w-full p-5 bg-slate-50 border border-slate-200 rounded-2xl font-black text-center text-2xl tracking-[0.5em] outline-none text-slate-900`} value={mfaInput} onChange={(e) => setMfaInput(e.target.value.replace(/[^0-9]/g, '').slice(0,6))} required />
                <button type="submit" className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs">Finalize Login</button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex overflow-hidden text-slate-900">
      <div className="fixed top-6 right-6 z-[2000] flex flex-col gap-3 pointer-events-none">
        {globalToasts.map(toast => (
          <div key={toast.id} className="bg-white/80 backdrop-blur-xl border border-indigo-100 p-5 rounded-3xl shadow-2xl flex items-start gap-4 animate-bounce-in max-w-xs pointer-events-auto">
            <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-lg shadow-indigo-100 shrink-0">
              <MessageSquare size={18} />
            </div>
            <div className="overflow-hidden">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-black uppercase text-slate-900 truncate">{toast.sender}</span>
                <span className="text-[8px] font-black uppercase text-indigo-600 border border-indigo-100 px-1 rounded">{toast.role}</span>
              </div>
              <p className="text-xs font-bold text-slate-600 truncate">{toast.text}</p>
            </div>
          </div>
        ))}
      </div>

      <HistorySidebar 
        isOpen={isSidebarOpen} toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} reports={savedReports} currentReportId={currentReportId}
        onLoad={(report) => { setAnomalies(report.anomalies); setCurrentReportId(report.id); setHasCompared(true); setViewMode('analysis'); setIsSidebarOpen(false); setIsChatOpen(false); }}
        onDelete={async (id, perm) => { await deleteReport(id, perm); loadHistory(); }}
        onRestoreReport={async (id) => { await restoreReport(id); loadHistory(); }}
        onRename={async (id, name) => { await renameReport(id, name); loadHistory(); }}
        onClearAll={async () => { if(confirm("Clear history?")) { await clearAllReports(); loadHistory(); } }}
        onLogout={handleLogout}
        onCardClick={handleOpenRecord}
        onUpdateField={(rec, field, val) => updateTicketingField(field, val, rec)}
        currentUserRole={effectiveRole}
        onOpenChat={() => { setIsChatOpen(!isChatOpen); setIsSidebarOpen(false); }}
        isChatActive={isChatOpen}
      />

      {isChatOpen && currentUser && (
        <ChatSidebar currentUser={currentUser} onClose={() => setIsChatOpen(false)} />
      )}

      <div className="flex-1 ml-20 flex flex-col h-screen overflow-y-auto">
        {viewMode === 'archive' ? (
          <HistoryArchive reports={savedReports} isCloudActive={!!getCloudConfig()} onCardClick={handleOpenRecord} onUpdateField={(rec, field, val) => updateTicketingField(field, val, rec)} currentUserRole={effectiveRole} />
        ) : viewMode === 'priority' ? (
          <div className="p-10 max-w-7xl mx-auto w-full space-y-10 pb-20 animate-fade-in">
             <header className="flex justify-between items-center mb-8">
               <div className="flex items-center gap-6">
                 <button onClick={() => setViewMode('analysis')} className="p-3 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:text-indigo-600 transition-all shadow-sm">
                   <ArrowLeft size={24} />
                 </button>
                 <div>
                   <h1 className="text-3xl font-black text-slate-900 tracking-tight uppercase leading-none flex items-center gap-3">
                     Priority Travel <span className="text-purple-600 italic">Pipeline</span>
                     <Sparkles size={24} className="text-purple-500 animate-pulse" />
                   </h1>
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-2 flex items-center gap-2">
                     <LayoutGrid size={12} className="text-purple-500" />
                     {futureTravelAlerts.length} High-Urgency Flight Matches Detected
                   </p>
                 </div>
               </div>
             </header>

             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-8">
                {futureTravelAlerts.map((record, i) => (
                  <DisputeCard 
                    key={i} 
                    record={record} 
                    isCloudActive={!!getCloudConfig()} 
                    onClick={() => handleOpenRecord(record)} 
                    onUpdateField={(rec, field, val) => updateTicketingField(field, val, rec)}
                    canEdit={canEditChargeback}
                    className="h-full border-purple-200 bg-purple-50/10"
                  />
                ))}
                {futureTravelAlerts.length === 0 && (
                  <div className="col-span-full py-40 text-center bg-white rounded-[3rem] border-2 border-dashed border-slate-200">
                    <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-6"><CheckCircle size={40} className="text-emerald-500"/></div>
                    <h3 className="text-xl font-black text-slate-900 mb-2 tracking-tight">Pipeline Clear</h3>
                    <p className="text-sm font-bold text-slate-400 italic">No future travel discrepancies are currently pending.</p>
                    <button onClick={() => setViewMode('analysis')} className="mt-8 px-8 py-3 bg-indigo-600 text-white rounded-xl font-black text-[10px] uppercase tracking-widest shadow-lg">Return to Scan Hub</button>
                  </div>
                )}
             </div>
          </div>
        ) : (
          <div className="p-10 max-w-7xl mx-auto w-full space-y-10 pb-20">
            <header className="flex justify-between items-center mb-12">
              <div className="flex items-center gap-6">
                <div className="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-indigo-100"><ShieldCheck size={32} /></div>
                <div>
                  <h1 className="text-3xl font-black text-slate-900 tracking-tight uppercase leading-none">Chargeback <span className="text-indigo-600 italic">Portal</span></h1>
                  <div className="flex flex-col gap-0.5 mt-2">
                    <span className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-1.5">
                      {formattedUserName}
                      <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                    </span>
                    <span className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">{formattedRoleTitle}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <button onClick={() => setShowNotifications(!showNotifications)} className={`p-4 bg-white border border-slate-200 rounded-2xl shadow-sm transition-all hover:bg-slate-50 ${totalNotifications > 0 ? (slaAlerts.length > 0 ? 'text-red-600' : 'text-indigo-600') : 'text-slate-400'}`}>
                    <Bell size={20} className={totalNotifications > 0 ? 'animate-bounce' : ''} />
                    {totalNotifications > 0 && (
                      <span className={`absolute top-2 right-2 w-5 h-5 ${slaAlerts.length > 0 ? 'bg-red-600' : 'bg-indigo-600'} text-white text-[9px] font-black rounded-full flex items-center justify-center border-2 border-white`}>
                        {totalNotifications}
                      </span>
                    )}
                  </button>
                  {showNotifications && (
                    <div className="absolute top-16 right-0 w-80 bg-white rounded-3xl shadow-2xl border border-slate-100 z-[100] animate-bounce-in overflow-hidden">
                       <div className="p-1 flex bg-slate-100 border-b border-slate-100">
                          <button onClick={() => setNotificationTab('mentions')} className={`flex-1 py-3 text-[8px] font-black uppercase tracking-tight rounded-xl transition-all ${notificationTab === 'mentions' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}>Mentions ({unreadCount})</button>
                          <button onClick={() => setNotificationTab('future')} className={`flex-1 py-3 text-[8px] font-black uppercase tracking-tight rounded-xl transition-all ${notificationTab === 'future' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400'}`}>Future ({futureTravelAlerts.length})</button>
                          <button onClick={() => setNotificationTab('sla')} className={`flex-1 py-3 text-[8px] font-black uppercase tracking-tight rounded-xl transition-all ${notificationTab === 'sla' ? 'bg-red-600 text-white shadow-lg' : 'text-slate-400'}`}>SLA Breaches ({slaAlerts.length})</button>
                       </div>
                       
                       <div className="max-h-96 overflow-y-auto custom-scrollbar">
                         {notificationTab === 'mentions' ? (
                           currentUser?.notifications && currentUser.notifications.length > 0 ? (
                             currentUser.notifications.map(notif => (
                               <button key={notif.id} onClick={() => handleOpenNotification(notif)} className={`w-full p-4 border-b border-slate-50 text-left hover:bg-slate-50 transition-colors flex gap-3 ${!notif.isRead ? 'bg-indigo-50/30' : ''}`}>
                                  <div className="p-2 bg-indigo-100 rounded-xl text-indigo-600 shrink-0 h-10 w-10 flex items-center justify-center"><AtSign size={16}/></div>
                                  <div className="overflow-hidden">
                                    <p className="text-[10px] font-black text-slate-900 uppercase tracking-tight mb-0.5">{notif.caseReference}</p>
                                    <p className="text-[11px] font-bold text-slate-600 truncate">{notif.fromEmail.split('@')[0]} mentioned you</p>
                                    <p className="text-[9px] text-slate-400 mt-1 italic leading-relaxed truncate">"{notif.snippet}"</p>
                                  </div>
                               </button>
                             ))
                           ) : <div className="p-12 text-center text-slate-400 font-bold italic text-xs">No active mentions</div>
                         ) : notificationTab === 'future' ? (
                            futureTravelAlerts.length > 0 ? (
                              <div className="bg-slate-50 p-2">
                                <button onClick={() => { setViewMode('priority'); setShowNotifications(false); }} className="w-full py-2 mb-2 bg-purple-600 text-white rounded-lg text-[9px] font-black uppercase tracking-widest shadow-md hover:bg-purple-700 transition-all flex items-center justify-center gap-2">
                                  <LayoutGrid size={12}/> View All simultaneously
                                </button>
                                {futureTravelAlerts.map(rec => (
                                  <button key={rec.caseReference} onClick={() => handleOpenRecord(rec)} className="w-full p-4 mb-1 border rounded-xl border-slate-100 text-left hover:bg-purple-50 transition-colors flex gap-3 bg-white">
                                    <div className="p-2 bg-purple-600 text-white rounded-xl shrink-0 h-10 w-10 flex items-center justify-center"><Plane size={16}/></div>
                                    <div className="overflow-hidden">
                                      <div className="flex items-center justify-between mb-0.5">
                                        <p className="text-[10px] font-black text-purple-700 uppercase tracking-tight">{rec.caseReference}</p>
                                        <span className="text-[8px] font-black bg-purple-600 text-white px-1.5 py-0.5 rounded">PRIORITY</span>
                                      </div>
                                      <p className="text-[11px] font-bold text-slate-700 truncate">Future Travel Detected</p>
                                      <p className="text-[9px] text-purple-600 mt-1 font-black">Departs: {rec.travelDate}</p>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            ) : <div className="p-12 text-center text-slate-400 font-bold italic text-xs">No pending future travel cases</div>
                         ) : (
                            slaAlerts.length > 0 ? (
                              slaAlerts.map(rec => (
                                <div key={rec.caseReference} className="w-full p-4 border-b border-slate-50 bg-red-50/30 flex gap-3">
                                   <div className="p-2 bg-red-600 text-white rounded-xl shrink-0 h-10 w-10 flex items-center justify-center"><Timer size={16}/></div>
                                   <div className="overflow-hidden flex-1">
                                      <div className="flex items-center justify-between mb-0.5">
                                        <p className="text-[10px] font-black text-red-700 uppercase tracking-tight">{rec.caseReference}</p>
                                        <span className="text-[8px] font-black bg-red-600 text-white px-1.5 py-0.5 rounded animate-pulse">OVERDUE</span>
                                      </div>
                                      <p className="text-[11px] font-bold text-slate-700 truncate">Aging Chargeback (> 6 Days)</p>
                                      <div className="flex gap-2 mt-2">
                                         <button onClick={() => updateTicketingField('internalSlaStatus', 'ACCEPTED', rec)} className="flex-1 py-1.5 bg-white border border-red-200 text-red-600 text-[8px] font-black uppercase rounded-lg hover:bg-red-600 hover:text-white transition-all">Accept</button>
                                         <button onClick={() => updateTicketingField('internalSlaStatus', 'DISMISSED', rec)} className="flex-1 py-1.5 bg-slate-100 text-slate-500 text-[8px] font-black uppercase rounded-lg hover:bg-slate-200 transition-all">Dismiss</button>
                                         <button onClick={() => handleOpenRecord(rec)} className="p-1.5 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-all"><Eye size={12}/></button>
                                      </div>
                                   </div>
                                </div>
                              ))
                            ) : <div className="p-12 text-center text-slate-400 font-bold italic text-xs">All records within 6-day SLA</div>
                         )}
                       </div>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2.5 px-6 py-3 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-2xl shadow-sm"><Wifi size={16} className="animate-pulse" /><span className="text-[11px] font-black uppercase tracking-[0.15em]">Live Sync</span></div>
                <button onClick={() => setShowSyncSettings(true)} className="p-4 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:text-indigo-600 shadow-sm transition-all"><SettingsIcon size={20} /></button>
              </div>
            </header>

            <DashboardStats data={globalAnomalies} />
            
            {futureTravelAlerts.length > 0 && (
              <div className="bg-purple-600 rounded-[2.5rem] p-8 text-white shadow-2xl shadow-purple-200 animate-bounce-in flex flex-col md:flex-row items-center gap-8 border border-purple-400">
                <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center shadow-inner shrink-0">
                  <PlaneTakeoff size={32} className="text-white animate-pulse" />
                </div>
                <div className="flex-1 text-center md:text-left">
                  <h3 className="text-xl font-black uppercase tracking-tight">Future Travel Protocol Active</h3>
                  <p className="text-purple-100 font-bold text-sm mt-1">Found {futureTravelAlerts.length} incoming chargebacks with future flight dates. Analyst action required.</p>
                </div>
                <button onClick={() => setViewMode('priority')} className="px-8 py-4 bg-white text-purple-700 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl hover:bg-purple-50 transition-all flex items-center gap-2">
                  <LayoutGrid size={16} /> View All High-Priority Cases
                </button>
              </div>
            )}

            {slaAlerts.length > 0 && (
              <div className="bg-red-600 rounded-[2.5rem] p-8 text-white shadow-2xl shadow-red-200 animate-bounce-in flex flex-col md:flex-row items-center gap-8 border border-red-400">
                <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center shadow-inner shrink-0">
                  <Timer size={32} className="text-white animate-pulse" />
                </div>
                <div className="flex-1 text-center md:text-left">
                  <h3 className="text-xl font-black uppercase tracking-tight">Critical SLA Breach Detected</h3>
                  <p className="text-red-100 font-bold text-sm mt-1">Identified {slaAlerts.length} records stagnating for over 6 days. Immediate resolution needed.</p>
                </div>
                <button onClick={() => { setNotificationTab('sla'); setShowNotifications(true); }} className="px-8 py-4 bg-white text-red-700 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl hover:bg-red-50 transition-all">Process SLA Bin</button>
              </div>
            )}

            <div className="pt-10 border-t border-slate-200/60">
               <div className="flex items-center gap-3 mb-8 text-slate-400"><HardDrive size={18} /><h2 className="text-[11px] font-black uppercase tracking-[0.25em]">Chargeback Scan Hub</h2></div>
               <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                <DropZone label="Master Database" file={baseFile} onFileSelect={setBaseFile} onClear={() => setBaseFile(null)} isDriveSynced={!!driveConfig.baseFileId} isSyncing={isSyncing.base} isSyncError={syncErrors.base} onOpenSettings={() => setShowSyncSettings(true)} />
                <DropZone label="New Chargebacks" file={newFile} onFileSelect={setNewFile} onClear={() => setNewFile(null)} isDriveSynced={!!driveConfig.batchBridgeUrl} isSyncing={isSyncing.batch} isSyncError={syncErrors.batch} onOpenSettings={() => setShowSyncSettings(true)} />
                <DropZone label="Opayo Bridge" file={opayoFile} onFileSelect={setOpayoFile} onClear={() => setOpayoFile(null)} isSecondary isDriveSynced={!!driveConfig.opayoBridgeUrl} isSyncing={isSyncing.opayo} isSyncError={syncErrors.opayo} onOpenSettings={() => setShowSyncSettings(true)} />
                <DropZone label="Penair Hub" file={penairFile} onFileSelect={setPenairFile} onClear={() => setPenairFile(null)} isSecondary isDriveSynced={!!driveConfig.penairBridgeUrl} isSyncing={isSyncing.penair} isSyncError={syncErrors.penair} onOpenSettings={() => setShowSyncSettings(true)} />
              </div>
            </div>

            <div className="flex flex-col items-center gap-4 pt-8">
              <button disabled={!baseFile || !newFile || isProcessing} onClick={() => performAnalysis(baseFile!, newFile!, opayoFile, penairFile)} className="px-20 py-6 bg-slate-900 text-white rounded-[2rem] font-black text-[10px] uppercase tracking-[0.3em] shadow-2xl hover:bg-indigo-600 disabled:opacity-30 flex items-center gap-4 transition-all">
                {isProcessing ? <RefreshCw className="animate-spin" size={18} /> : <><Zap size={18} className="text-indigo-400" /> Run Scan Cycle</>}
              </button>
            </div>

            {hasCompared && (
              <div className="animate-fade-in space-y-8 mt-12">
                {anomalies.length > 0 ? (
                    <ResultTable data={anomalies} onCaseRefClick={handleOpenRecord} onUpdateField={(rec, f, v) => updateTicketingField(f, v, rec)} onPreviewFile={handlePreviewFile} canEditTicketing={canEditTicketing} canEditRefunds={canEditRefunds} canEditChargeback={canEditChargeback} />
                ) : (
                    <div className="bg-white rounded-[2rem] p-12 text-center border border-slate-100 shadow-xl"><p className="text-slate-400 font-black uppercase tracking-widest text-xs italic">No discrepancies identified</p></div>
                )}
              </div>
            )}
            <StatusBubble show={showNoChange} onDismiss={() => setShowNoChange(false)} />
          </div>
        )}
      </div>

      {isProcessing && <ProcessingPill stage={processingStage} error={processingError} />}

      {showSyncSettings && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/10 backdrop-blur-md animate-fade-in" onClick={() => setShowSyncSettings(false)}>
           <div className="w-full max-w-4xl bg-white rounded-[2.5rem] p-0 shadow-2xl border border-white animate-bounce-in overflow-hidden flex flex-col max-h-[85vh]" onClick={e => e.stopPropagation()}>
              <div className="flex bg-slate-50 border-b border-slate-100 shrink-0">
                <button onClick={() => setSettingsTab('cloud')} className={`flex-1 py-5 text-[11px] font-black uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 ${settingsTab === 'cloud' ? 'bg-white text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}><Cloud size={16} /> Cloud Link</button>
                <button onClick={() => setSettingsTab('security')} className={`flex-1 py-5 text-[11px] font-black uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 ${settingsTab === 'security' ? 'bg-white text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}><ShieldAlert size={16} /> Security</button>
                <button onClick={() => setSettingsTab('users')} className={`flex-1 py-5 text-[11px] font-black uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 ${settingsTab === 'users' ? 'bg-white text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}><Users size={16} /> Identity Registry</button>
              </div>
              
              <div className="p-10 space-y-8 overflow-y-auto custom-scrollbar flex-1">
                 {settingsTab === 'cloud' && (
                   <div className="space-y-8 animate-fade-in">
                      <div className="bg-indigo-50/50 p-8 rounded-3xl border border-indigo-100 space-y-6">
                        <div className="flex items-center gap-3 text-indigo-700"><Database size={20} /><h3 className="text-sm font-black uppercase tracking-widest">Supabase Config</h3></div>
                        <div className="grid grid-cols-1 gap-4">
                           <input type="text" value={cloudConfig.url} onChange={e => setCloudConfigState(prev => ({ ...prev, url: e.target.value }))} placeholder="https://xxxx.supabase.co" className="w-full px-5 py-3.5 bg-white border border-slate-200 rounded-2xl font-bold text-sm outline-none focus:border-indigo-600 transition-all" />
                           <input type="password" value={cloudConfig.key} onChange={e => setCloudConfigState(prev => ({ ...prev, key: e.target.value }))} placeholder="Service Key" className="w-full px-5 py-3.5 bg-white border border-slate-200 rounded-2xl font-mono text-sm outline-none focus:border-indigo-600 transition-all" />
                        </div>
                        <button onClick={async () => { saveCloudConfig({ ...cloudConfig, enabled: true }); const res = await testConnection(); alert(res.message); if (res.success) loadHistory(); }} className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-indigo-700 shadow-lg flex items-center gap-2"><Wifi size={14} /> Establish Connection</button>
                      </div>

                      <div className="space-y-4">
                        <div className="flex items-center gap-3 text-slate-700"><HardDrive size={20} /><h3 className="text-sm font-black uppercase tracking-widest">Automation Bridges</h3></div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <div className="space-y-1.5"><label className="text-[9px] font-black text-slate-400 uppercase">Master File ID</label><input type="text" value={driveConfig.baseFileId} onChange={e => setDriveConfig(prev => ({ ...prev, baseFileId: e.target.value }))} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono" /></div>
                           <div className="space-y-1.5"><label className="text-[9px] font-black text-slate-400 uppercase">Batch Bridge URL</label><input type="text" value={driveConfig.batchBridgeUrl} onChange={e => setDriveConfig(prev => ({ ...prev, batchBridgeUrl: e.target.value }))} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono" /></div>
                           <div className="space-y-1.5"><label className="text-[9px] font-black text-slate-400 uppercase">Opayo Bridge URL</label><input type="text" value={driveConfig.opayoBridgeUrl} onChange={e => setDriveConfig(prev => ({ ...prev, opayoBridgeUrl: e.target.value }))} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono" /></div>
                           <div className="space-y-1.5"><label className="text-[9px] font-black text-slate-400 uppercase">Evidence Bridge URL</label><input type="text" value={driveConfig.evidenceBridgeUrl} onChange={e => setDriveConfig(prev => ({ ...prev, evidenceBridgeUrl: e.target.value }))} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono" /></div>
                        </div>
                      </div>
                   </div>
                 )}

                 {settingsTab === 'security' && (
                   <div className="space-y-8 animate-fade-in">
                      <div className="p-8 bg-slate-50 border border-slate-200 rounded-3xl space-y-6">
                        <div className="flex items-center gap-3 text-emerald-700"><MailIcon size={20} /><h3 className="text-sm font-black uppercase tracking-widest">MFA Dispatch Config</h3></div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                           <input type="text" value={emailConfig.serviceId} onChange={e => setEmailConfig(prev => ({ ...prev, serviceId: e.target.value }))} placeholder="Service ID" className="w-full px-5 py-3.5 bg-white border border-slate-200 rounded-2xl" />
                           <input type="text" value={emailConfig.templateId} onChange={e => setEmailConfig(prev => ({ ...prev, templateId: e.target.value }))} placeholder="Template ID" className="w-full px-5 py-3.5 bg-white border border-slate-200 rounded-2xl" />
                           <input type="text" value={emailConfig.publicKey} onChange={e => setEmailConfig(prev => ({ ...prev, publicKey: e.target.value }))} placeholder="Public Key" className="col-span-full w-full px-5 py-3.5 bg-white border border-slate-200 rounded-2xl" />
                        </div>
                        <div className="flex items-center gap-3 cursor-pointer" onClick={() => setEmailConfig(prev => ({ ...prev, enabled: !prev.enabled }))}>
                          {emailConfig.enabled ? <ToggleRight className="text-emerald-600" size={32} /> : <ToggleLeft className="text-slate-300" size={32} />}
                          <span className="text-xs font-black uppercase text-slate-600">Active MFA Enforcement</span>
                        </div>
                      </div>
                   </div>
                 )}

                 {settingsTab === 'users' && (
                   <div className="space-y-8 animate-fade-in">
                      <div className="p-8 bg-white border-2 border-slate-100 rounded-3xl shadow-sm space-y-6">
                        <div className="flex items-center gap-3 text-indigo-700"><UserPlus size={20} /><h3 className="text-sm font-black uppercase tracking-widest">Authorize Work Identity</h3></div>
                        <form onSubmit={async (e) => { e.preventDefault(); await createPortalUser(newUserEmail, newUserRole); const u = await listPortalUsers(); setPortalUsers(u); setNewUserEmail(""); }} className="grid grid-cols-1 md:grid-cols-12 gap-4">
                           <div className="md:col-span-6"><input type="email" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} placeholder="employee@company.com" className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-sm outline-none focus:border-indigo-600" /></div>
                           <div className="md:col-span-4">
                             <select value={newUserRole} onChange={e => setNewUserRole(e.target.value as UserRole)} className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-black text-[10px] uppercase appearance-none">
                               <option value="ANALYST">Analyst (Chargebacks)</option>
                               <option value="TICKETING">Ticketing Team</option>
                               <option value="REFUNDS">Refunds Team</option>
                               <option value="ADMIN">System Administrator</option>
                             </select>
                           </div>
                           <div className="md:col-span-2"><button type="submit" className="w-full h-full bg-indigo-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg">Authorize</button></div>
                        </form>
                      </div>

                      <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
                         <table className="w-full text-left">
                            <thead className="bg-slate-50 border-b border-slate-100">
                              <tr>
                                <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase">Work Email</th>
                                <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase">Role</th>
                                <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase">Status</th>
                                <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                              {portalUsers.map(user => (
                                <tr key={user.id} className="hover:bg-slate-50/50">
                                   <td className="px-6 py-4 text-xs font-bold">{user.email}</td>
                                   <td className="px-6 py-4">
                                     <select value={user.role} onChange={(e) => handleUpdateRole(user.id, e.target.value as UserRole)} className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-lg text-[10px] font-black uppercase border-none outline-none">
                                        <option value="ANALYST">Analyst</option>
                                        <option value="TICKETING">Ticketing</option>
                                        <option value="REFUNDS">Refunds</option>
                                        <option value="ADMIN">Admin</option>
                                     </select>
                                   </td>
                                   <td className="px-6 py-4">
                                     <button onClick={() => handleToggleUserStatus(user)} className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase border ${user.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-red-50 text-red-700 border-red-100'}`}>{user.status}</button>
                                   </td>
                                   <td className="px-6 py-4 text-right">
                                     <button onClick={() => handleRemoveUser(user.id)} className="p-2 text-slate-300 hover:text-red-500 rounded-lg transition-all"><Trash size={16}/></button>
                                   </td>
                                </tr>
                              ))}
                            </tbody>
                         </table>
                      </div>
                   </div>
                 )}
              </div>

              <div className="p-8 border-t border-slate-100 flex gap-4 shrink-0 bg-slate-50">
                  <button onClick={() => setShowSyncSettings(false)} className="flex-1 py-4 border-2 border-slate-200 text-slate-400 rounded-2xl font-black text-xs uppercase hover:bg-white transition-all">Cancel</button>
                  <button onClick={() => { saveCloudConfig(cloudConfig); saveDriveConfig(driveConfig); saveEmailConfig(emailConfig); setShowSyncSettings(false); pollCloudFiles(); loadHistory(); }} className="flex-[2] py-4 bg-indigo-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-indigo-700 shadow-xl transition-all">Commit Configuration</button>
              </div>
           </div>
        </div>
      )}

      {selectedRecord && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-6 bg-slate-900/60 backdrop-blur-md" onClick={handleCloseRecord}>
          <div className="w-full max-w-7xl bg-slate-50 rounded-[2.5rem] shadow-2xl border border-white overflow-hidden flex flex-col max-h-[95vh]" onClick={e => e.stopPropagation()}>
            {isSelectedRecordLocked && (
              <div className="bg-amber-600 text-white py-3 px-8 flex items-center justify-center gap-3 shrink-0 shadow-lg z-50 animate-fade-in"><ShieldAlert size={18} className="animate-pulse" /><span className="text-xs font-black uppercase tracking-widest">Editing Restricted: {selectedRecord.currentLock?.user} is currently updating this case.</span></div>
            )}
            
            <div className={`p-8 border-b border-slate-100 flex justify-between items-start ${selectedRecord.opayoMatch === 'MATCH' ? 'bg-emerald-50' : 'bg-white'}`}>
              <div className="flex items-center gap-6">
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-xl ${selectedRecord.opayoMatch === 'MATCH' ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white'}`}>{selectedRecord.opayoMatch === 'MATCH' ? <CheckCircle2 size={32} /> : <FileText size={32} />}</div>
                <div><h2 className="text-3xl font-black text-slate-900 tracking-tight leading-none">{selectedRecord.merchant}</h2><p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] mt-2">Ref: <span className="text-slate-900 font-mono">{selectedRecord.caseReference}</span></p></div>
              </div>
              <button onClick={handleCloseRecord} className="p-3 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-slate-900 shadow-sm transition-all"><X size={20} /></button>
            </div>

            <div className="flex flex-1 overflow-hidden">
               <div className="flex-[2] p-10 space-y-8 overflow-y-auto custom-scrollbar border-r border-slate-200">
                  <div className="bg-white rounded-3xl p-8 border-2 border-indigo-100 shadow-xl mb-8 animate-fade-in">
                     <div className="flex items-center gap-3 mb-6"><BellRing size={18} className="text-indigo-600" /><h3 className="text-xs font-black uppercase text-indigo-700">Analyst Request Hub</h3></div>
                     <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        <div className="space-y-4">
                           <textarea value={rfiInput} onChange={e => setRfiInput(e.target.value)} disabled={!canEditChargeback || isSelectedRecordLocked} placeholder="Analysts only: issue a data request." className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-4 text-xs font-bold text-slate-900 outline-none focus:border-indigo-600 min-h-[100px] resize-none" />
                           {canEditChargeback && !isSelectedRecordLocked && <button onClick={() => { if(!rfiInput.trim()) return; updateTicketingField('rfiMessage', rfiInput); updateTicketingField('rfiStatus', 'PENDING'); setRfiInput(""); }} className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-black text-[10px] uppercase shadow-lg">Issue Request</button>}
                        </div>
                        <div className="bg-slate-50/50 rounded-2xl p-6 border border-slate-100">
                           {selectedRecord.rfiStatus === 'PENDING' ? (
                              <div className="space-y-4"><div className="p-4 bg-indigo-50 border border-indigo-100 rounded-xl"><p className="text-[10px] font-black text-indigo-700 uppercase mb-1">Incoming Request:</p><p className="text-xs font-bold text-slate-700 italic">"{selectedRecord.rfiMessage}"</p></div><EvidenceDropZone label="Fulfill Request" sublabel="Upload resolution evidence" onFileSelect={handleRfiFulfillment} onPreview={handlePreviewFile} existingFile={selectedRecord.rfiAttachment} disabled={!canFulfillRequests || isSelectedRecordLocked} /></div>
                           ) : selectedRecord.rfiStatus === 'RESOLVED' ? (
                              <div className="text-center space-y-4 animate-fade-in"><CheckCircle size={32} className="text-emerald-600 mx-auto" /><h4 className="text-sm font-black uppercase">Fulfilled</h4>{selectedRecord.rfiAttachment && <button onClick={() => handlePreviewFile(selectedRecord.rfiAttachment)} className="text-[10px] font-black text-indigo-600 underline">View Attachment</button>}</div>
                           ) : <div className="text-center py-8 opacity-40 grayscale"><BellRing size={48} className="mx-auto text-slate-300 mb-4" /><p className="text-[10px] font-black uppercase">No Active Requests</p></div>}
                        </div>
                     </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <DetailSection title="Core Ledger" icon={Receipt} colorClass="text-slate-600">
                      <DataRow label="DUE DATE" value={selectedRecord.dueDate} icon={Calendar} />
                      <DataRow label="TRANSACTION DATE" value={selectedRecord.transactionDate} icon={Clock} />
                      <DataRow label="CARD LAST 4" value={`•••• ${selectedRecord.cardLast4}`} icon={CreditCard} isMono />
                      <div className="pt-4 border-t border-slate-50">
                        <div className="flex flex-col"><span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">TRANSACTION VALUE</span><span className="text-xl font-black text-slate-900">{Number(String(selectedRecord.transactionAmount).replace(/[^0-9.-]+/g,"")).toLocaleString('en-GB', { style: 'currency', currency: 'GBP' })}</span></div>
                      </div>
                    </DetailSection>

                    <DetailSection title="Analyst Oversight" icon={ClipboardEdit} colorClass="text-purple-600">
                      <DropdownItem label="SCAM STATUS" value={selectedRecord.scam} options={['Scam', 'No Scam']} onChange={(val: string) => updateTicketingField('scam', val)} disabled={!canEditChargeback || isSelectedRecordLocked} icon={ShieldAlert} />
                      <TextAreaInput label="CHARGEBACK REMARKS" value={selectedRecord.chargebackRemarks} onChange={(val: string) => updateTicketingField('chargebackRemarks', val)} disabled={!canEditChargeback || isSelectedRecordLocked} theme="purple" icon={ClipboardEdit} />
                    </DetailSection>

                    <DetailSection title="Opayo Context" icon={Fingerprint} colorClass="text-emerald-600">
                       <DataRow label="LINK REFERENCE" value={selectedRecord.opayoReference} isMono icon={LinkIcon} />
                       <DataRow label="BOOKING ADDRESS" value={selectedRecord.bookingAddress} icon={MapPin} />
                       <DataRow label="TRANS ADDRESS" value={selectedRecord.transAddress} icon={Navigation} />
                    </DetailSection>

                    <DetailSection title="Penair Enrichment" icon={Plane} colorClass="text-blue-600">
                       <div className="grid grid-cols-2 gap-x-4">
                         <DataRow label="FOLDER NO" value={selectedRecord.folderNumber} isMono />
                         <DataRow label="AIRLINE" value={selectedRecord.airlineCode} icon={Plane} />
                         <div className="col-span-2 py-3 border-b border-slate-50">
                            <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest mb-1">FLIGHT PATH</span>
                            <div className="flex items-center gap-2 mt-1">
                               <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-black border border-blue-100">{selectedRecord.origin || '??'}</span>
                               <Navigation2 size={12} className="text-slate-300 rotate-90" />
                               <span className="px-2 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-black border border-indigo-100">{selectedRecord.destination || '??'}</span>
                            </div>
                         </div>
                         <DataRow label="TRAVEL DATE" value={selectedRecord.travelDate} icon={Calendar} />
                         <DataRow label="RETURN DATE" value={selectedRecord.returnDate} />
                         <DataRow label="INV DATE" value={selectedRecord.invoiceDate} />
                         <DataRow label="CUSTOMER EMAIL" value={selectedRecord.emailId} icon={MailIcon} />
                       </div>
                    </DetailSection>

                    <div className="lg:col-span-2 space-y-8">
                       <DetailSection title="Ticketing Resolution" icon={Ticket} colorClass="text-indigo-600">
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                             <DropdownItem label="BOOKING STATUS" value={selectedRecord.bookingStatus} options={['Fully Used', 'Partially Used', 'Open', 'Suspended', 'Refunded', 'Exchanged', 'Ticket Not Issued', 'Voided']} onChange={(val: string) => updateTicketingField('bookingStatus', val)} disabled={!canEditTicketing || isSelectedRecordLocked} />
                             <DropdownItem label="SCHEDULE CHANGE" value={selectedRecord.scheduleChange} options={['Yes', 'No', 'N/A']} onChange={(val: string) => updateTicketingField('scheduleChange', val)} disabled={!canEditTicketing || isSelectedRecordLocked} icon={Clock} />
                             <DropdownItem label="NO SHOW" value={selectedRecord.noShow} options={['Yes', 'No', 'N/A']} onChange={(val: string) => updateTicketingField('noShow', val)} disabled={!canEditTicketing || isSelectedRecordLocked} icon={Ban} />
                             <DropdownItem label="PENALTY" value={selectedRecord.cancellationPenalty} options={['Full Refund', 'Partial Refund', 'Unused Taxes as per Collection', 'N/A']} onChange={(val: string) => updateTicketingField('cancellationPenalty', val)} disabled={!canEditTicketing || isSelectedRecordLocked} icon={Undo2} />
                             <div className="md:col-span-2">
                                <TextAreaInput label="TICKETING NOTES" value={selectedRecord.ticketingRemarks} onChange={(val: string) => updateTicketingField('ticketingRemarks', val)} disabled={!canEditTicketing || isSelectedRecordLocked} theme="indigo" icon={MessageSquare} />
                             </div>
                          </div>
                       </DetailSection>
                    </div>
                  </div>
               </div>

               <div className="flex-1 bg-white flex flex-col relative">
                  <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                     <div className="flex items-center gap-3"><div className="p-2 bg-indigo-600 text-white rounded-lg shadow-md"><MessageSquare size={18} /></div><div className="flex flex-col"><h3 className="text-sm font-black uppercase tracking-widest text-slate-900">Case Logs</h3><div className="flex items-center gap-1.5 mt-0.5"><div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></div><span className="text-[8px] font-black text-emerald-600 uppercase tracking-widest">Realtime Active</span></div></div></div>
                     <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">{selectedRecord.comments?.length || 0} Entries</span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-white">
                     {selectedRecord.comments && selectedRecord.comments.length > 0 ? (
                        selectedRecord.comments.map((comment) => (
                           <div key={comment.id} className={`flex flex-col ${comment.user === currentUser?.email ? 'items-end' : 'items-start'} animate-fade-in group/msg`}>
                              <div className="flex items-center gap-2 mb-1.5 px-1"><span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{comment.user.split('@')[0]}</span><span className={`text-[8px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded border ${comment.role === 'ADMIN' ? 'bg-red-50 text-red-600 border-red-100' : 'bg-indigo-50 text-indigo-700 border-indigo-100'}`}>{comment.role}</span></div>
                              {comment.replyToSnippet && (
                                <div className={`flex items-center gap-2 mb-1 px-3 py-1 bg-slate-50 rounded-lg border-l-4 border-indigo-400 max-w-[85%] text-[10px] italic text-slate-500 truncate ${comment.user === currentUser?.email ? 'flex-row-reverse text-right' : ''}`}><Reply size={10} className="shrink-0" /><span>{comment.replyToUser?.split('@')[0]}: {comment.replyToSnippet}</span></div>
                              )}
                              <div className="relative max-w-[90%] transition-all"><div className={`p-4 rounded-2xl text-xs font-bold shadow-sm border ${comment.user === currentUser?.email ? 'bg-indigo-600 text-white border-indigo-700 rounded-tr-none shadow-indigo-100' : 'bg-slate-50 text-slate-800 border-slate-200 rounded-tl-none'}`}>{renderMessageText(comment.message)}</div>{!isSelectedRecordLocked && <button onClick={() => setReplyingTo(comment)} className={`absolute -bottom-2 ${comment.user === currentUser?.email ? '-left-8' : '-right-8'} opacity-0 group-hover/msg:opacity-100 transition-opacity p-1.5 bg-white border border-slate-200 rounded-full text-indigo-600 hover:bg-indigo-50 shadow-sm`} title="Reply to message"><Reply size={12} /></button>}</div>
                              <span className="text-[8px] font-medium text-slate-400 mt-1.5 px-1">{new Date(comment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                           </div>
                        ))
                     ) : <div className="h-full flex flex-col items-center justify-center text-center opacity-40 grayscale space-y-4"><MessageSquare size={48} className="text-slate-300" /><p className="text-[10px] font-black uppercase tracking-widest text-slate-400">No logs yet. Type "@" to mention.</p></div>}
                     <div ref={chatEndRef} />
                  </div>
                  {mentionSearch !== null && filteredMentionUsers.length > 0 && !isSelectedRecordLocked && (
                    <div className="absolute bottom-[90px] left-6 right-6 bg-white border border-indigo-100 rounded-2xl shadow-2xl z-[60] overflow-hidden animate-fade-in">
                       <div className="p-3 bg-indigo-50 border-b border-indigo-100 flex items-center gap-2"><AtSign size={14} className="text-indigo-600" /><span className="text-[10px] font-black uppercase text-indigo-700">Mention User</span></div>
                       <div className="divide-y divide-slate-50">{filteredMentionUsers.map(user => (<button key={user.id} onClick={() => insertMention(user)} className="w-full p-4 flex items-center justify-between hover:bg-indigo-50/50 transition-colors text-left"><div className="flex flex-col"><span className="text-xs font-bold text-slate-900">{user.email}</span><span className="text-[9px] font-black uppercase text-slate-400 tracking-tighter">{user.role}</span></div><ChevronRight size={14} className="text-slate-300" /></button>))}</div>
                    </div>
                  )}
                  <form onSubmit={handleAddComment} className="p-6 bg-slate-50 border-t border-slate-100 space-y-3 shrink-0">
                     {replyingTo && (<div className="flex items-center justify-between bg-indigo-50 border border-indigo-100 px-4 py-2 rounded-xl animate-fade-in"><div className="flex items-center gap-2 overflow-hidden"><Reply size={14} className="text-indigo-600 shrink-0" /><p className="text-[10px] font-bold text-indigo-900 truncate italic">Replying to {replyingTo.user.split('@')[0]}: "{replyingTo.message}"</p></div><button onClick={() => setReplyingTo(null)} className="p-1 text-indigo-400 hover:text-indigo-700 transition-colors"><X size={14}/></button></div>)}
                     <div className="relative"><input ref={inputRef} type="text" value={chatInput} onChange={handleChatInputChange} disabled={isSelectedRecordLocked} placeholder={isSelectedRecordLocked ? 'Locked' : 'Type a message...'} className="w-full bg-white border-2 border-slate-200 rounded-2xl pl-5 pr-14 py-4 text-xs font-bold text-slate-900 focus:border-indigo-600 outline-none shadow-sm transition-all" />{!isSelectedRecordLocked && <button type="submit" disabled={!chatInput.trim()} className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-lg disabled:opacity-30"><Send size={18} /></button>}</div>
                  </form>
               </div>
            </div>

            <div className="px-10 py-6 bg-white border-t border-slate-100 flex items-center justify-between shrink-0">
               <div className="flex items-center gap-4"><span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Active Role: <span className="text-indigo-600">{effectiveRole}</span></span></div>
               <div className="flex items-center gap-3">
                 <button onClick={() => handleDownloadSingleRecord(selectedRecord!)} className="flex items-center gap-2 px-8 py-3.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-2xl font-black text-[11px] uppercase tracking-widest hover:bg-indigo-50 shadow-sm"><Download size={16} /> Download Case Report</button>
                 <button onClick={handleCloseRecord} className="px-10 py-3.5 bg-slate-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest hover:bg-indigo-600 transition-all">Close Detail Window</button>
               </div>
            </div>
          </div>
        </div>
      )}
      {activePreview && <UniversalPreviewModal preview={activePreview} onDismiss={() => setActivePreview(null)} />}
    </div>
  );
}

export default App;
