
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SavedReport, DisputeRecord, CloudConfig, EmailConfig, PortalUser, UserRole, Notification, ChatGroup } from '../types';

const STORAGE_KEY = 'dispute_delta_history_v1';
const CLOUD_CONFIG_KEY = 'dispute_delta_cloud_config';
const EMAIL_CONFIG_KEY = 'dispute_delta_email_config';
const USER_TABLE = 'portal_users';
const MESSAGE_TABLE = 'messages';
const GROUP_TABLE = 'chat_groups';
const MEMBER_TABLE = 'chat_members';

const generateId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

// --- CLIENT MANAGEMENT ---

let supabaseInstance: SupabaseClient | null = null;
let currentConfigKey = '';

const getSupabaseClient = (forceRefresh: boolean = false): SupabaseClient | null => {
  const localConfig = getCloudConfig();
  const finalUrl = (localConfig?.url || '').trim();
  const finalKey = (localConfig?.key || '').trim();

  if (!finalUrl || !finalKey) return null;

  const configKey = `${finalUrl}|${finalKey}`;
  if (!forceRefresh && supabaseInstance && currentConfigKey === configKey) return supabaseInstance;

  try {
    supabaseInstance = createClient(finalUrl, finalKey);
    currentConfigKey = configKey;
    return supabaseInstance;
  } catch (e) { return null; }
};

export const getCloudConfig = (): CloudConfig | null => {
  const envUrl = (window as any).process?.env?.SUPABASE_URL;
  if (envUrl) return { url: envUrl, key: 'PROTECTED', tableName: 'disputes', enabled: true };
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return null;
};

export const saveCloudConfig = (config: CloudConfig) => {
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
  supabaseInstance = null;
};

// --- CHAT GROUPS & DMs ---

export const createChatGroup = async (name: string, members: string[], isDm: boolean = false): Promise<ChatGroup | null> => {
  const client = getSupabaseClient();
  if (!client) return null;
  
  const creator = members[0]; // Assume first member is creator
  const { data: group, error: gErr } = await client
    .from(GROUP_TABLE)
    .insert({ name, creator_email: creator, is_dm: isDm })
    .select()
    .single();

  if (gErr || !group) return null;

  const memberData = members.map(email => ({ group_id: group.id, user_email: email }));
  await client.from(MEMBER_TABLE).insert(memberData);

  return group;
};

export const deleteChatGroup = async (groupId: string): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  
  try {
    // 1. Delete associated messages first to prevent orphaned data or potential constraint blocks
    // channel column in messages table is text and holds the group_id
    await client.from(MESSAGE_TABLE).delete().eq('channel', groupId);
    
    // 2. Delete the group (members are handled by ON DELETE CASCADE in SQL)
    const { error } = await client.from(GROUP_TABLE).delete().eq('id', groupId);
    
    if (error) {
      console.error("Supabase delete error:", error);
      return false;
    }
    return true;
  } catch (e) {
    console.error("Unexpected deletion error:", e);
    return false;
  }
};

export const removeMemberFromGroup = async (groupId: string, email: string): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  const { error } = await client.from(MEMBER_TABLE).delete().eq('group_id', groupId).eq('user_email', email);
  return !error;
};

export const addMemberToGroup = async (groupId: string, email: string): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  const { error } = await client.from(MEMBER_TABLE).insert({ group_id: groupId, user_email: email });
  return !error;
};

export const listMyGroups = async (email: string): Promise<ChatGroup[]> => {
  const client = getSupabaseClient();
  if (!client) return [];
  
  // 1. Get IDs of groups user is in
  const { data: memberships } = await client.from(MEMBER_TABLE).select('group_id').eq('user_email', email);
  if (!memberships || memberships.length === 0) return [];
  
  const ids = memberships.map(m => m.group_id);
  
  // 2. Get group details and their members
  const { data: groups } = await client
    .from(GROUP_TABLE)
    .select(`*, ${MEMBER_TABLE}(user_email)`)
    .in('id', ids);

  return (groups || []).map(g => ({
    ...g,
    members: (g[MEMBER_TABLE] || []).map((m: any) => m.user_email)
  }));
};

// --- CHAT SYSTEM (MESSAGES) ---

export interface ChatMessage {
  id: string;
  created_at: string;
  channel: string; // group_id
  sender_email: string;
  sender_role: UserRole;
  text: string;
}

export const listMessages = async (channel: string): Promise<{data: ChatMessage[], error?: string}> => {
  const client = getSupabaseClient();
  if (!client) return { data: [], error: "Database not connected." };
  const { data, error } = await client.from(MESSAGE_TABLE).select('*').eq('channel', channel).order('created_at', { ascending: true }).limit(100);
  if (error) return { data: [], error: error.message };
  return { data: data || [] };
};

export const sendMessage = async (message: Omit<ChatMessage, 'id' | 'created_at'>): Promise<boolean> => {
  const client = getSupabaseClient();
  if (!client) return false;
  const { error } = await client.from(MESSAGE_TABLE).insert(message);
  return !error;
};

export const subscribeToChat = (channelName: string, callback: (payload: any) => void) => {
  const client = getSupabaseClient();
  if (!client) return null;
  const channel = client.channel(`chat-${channelName}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: MESSAGE_TABLE, filter: `channel=eq.${channelName}` }, (p) => callback(p.new)).subscribe();
  return () => client.removeChannel(channel);
};

export const subscribeToAllMessages = (callback: (payload: any) => void) => {
  const client = getSupabaseClient();
  if (!client) return null;
  const channel = client.channel('global-chat-monitor').on('postgres_changes', { event: 'INSERT', schema: 'public', table: MESSAGE_TABLE }, (p) => callback(p.new)).subscribe();
  return () => client.removeChannel(channel);
};

// --- IDENTITY REGISTRY ---

export const listPortalUsers = async (): Promise<PortalUser[]> => {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data } = await client.from(USER_TABLE).select('*').order('created_at', { ascending: false });
  return (data || []).map(row => row.doc as PortalUser);
};

export const createPortalUser = async (email: string, role: UserRole): Promise<PortalUser | null> => {
  const client = getSupabaseClient();
  if (!client) return null;
  const newUser: PortalUser = { id: generateId(), email: email.toLowerCase().trim(), role, status: 'ACTIVE', createdAt: Date.now(), notifications: [] };
  const { error } = await client.from(USER_TABLE).upsert({ id: newUser.id, email: newUser.email, doc: newUser, created_at: newUser.createdAt });
  return error ? null : newUser;
};

export const updatePortalUserStatus = async (id: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void> => {
  const client = getSupabaseClient();
  if (!client) return;
  const { data } = await client.from(USER_TABLE).select('doc').eq('id', id).single();
  if (data) {
    const doc = data.doc as PortalUser;
    doc.status = status;
    await client.from(USER_TABLE).update({ doc }).eq('id', id);
  }
};

export const updatePortalUserRole = async (id: string, role: UserRole): Promise<void> => {
  const client = getSupabaseClient();
  if (!client) return;
  const { data } = await client.from(USER_TABLE).select('doc').eq('id', id).single();
  if (data) {
    const doc = data.doc as PortalUser;
    doc.role = role;
    await client.from(USER_TABLE).update({ doc }).eq('id', id);
  }
};

export const deletePortalUser = async (id: string): Promise<void> => {
  const client = getSupabaseClient();
  if (client) await client.from(USER_TABLE).delete().eq('id', id);
};

export const trackUserLogin = async (email: string, method: 'MFA' | 'BYPASS' = 'MFA'): Promise<PortalUser | null> => {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.from(USER_TABLE).select('*').eq('email', email.toLowerCase().trim()).single();
  if (!data) return null;
  const user = data.doc as PortalUser;
  user.lastLogin = Date.now();
  user.lastLoginMethod = method;
  await client.from(USER_TABLE).update({ doc: user }).eq('id', user.id);
  return user;
};

export const pushNotificationToUser = async (userEmail: string, notification: Notification): Promise<void> => {
  const client = getSupabaseClient();
  if (!client) return;
  const { data } = await client.from(USER_TABLE).select('*').eq('email', userEmail.toLowerCase().trim()).single();
  if (data) {
    const userDoc = data.doc as PortalUser;
    const notifications = [notification, ...(userDoc.notifications || [])].slice(0, 50);
    await client.from(USER_TABLE).update({ doc: { ...userDoc, notifications } }).eq('id', userDoc.id);
  }
};

export const markNotificationsAsRead = async (userId: string, caseReference?: string): Promise<PortalUser | null> => {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.from(USER_TABLE).select('*').eq('id', userId).single();
  if (data) {
    const userDoc = data.doc as PortalUser;
    const updatedNotifications = (userDoc.notifications || []).map(n => {
      if (!caseReference || n.caseReference === caseReference) return { ...n, isRead: true };
      return n;
    });
    const updatedUser = { ...userDoc, notifications: updatedNotifications };
    await client.from(USER_TABLE).update({ doc: updatedUser }).eq('id', userId);
    return updatedUser;
  }
  return null;
};

// --- REPORT MANAGEMENT ---

export const getSavedReports = async (includeDeleted: boolean = true): Promise<SavedReport[]> => {
  const client = getSupabaseClient();
  if (!client) {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }
  const { data } = await client.from('disputes').select('doc').order('created_at', { ascending: false });
  const reports = (data || []).map(r => r.doc as SavedReport);
  return includeDeleted ? reports : reports.filter(r => !r.isDeleted);
};

export const saveReport = async (name: string, bFile: string, nFile: string, anomalies: DisputeRecord[], aiAnalysis: string | null): Promise<SavedReport | null> => {
  const totalValue = anomalies.reduce((acc, curr) => acc + (Number(String(curr.transactionAmount).replace(/[^0-9.-]+/g, "")) || 0), 0);
  const newReport: SavedReport = { id: generateId(), timestamp: Date.now(), name, baseFileName: bFile, newFileName: nFile, anomalies, aiAnalysis, summaryStats: { count: anomalies.length, totalValue }, isDeleted: false };
  const client = getSupabaseClient();
  if (client) await client.from('disputes').upsert({ id: newReport.id, doc: newReport, created_at: newReport.timestamp });
  return newReport;
};

export const updateReport = async (report: SavedReport): Promise<void> => {
  const client = getSupabaseClient();
  if (client) await client.from('disputes').upsert({ id: report.id, doc: report, created_at: report.timestamp });
};

export const deleteReport = async (id: string, perm: boolean = false): Promise<void> => {
  const client = getSupabaseClient();
  if (!client) return;
  if (perm) await client.from('disputes').delete().eq('id', id);
  else {
    const reports = await getSavedReports(true);
    const report = reports.find(r => r.id === id);
    if (report) {
      report.isDeleted = true;
      await updateReport(report);
    }
  }
};

export const restoreReport = async (id: string): Promise<void> => {
  const reports = await getSavedReports(true);
  const report = reports.find(r => r.id === id);
  if (report) {
    report.isDeleted = false;
    await updateReport(report);
  }
};

export const renameReport = async (id: string, name: string): Promise<void> => {
  const reports = await getSavedReports(true);
  const report = reports.find(r => r.id === id);
  if (report) {
    report.name = name;
    await updateReport(report);
  }
};

export const clearAllReports = async (): Promise<void> => {
  const client = getSupabaseClient();
  if (client) await client.from('disputes').delete().neq('id', '---');
};

export const subscribeToChanges = (callback: () => void) => {
  const client = getSupabaseClient();
  if (!client) return null;
  const channel = client.channel('portal-sync').on('postgres_changes', { event: '*', schema: 'public', table: 'disputes' }, () => callback()).on('postgres_changes', { event: '*', schema: 'public', table: USER_TABLE }, () => callback()).subscribe();
  return () => client.removeChannel(channel);
};

export const testConnection = async (): Promise<{ success: boolean; message: string }> => {
  const client = getSupabaseClient(true);
  if (!client) return { success: false, message: "No credentials." };
  try {
    const { error } = await client.from('disputes').select('id').limit(1);
    if (error) return { success: false, message: error.message };
    return { success: true, message: "Handshake Successful" };
  } catch (e: any) { return { success: false, message: e.message }; }
};

export const getEmailConfig = (): EmailConfig => {
  const raw = localStorage.getItem(EMAIL_CONFIG_KEY);
  return raw ? JSON.parse(raw) : { serviceId: '', templateId: '', publicKey: '', enabled: false };
};

export const saveEmailConfig = (config: EmailConfig) => {
  localStorage.setItem(EMAIL_CONFIG_KEY, JSON.stringify(config));
};
