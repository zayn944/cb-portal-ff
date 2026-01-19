
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Send, Users, Lock, AtSign, ChevronRight, X, MessageSquare, 
  Shield, Globe, Plane, Banknote, Clock, Bell, User, AlertTriangle, Database, Info,
  RefreshCw, Copy, Check, UserPlus, UserMinus, Plus, MessageCircle, MoreHorizontal, Trash2
} from 'lucide-react';
import { PortalUser, UserRole, Notification, ChatGroup } from '../types';
import { 
  listMessages, sendMessage, subscribeToChat, ChatMessage,
  listPortalUsers, pushNotificationToUser, listMyGroups,
  createChatGroup, addMemberToGroup, removeMemberFromGroup, deleteChatGroup 
} from '../services/storageService';

interface ChatSidebarProps {
  currentUser: PortalUser;
  onClose: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({ currentUser, onClose }) => {
  const [activeChannel, setActiveChannel] = useState<string>('global');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [mentionSearch, setMentionSearch] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<PortalUser[]>([]);
  const [myGroups, setMyGroups] = useState<ChatGroup[]>([]);
  const [dbError, setDbError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const FULL_SQL_SCHEMA = `-- Run in Supabase SQL Editor:

-- 1. Create Core Tables
CREATE TABLE IF NOT EXISTS messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY, 
  created_at timestamptz DEFAULT now(), 
  channel text NOT NULL, 
  sender_email text NOT NULL, 
  sender_role text NOT NULL, 
  text text NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_groups (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY, 
  created_at timestamptz DEFAULT now(), 
  name text NOT NULL, 
  creator_email text NOT NULL, 
  is_dm boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS chat_members (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY, 
  group_id uuid REFERENCES chat_groups(id) ON DELETE CASCADE, 
  user_email text NOT NULL, 
  UNIQUE(group_id, user_email)
);

-- 2. Disable RLS for easy initial access
ALTER TABLE messages DISABLE ROW LEVEL SECURITY;
ALTER TABLE chat_groups DISABLE ROW LEVEL SECURITY;
ALTER TABLE chat_members DISABLE ROW LEVEL SECURITY;

-- 3. Enable Realtime
ALTER TABLE messages REPLICA IDENTITY FULL;
DROP PUBLICATION IF EXISTS chat_realtime;
CREATE PUBLICATION chat_realtime FOR TABLE messages;`;

  const currentGroup = useMemo(() => {
    if (['global', 'ticketing', 'refunds', 'admin'].includes(activeChannel)) {
      return { id: activeChannel, name: activeChannel.toUpperCase(), is_dm: false, members: [] };
    }
    return myGroups.find(g => g.id === activeChannel);
  }, [activeChannel, myGroups]);

  const loadInitialData = async () => {
    setIsLoading(true);
    setDbError(null);
    try {
      const [users, groups, msgResult] = await Promise.all([
        listPortalUsers(),
        listMyGroups(currentUser.email),
        listMessages(activeChannel)
      ]);

      setAllUsers(users);
      setMyGroups(groups);
      
      if (msgResult.error) {
        setDbError(msgResult.error);
      } else {
        setMessages(msgResult.data);
      }
    } catch (e: any) {
      console.error("Chat init error:", e);
      setDbError(e.message || "Failed to establish cloud handshake.");
    } finally {
      setIsLoading(false);
    }
  };

  const loadMessages = async (channelId: string) => {
    const { data, error } = await listMessages(channelId);
    if (error) {
      setDbError(error);
    } else {
      setMessages(data);
      setDbError(null);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    if (!isLoading && (!dbError || dbError.includes('connection'))) {
      loadMessages(activeChannel);
      
      const unsubscribe = subscribeToChat(activeChannel, (newMsg) => {
        setMessages(prev => {
          if (prev.some(m => m.id === newMsg.id)) return prev;
          return [...prev, newMsg];
        });
      });

      return () => { if (unsubscribe) unsubscribe(); };
    }
  }, [activeChannel, isLoading, !!dbError]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleCopySql = () => {
    navigator.clipboard.writeText(FULL_SQL_SCHEMA);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  const startDM = async (targetUser: PortalUser) => {
    const existing = myGroups.find(g => g.is_dm && g.members?.includes(targetUser.email) && g.members?.includes(currentUser.email));
    if (existing) {
      setActiveChannel(existing.id);
    } else {
      setIsLoading(true);
      const newGroup = await createChatGroup(`DM: ${targetUser.email}`, [currentUser.email, targetUser.email], true);
      if (newGroup) {
        const groups = await listMyGroups(currentUser.email);
        setMyGroups(groups);
        setActiveChannel(newGroup.id);
      }
      setIsLoading(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) return;
    setIsLoading(true);
    const newGroup = await createChatGroup(newGroupName, [currentUser.email]);
    if (newGroup) {
      const groups = await listMyGroups(currentUser.email);
      setMyGroups(groups);
      setActiveChannel(newGroup.id);
      setNewGroupName('');
      setShowCreateGroup(false);
    }
    setIsLoading(false);
  };

  const handleAddMember = async (email: string) => {
    if (!currentGroup?.id) return;
    const success = await addMemberToGroup(currentGroup.id, email);
    if (success) {
      const groups = await listMyGroups(currentUser.email);
      setMyGroups(groups);
    }
  };

  const handleRemoveMember = async (email: string) => {
    if (!currentGroup?.id) return;
    if (email === currentUser.email) {
      if (!confirm("Are you sure you want to leave this group?")) return;
    }
    const success = await removeMemberFromGroup(currentGroup.id, email);
    if (success) {
      const groups = await listMyGroups(currentUser.email);
      setMyGroups(groups);
      if (email === currentUser.email) {
        setActiveChannel('global');
        setShowMemberModal(false);
      }
    }
  };

  const handleDeleteGroup = async () => {
    if (!currentGroup?.id || ['global', 'ticketing', 'refunds', 'admin'].includes(currentGroup.id)) return;
    if (!confirm("Permanently dissolve this group? All channel history will be purged.")) return;
    
    setIsLoading(true);
    try {
      const success = await deleteChatGroup(currentGroup.id);
      if (success) {
        const groups = await listMyGroups(currentUser.email);
        setMyGroups(groups);
        setActiveChannel('global');
        setShowMemberModal(false);
      } else {
        setDbError("Dissolve failed: Check database RLS and UUID validity.");
      }
    } catch (err) {
      setDbError("Transmission error during group deletion.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isSending) return;
    
    const text = inputText.trim();
    setInputText('');
    setIsSending(true);
    
    try {
      const success = await sendMessage({ 
        channel: activeChannel, 
        sender_email: currentUser.email, 
        sender_role: currentUser.role, 
        text 
      });
      
      if (!success) {
        setDbError("Database rejection: ensure SQL script was run.");
        setInputText(text);
      }
    } catch (err) {
      setDbError("Transmission failed.");
      setInputText(text);
    } finally {
      setIsSending(false);
    }
  };

  const isCreator = currentGroup && 'creator_email' in currentGroup && currentGroup.creator_email === currentUser.email;

  return (
    <div className="fixed inset-0 left-20 z-40 bg-slate-50 animate-fade-in overflow-hidden flex flex-col">
      <div className="h-20 bg-white border-b border-gray-200 px-8 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-5">
          <div className="p-2.5 bg-indigo-600 rounded-xl text-white shadow-lg shadow-indigo-100">
            <MessageSquare size={24} />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">Communications Hub</h1>
            <div className="flex items-center gap-2">
              <span className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em]">Neural Network Active</span>
              {currentGroup && !['global', 'ticketing', 'refunds', 'admin'].includes(activeChannel) && (
                <button onClick={() => setShowMemberModal(true)} className="flex items-center gap-1.5 px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-[9px] font-black uppercase tracking-tighter hover:bg-indigo-100 transition-all">
                  <Users size={10} /> {currentGroup.members?.length || 0} Members
                </button>
              )}
            </div>
          </div>
        </div>
        <button onClick={onClose} className="p-2.5 bg-slate-100 rounded-xl text-slate-400 hover:bg-slate-200 hover:text-slate-900 transition-all"><X size={24} /></button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar Nav */}
        <div className="w-80 bg-white border-r border-slate-100 p-6 space-y-8 shrink-0 overflow-y-auto custom-scrollbar">
           <div className="space-y-2">
             <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Team Corridors</span>
             <button onClick={() => setActiveChannel('global')} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${activeChannel === 'global' ? 'bg-indigo-50 border-indigo-100 shadow-sm text-indigo-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                <div className="p-2 rounded-xl bg-white shadow-sm"><Globe size={16}/></div>
                <span className="text-xs font-black uppercase">Global Floor</span>
             </button>
             {['ADMIN', 'TICKETING'].includes(currentUser.role) && (
               <button onClick={() => setActiveChannel('ticketing')} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${activeChannel === 'ticketing' ? 'bg-blue-50 border-blue-100 shadow-sm text-blue-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                  <div className="p-2 rounded-xl bg-white shadow-sm text-blue-600"><Plane size={16}/></div>
                  <span className="text-xs font-black uppercase">Ticketing Desk</span>
               </button>
             )}
           </div>

           <div className="space-y-2">
             <div className="flex items-center justify-between ml-1">
               <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Custom Groups</span>
               <button onClick={() => setShowCreateGroup(true)} className="p-1 hover:bg-slate-100 rounded-lg text-indigo-600 transition-all"><Plus size={14}/></button>
             </div>
             {myGroups.filter(g => !g.is_dm).map(g => (
                <button key={g.id} onClick={() => setActiveChannel(g.id)} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${activeChannel === g.id ? 'bg-indigo-50 border-indigo-100 shadow-sm text-indigo-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                  <div className="p-2 rounded-xl bg-white shadow-sm text-indigo-400"><Users size={16}/></div>
                  <span className="text-xs font-black uppercase truncate">{g.name}</span>
                </button>
             ))}
           </div>

           <div className="space-y-2">
             <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Direct Messages</span>
             {allUsers.filter(u => u.email !== currentUser.email).map(u => {
                const groupForDM = myGroups.find(g => g.is_dm && g.members?.includes(u.email));
                const isActive = groupForDM && activeChannel === groupForDM.id;
                return (
                  <button key={u.id} onClick={() => startDM(u)} className={`w-full p-3.5 rounded-2xl flex items-center gap-4 transition-all ${isActive ? 'bg-indigo-50 border-indigo-100 shadow-sm text-indigo-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                    <div className="relative">
                      <div className="p-2 rounded-xl bg-white shadow-sm text-slate-400"><User size={16}/></div>
                      <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white"></div>
                    </div>
                    <div className="text-left overflow-hidden">
                       <p className="text-xs font-black uppercase truncate">{u.email.split('@')[0]}</p>
                       <p className="text-[8px] font-bold text-slate-400 uppercase tracking-tighter">{u.role}</p>
                    </div>
                  </button>
                );
             })}
           </div>
        </div>

        {/* Messaging Pane */}
        <div className="flex-1 flex flex-col bg-slate-50/50 relative">
          <div className="flex-1 overflow-y-auto p-10 space-y-8 custom-scrollbar">
            {isLoading ? (
               <div className="h-full flex flex-col items-center justify-center space-y-4">
                  <RefreshCw size={32} className="text-indigo-600 animate-spin" />
                  <p className="text-[10px] font-black uppercase text-slate-400">Syncing with Cloud...</p>
               </div>
            ) : dbError ? (
               <div className="max-w-3xl mx-auto py-12 animate-fade-in space-y-8">
                  <div className="bg-white p-10 rounded-[3rem] shadow-2xl border-2 border-red-100 text-center">
                    <div className="w-20 h-20 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                      <AlertTriangle size={40} />
                    </div>
                    <h3 className="text-2xl font-black text-slate-900 mb-2 uppercase tracking-tight">Communications Error</h3>
                    <p className="text-slate-500 font-medium mb-8">The chat tables are either missing or RLS is blocking your access. Run the script below in your Supabase SQL Editor.</p>
                    
                    <div className="bg-slate-900 rounded-3xl p-6 text-left relative group">
                       <div className="flex items-center justify-between mb-4">
                          <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Setup SQL Script</span>
                          <button 
                            onClick={handleCopySql}
                            className="flex items-center gap-2 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-black uppercase transition-all"
                          >
                            {copiedSql ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                            {copiedSql ? 'Copied' : 'Copy Code'}
                          </button>
                       </div>
                       <pre className="text-[11px] font-mono text-emerald-400 overflow-x-auto custom-scrollbar leading-relaxed whitespace-pre-wrap">
{FULL_SQL_SCHEMA}
                       </pre>
                    </div>

                    <button 
                      onClick={() => { loadInitialData(); }}
                      className="mt-10 w-full py-5 bg-indigo-600 text-white rounded-2xl font-black text-sm uppercase tracking-[0.2em] shadow-xl hover:bg-indigo-700 transition-all flex items-center justify-center gap-3"
                    >
                      <RefreshCw size={20} /> Attempt Reconnect
                    </button>
                  </div>
               </div>
            ) : messages.length === 0 ? (
               <div className="h-full flex flex-col items-center justify-center text-center opacity-40 space-y-4">
                  <div className="w-16 h-16 bg-slate-200 rounded-full flex items-center justify-center text-slate-400"><MessageSquare size={32}/></div>
                  <p className="text-[10px] font-black uppercase tracking-widest">No messages found in this channel</p>
               </div>
            ) : messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.sender_email === currentUser.email ? 'items-end' : 'items-start'} animate-fade-in`}>
                <div className="flex items-center gap-2 mb-2 px-1">
                   <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{msg.sender_email.split('@')[0]}</span>
                   <span className={`text-[8px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded border ${msg.sender_role === 'ADMIN' ? 'bg-red-50 text-red-600 border-red-100' : 'bg-indigo-50 text-indigo-700 border-indigo-100'}`}>{msg.sender_role}</span>
                </div>
                <div className={`p-4 rounded-2xl text-xs font-bold shadow-sm border max-w-[70%] ${msg.sender_email === currentUser.email ? 'bg-indigo-600 text-white border-indigo-700 rounded-tr-none' : 'bg-white text-slate-800 border-slate-200 rounded-tl-none'}`}>
                   {msg.text}
                </div>
                <span className="text-[8px] font-medium text-slate-400 mt-2 px-1">{new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSend} className="p-8 bg-white border-t border-slate-100">
             <div className="max-w-4xl mx-auto relative">
                <input 
                  type="text" value={inputText} onChange={e => setInputText(e.target.value)} disabled={!!dbError} placeholder={isSending ? "Transmitting..." : "Type a message..."}
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl pl-6 pr-16 py-5 text-sm font-bold text-slate-900 outline-none focus:border-indigo-600 focus:bg-white transition-all shadow-sm disabled:opacity-50"
                />
                <button type="submit" disabled={!inputText.trim() || !!dbError || isSending} className="absolute right-2 top-1/2 -translate-y-1/2 p-3 bg-indigo-600 text-white rounded-xl shadow-lg hover:bg-indigo-700 transition-all disabled:opacity-30">
                  {isSending ? <RefreshCw size={20} className="animate-spin"/> : <Send size={20} />}
                </button>
             </div>
          </form>
        </div>
      </div>

      {/* CREATE GROUP MODAL */}
      {showCreateGroup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-md" onClick={() => setShowCreateGroup(false)}>
           <div className="bg-white rounded-[2rem] p-10 w-full max-w-md shadow-2xl border border-slate-100 animate-bounce-in" onClick={e => e.stopPropagation()}>
              <h2 className="text-2xl font-black text-slate-900 mb-6 uppercase tracking-tight">Create Group Chat</h2>
              <div className="space-y-6">
                <input 
                  type="text" 
                  placeholder="Group Name (e.g. Risk Ops)" 
                  value={newGroupName} 
                  onChange={e => setNewGroupName(e.target.value)}
                  className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl text-sm font-bold outline-none focus:border-indigo-600"
                />
                <button 
                  onClick={handleCreateGroup}
                  disabled={!newGroupName.trim() || isLoading}
                  className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl hover:bg-indigo-700 transition-all flex items-center justify-center gap-3"
                >
                  {isLoading ? <RefreshCw size={18} className="animate-spin" /> : 'Establish Channel'}
                </button>
              </div>
           </div>
        </div>
      )}

      {/* MEMBER MANAGEMENT MODAL */}
      {showMemberModal && currentGroup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-md" onClick={() => setShowMemberModal(false)}>
          <div className="bg-white rounded-[2rem] w-full max-w-lg shadow-2xl border border-slate-100 animate-bounce-in overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">{currentGroup.name} Settings</h2>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Manage Workspace Identity Access</p>
              </div>
              <button onClick={() => setShowMemberModal(false)} className="p-2 hover:bg-white rounded-xl text-slate-400 transition-all"><X size={24}/></button>
            </div>
            
            <div className="p-8 space-y-8 max-h-[70vh] overflow-y-auto custom-scrollbar">
              <div className="space-y-4">
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Current Members</span>
                <div className="divide-y divide-slate-50 border rounded-2xl overflow-hidden">
                  {currentGroup.members?.map(email => (
                    <div key={email} className="p-4 flex items-center justify-between bg-white hover:bg-slate-50 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg"><User size={14}/></div>
                        <span className="text-xs font-bold text-slate-700">{email} {email === currentUser.email && <span className="text-[8px] font-black text-indigo-500 uppercase ml-1">(You)</span>}</span>
                      </div>
                      {(isCreator || email === currentUser.email) && !currentGroup.is_dm && (
                        <button onClick={() => handleRemoveMember(email)} className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all" title={email === currentUser.email ? 'Leave Group' : 'Remove Member'}>
                          <UserMinus size={16}/>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {isCreator && !currentGroup.is_dm && (
                <div className="space-y-4">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Invite Collaborators</span>
                  <div className="divide-y divide-slate-50 border rounded-2xl overflow-hidden">
                    {allUsers.filter(u => !currentGroup.members?.includes(u.email)).map(user => (
                      <div key={user.id} className="p-4 flex items-center justify-between bg-white hover:bg-indigo-50/30 transition-colors">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-slate-50 text-slate-400 rounded-lg"><User size={14}/></div>
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-slate-700">{user.email}</span>
                            <span className="text-[8px] font-black text-slate-400 uppercase tracking-tighter">{user.role}</span>
                          </div>
                        </div>
                        <button onClick={() => handleAddMember(user.email)} className="p-1.5 text-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all">
                          <UserPlus size={16}/>
                        </button>
                      </div>
                    ))}
                    {allUsers.filter(u => !currentGroup.members?.includes(u.email)).length === 0 && (
                      <div className="p-6 text-center text-[10px] font-bold text-slate-400 italic">No further workspace identities available</div>
                    )}
                  </div>
                </div>
              )}

              {isCreator && !currentGroup.is_dm && (
                <div className="pt-6 border-t border-slate-100">
                  <button 
                    onClick={handleDeleteGroup}
                    disabled={isLoading}
                    className="w-full py-4 bg-red-50 text-red-600 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-red-600 hover:text-white transition-all shadow-sm border border-red-100"
                  >
                    {isLoading ? <RefreshCw size={16} className="animate-spin" /> : <Trash2 size={16}/>}
                    Dissolve Group Channel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
