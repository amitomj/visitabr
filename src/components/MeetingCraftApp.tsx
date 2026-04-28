import { useState, useEffect } from 'react';
import UserAvatar from './UserAvatar';
import { 
  Plus, 
  Calendar, 
  Users, 
  FileText, 
  Mic, 
  LayoutDashboard, 
  LogOut, 
  ChevronRight,
  Search,
  CheckCircle2,
  Clock,
  Briefcase,
  X,
  ShieldCheck,
  UserCheck,
  MoreVertical,
  Mail,
  UserPlus,
  Loader2,
  Trash2,
  Copy,
  ExternalLink
} from 'lucide-react';
import { auth, db } from '../firebase';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  getDocs,
  addDoc
} from 'firebase/firestore';
import { Meeting, Participant } from '../types';
import { cn, formatDate } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import MeetingForm from './MeetingForm';
import ParticipantManager from './ParticipantManager';

interface MeetingCraftAppProps {
  userData: any;
}

export default function MeetingCraftApp({ userData }: MeetingCraftAppProps) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'meetings' | 'participants' | 'admin'>('dashboard');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [allUsers, setAllUsers] = useState<any[]>([]);
  
  // Invite states
  const [inviteEmail, setInviteEmail] = useState('');
  const [invites, setInvites] = useState<any[]>([]);
  const [isInviting, setIsInviting] = useState(false);

  const SUPER_ADMIN_EMAIL = 'antonio.j.gomes@csm.org.pt';
  const isSuperAdmin = userData?.email === SUPER_ADMIN_EMAIL || userData?.isAdmin;

  // Fetch standard data
  useEffect(() => {
    if (!auth.currentUser) return;

    const meetingsQuery = query(
      collection(db, 'meetings'),
      orderBy('date', 'desc')
    );

    const participantsQuery = query(
      collection(db, 'participants'),
      where('ownerId', '==', auth.currentUser.uid)
    );

    const unsubscribeMeetings = onSnapshot(meetingsQuery, (snapshot) => {
      setMeetings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Meeting)));
    });

    const unsubscribeParticipants = onSnapshot(participantsQuery, (snapshot) => {
      setParticipants(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Participant)));
    });

    return () => {
      unsubscribeMeetings();
      unsubscribeParticipants();
    };
  }, []);

  // Fetch users & invites if admin
  useEffect(() => {
    if (!isSuperAdmin || activeTab !== 'admin') {
      setAllUsers([]);
      setInvites([]);
      return;
    }

    const uQ = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    const iQ = query(collection(db, 'invites'), orderBy('createdAt', 'desc'));
    
    const unsubscribeUsers = onSnapshot(uQ, (snap) => {
      setAllUsers(snap.docs.map(d => ({ ...d.data(), id: d.id })));
    }, (error) => {
      console.error("Users list error:", error);
    });

    const unsubscribeInvites = onSnapshot(iQ, (snap) => {
      setInvites(snap.docs.map(d => ({ ...d.data(), id: d.id })));
    }, (error) => {
      console.error("Invites list error:", error);
    });

    return () => {
      unsubscribeUsers();
      unsubscribeInvites();
    };
  }, [isSuperAdmin, activeTab]);

  const handleSendInvite = async () => {
    if (!inviteEmail.trim() || !auth.currentUser) return;
    setIsInviting(true);
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    
    try {
      await addDoc(collection(db, 'invites'), {
        email: inviteEmail.trim(),
        code,
        status: 'pending',
        invitedBy: auth.currentUser.uid,
        createdAt: new Date().toISOString()
      });
      
      const inviteUrl = `${window.location.origin}/?mode=register&email=${encodeURIComponent(inviteEmail.trim())}&inviteCode=${code}`;
      setInviteEmail('');
      
      // Use alert but also better UI would be good. For now, matching user request.
      const msg = `Convite gerado!\n\nCódigo: ${code}\nLink: ${inviteUrl}\n\nO link foi copiado para a área de transferência.`;
      
      try {
        await navigator.clipboard.writeText(inviteUrl);
      } catch (err) {
        console.error("Failed to copy", err);
      }
      
      alert(msg);
    } catch (err) {
      console.error(err);
    } finally {
      setIsInviting(false);
    }
  };

  const copyInviteLink = (invite: any) => {
    const inviteUrl = `${window.location.origin}/?mode=register&email=${encodeURIComponent(invite.email)}&inviteCode=${invite.code}`;
    navigator.clipboard.writeText(inviteUrl);
    alert('Link de convite copiado!');
  };

  const approveUser = async (userId: string, status: boolean) => {
    try {
      await updateDoc(doc(db, 'users', userId), { isApproved: status });
    } catch (err) {
      console.error(err);
    }
  };

  const deleteInvite = async (id: string) => {
    if (!window.confirm('Eliminar este convite?')) return;
    await deleteDoc(doc(db, 'invites', id));
  };

  const filteredMeetings = meetings.filter(m => {
    const searchLower = searchTerm.toLowerCase();
    const dateStr = formatDate(m.date).toLowerCase();
    const matchSubject = m.subject.toLowerCase().includes(searchLower);
    const matchDate = dateStr.includes(searchLower);
    const matchParticipants = m.participants?.some(pId => {
      const p = participants.find(part => part.id === pId);
      return p?.name.toLowerCase().includes(searchLower);
    });
    const matchSummary = m.audioStats?.summary?.toLowerCase().includes(searchLower);
    const matchRecordings = m.audioStats?.recordings?.some(rec => 
      rec.summary?.toLowerCase().includes(searchLower) || 
      rec.transcription?.toLowerCase().includes(searchLower)
    );
    
    return matchSubject || matchDate || matchParticipants || matchSummary || matchRecordings;
  }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const currentSelectedMeeting = meetings.find(m => m.id === selectedMeeting?.id) || selectedMeeting;

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 font-sans overflow-hidden">
      {/* Sidebar Navigation */}
      <aside className="w-64 bg-slate-900 text-white flex flex-col shadow-2xl z-20">
        <div className="p-8 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 bg-blue-500 rounded-full animate-pulse shadow-[0_0_10px_#3b82f6]"></div>
            <h1 className="text-xl font-bold tracking-tight">ExecutiveSync</h1>
          </div>
        </div>

        <nav className="flex-1 p-6 space-y-1">
          <div className="text-slate-500 text-[10px] uppercase font-bold mb-4 ml-4 tracking-widest">Acesso Rápido</div>
          <NavItem 
            icon={<LayoutDashboard className="w-4 h-4" />} 
            label="Dashboard" 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')} 
          />
          <NavItem 
            icon={<Calendar className="w-4 h-4" />} 
            label="Cronograma" 
            active={activeTab === 'meetings'} 
            onClick={() => setActiveTab('meetings')} 
          />
          <NavItem 
            icon={<Users className="w-4 h-4" />} 
            label="Contactos" 
            active={activeTab === 'participants'} 
            onClick={() => setActiveTab('participants')} 
          />
          
          {isSuperAdmin && (
            <>
              <div className="text-slate-500 text-[10px] uppercase font-bold mt-8 mb-4 ml-4 tracking-widest text-blue-400">Controle Central</div>
              <NavItem 
                icon={<ShieldCheck className="w-4 h-4" />} 
                label="Gestão & Convites" 
                active={activeTab === 'admin'} 
                onClick={() => setActiveTab('admin')} 
              />
            </>
          )}
        </nav>

        <div className="p-6 border-t border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-3 mb-6">
            <UserAvatar 
              photoURL={userData?.photoURL} 
              name={userData?.displayName} 
              className="w-10 h-10" 
              iconClassName="text-sm"
            />

            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold truncate">{userData?.displayName}</p>
              <p className="text-[10px] text-slate-500 font-medium">Conta Autorizada</p>
            </div>
          </div>
          <button 
            onClick={() => auth.signOut()}
            className="flex items-center gap-3 text-slate-400 hover:text-white transition-colors text-xs font-black uppercase tracking-widest w-full"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Encerrar</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col">
        <header className="h-20 bg-white border-b border-slate-200 px-8 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-black text-slate-800 uppercase tracking-tight">
              {activeTab === 'dashboard' && 'Painel Executivo'}
              {activeTab === 'meetings' && 'Arquivo de Reuniões'}
              {activeTab === 'participants' && 'Gestor de Contactos'}
              {activeTab === 'admin' && 'Administração Central'}
            </h2>
          </div>

          <div className="flex gap-4">
            <div className="relative group hidden lg:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Pesquisa global..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm focus:bg-white focus:ring-2 focus:ring-blue-600 transition-all outline-none w-72"
              />
            </div>
            <button 
              onClick={() => {
                setSelectedMeeting(null);
                setIsModalOpen(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-blue-200 transition-all active:scale-95 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Reunião</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-10">
          {activeTab === 'dashboard' && (
            <DashboardView 
              meetings={searchTerm ? filteredMeetings : meetings}
              allParticipants={participants}
              onSelectMeeting={(m) => {
                setSelectedMeeting(m);
                setIsModalOpen(true);
              }}
              onSeeAll={() => setActiveTab('meetings')}
            />
          )}

          {activeTab === 'meetings' && (
            <div className="grid grid-cols-12 gap-8 h-full">
              <div className="col-span-12 lg:col-span-4 space-y-4">
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-100 pb-2">Histórico Cronológico</h3>
                <div className="space-y-4 max-h-[calc(100vh-280px)] overflow-y-auto pr-2 scrollbar-hide">
                  {filteredMeetings.map(m => (
                    <button 
                      key={m.id}
                      onClick={() => setSelectedMeeting(m)}
                      className={cn(
                        "w-full text-left p-6 rounded-[32px] border transition-all flex flex-col gap-2 relative overflow-hidden",
                        currentSelectedMeeting?.id === m.id 
                          ? "bg-white border-blue-600 ring-4 ring-blue-50 shadow-xl" 
                          : "bg-white border-slate-200 hover:border-slate-300"
                      )}
                    >
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md uppercase tracking-tight">Evento Ativo</span>
                        <span className="text-[10px] text-slate-400 font-mono font-bold">{m.time}</span>
                      </div>
                      <h4 className="font-bold text-sm leading-tight text-slate-900">{m.subject}</h4>
                      <div className="flex items-center gap-2 mt-2">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span className="text-[11px] text-slate-500 font-bold">{formatDate(m.date)}</span>
                      </div>
                    </button>
                  ))}
                  {filteredMeetings.length === 0 && (
                    <div className="text-center py-20 bg-slate-50 rounded-[32px] border-2 border-dashed border-slate-100">
                      <p className="text-slate-400 font-bold text-sm">Sem resultados encontrados.</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="col-span-12 lg:col-span-8">
                {currentSelectedMeeting ? (
                  <div className="bg-white border border-slate-200 rounded-[40px] p-10 shadow-sm min-h-full animate-in fade-in slide-in-from-right-4">
                     <MeetingForm 
                      key={currentSelectedMeeting.id}
                      meeting={currentSelectedMeeting} 
                      onClose={() => setSelectedMeeting(null)} 
                      availableParticipants={participants} 
                     />
                  </div>
                ) : (
                  <div className="bg-slate-100/30 border-4 border-dashed border-slate-200 rounded-[48px] flex flex-col items-center justify-center p-12 text-center min-h-[500px]">
                    <div className="w-20 h-20 bg-white rounded-3xl flex items-center justify-center mb-6 text-slate-200 shadow-sm">
                      <FileText className="w-10 h-10" />
                    </div>
                    <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Selecione uma ficha de reunião</p>
                    <p className="text-slate-300 text-sm mt-1 max-w-[250px]">Visualize atas, transcrições e documentos anexados.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'participants' && (
            <ParticipantManager />
          )}

          {activeTab === 'admin' && (
            <div className="space-y-10 pb-20">
              {/* Invite Section */}
              <div className="bg-slate-900 rounded-[40px] p-10 shadow-2xl relative overflow-hidden">
                <div className="relative z-10 max-w-2xl">
                  <h3 className="text-2xl font-black text-white mb-2">Convidar Utilizadores Externos</h3>
                  <p className="text-slate-400 text-sm mb-8 font-medium">Permite o acesso a consultores ou membros fora do domínio corporativo CSM.</p>
                  
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1 relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                      <input 
                        type="email" 
                        placeholder="email@externo.com"
                        value={inviteEmail}
                        onChange={e => setInviteEmail(e.target.value)}
                        className="w-full bg-white/10 border border-white/10 rounded-2xl pl-12 pr-4 py-4 text-white outline-none focus:ring-2 focus:ring-blue-600 transition-all font-medium"
                      />
                    </div>
                    <button 
                      onClick={handleSendInvite}
                      disabled={isInviting || !inviteEmail}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-2xl font-bold flex items-center justify-center gap-2 whitespace-nowrap transition-all active:scale-95 disabled:opacity-50"
                    >
                      {isInviting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                      <span>Gerar Código</span>
                    </button>
                  </div>
                </div>
                <Users className="absolute -bottom-10 -right-10 w-64 h-64 text-white/5" />
              </div>

              {/* Status Tables */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                <div className="bg-white border border-slate-200 rounded-[40px] shadow-sm overflow-hidden flex flex-col">
                  <div className="p-8 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="font-black text-slate-800 uppercase tracking-tight">Utilizadores Ativos</h3>
                    <span className="bg-slate-100 text-slate-400 px-3 py-1 rounded-full text-[10px] font-black">{allUsers.length}</span>
                  </div>
                  <div className="flex-1 overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50">
                        <tr className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          <th className="px-6 py-4">Nome & Email</th>
                          <th className="px-6 py-4">Status</th>
                          <th className="px-6 py-4 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {allUsers.map(u => (
                          <tr key={u.id} className="hover:bg-slate-50/30">
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center text-[10px] font-black font-mono">{u.displayName?.[0] || 'U'}</div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold truncate">{u.displayName}</p>
                                  <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <span className={cn(
                                "text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider",
                                u.isApproved ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"
                              )}>
                                {u.isApproved ? 'Aprovado' : 'Pendente'}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <button onClick={() => approveUser(u.id, !u.isApproved)} className="text-[10px] font-black text-blue-600 hover:underline uppercase tracking-widest">
                                {u.isApproved ? 'Bloquear' : 'Validar'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-[40px] shadow-sm overflow-hidden flex flex-col">
                  <div className="p-8 border-b border-slate-100 flex justify-between items-center">
                    <h3 className="font-black text-slate-800 uppercase tracking-tight text-blue-600">Convites Pendentes</h3>
                    <span className="bg-blue-50 text-blue-400 px-3 py-1 rounded-full text-[10px] font-black">{invites.filter(i => i.status === 'pending').length}</span>
                  </div>
                  <div className="flex-1 overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50">
                        <tr className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          <th className="px-6 py-4">Email Alvo</th>
                          <th className="px-6 py-4">Código</th>
                          <th className="px-6 py-4 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {invites.filter(i => i.status === 'pending').map(i => (
                          <tr key={i.id} className="hover:bg-slate-50/30">
                            <td className="px-6 py-4">
                              <p className="text-[11px] font-bold font-mono text-slate-600">{i.email}</p>
                            </td>
                            <td className="px-6 py-4">
                              <span className="bg-slate-100 px-3 py-1 rounded-lg font-black text-slate-900 border border-slate-200 text-xs font-mono">{i.code}</span>
                            </td>
                            <td className="px-6 py-4 text-right flex items-center justify-end gap-2">
                              <button 
                                onClick={() => copyInviteLink(i)}
                                className="text-blue-500 hover:text-blue-700 transition-colors p-1"
                                title="Copiar Link de Convite"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button onClick={() => deleteInvite(i.id)} className="text-red-400 hover:text-red-600 transition-colors p-1">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <MeetingDialog 
            meeting={currentSelectedMeeting} 
            onClose={() => {
              setIsModalOpen(false);
              setSelectedMeeting(null);
            }} 
            participants={participants}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function NavItem({ icon, label, active, onClick }: { icon: any, label: string, active: boolean, onClick: () => void }) {
  return (
    <button onClick={onClick} className={cn(
      "flex items-center gap-4 w-full px-5 py-4 rounded-2xl transition-all font-bold text-sm mb-1",
      active ? "bg-blue-600 text-white shadow-xl shadow-blue-900/40" : "text-slate-500 hover:text-white hover:bg-white/5"
    )}>
      <span className={cn(active ? "text-white" : "text-slate-600 group-hover:text-white")}>{icon}</span>
      <span className="tracking-tight">{label}</span>
    </button>
  );
}

function DashboardView({ meetings, allParticipants, onSelectMeeting, onSeeAll }: { meetings: Meeting[], allParticipants: Participant[], onSelectMeeting: (m: Meeting) => void, onSeeAll: () => void }) {
  const now = new Date();
  
  const upcoming = meetings
    .filter(m => new Date(m.date) >= now)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, 3);

  const pastMeetings = meetings
    .filter(m => new Date(m.date) < now)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 4);
  
  return (
    <div className="space-y-16">
      <section>
        <div className="flex items-center justify-between mb-8">
          <h2 className="text-3xl font-black tracking-tight text-slate-800 uppercase">Eventos Próximos</h2>
          <button 
            onClick={onSeeAll}
            className="text-[10px] font-black text-blue-600 hover:text-blue-700 uppercase tracking-widest flex items-center gap-2 group transition-all"
          >
            <span>Ver Cronograma Completo</span>
            <ChevronRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {upcoming.map(m => (
            <motion.div 
              key={m.id}
              whileHover={{ y: -8 }}
              onClick={() => onSelectMeeting(m)}
              className="bg-white border border-slate-200 rounded-[40px] p-8 cursor-pointer shadow-sm hover:shadow-2xl hover:border-blue-400 transition-all group relative overflow-hidden"
            >
              <div className="relative z-10">
                <div className="flex justify-between items-start mb-10">
                  <span className="bg-blue-600 text-white text-[10px] px-3 py-1.5 rounded-xl font-black uppercase tracking-widest">Agendamento</span>
                  <div className="p-2 bg-slate-50 rounded-xl"><ChevronRight className="w-4 h-4 text-slate-400" /></div>
                </div>
                <h3 className="text-2xl font-black mb-8 leading-tight group-hover:text-blue-600 transition-colors uppercase tracking-tight">{m.subject}</h3>
                <div className="pt-8 border-t border-slate-50 flex items-center justify-between">
                  <div className="flex items-center gap-3 text-xs text-slate-500 font-bold">
                    <Calendar className="w-4 h-4 text-blue-500" />
                    <span>{formatDate(m.date)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{m.time}</span>
                  </div>
                </div>
              </div>
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform"></div>
            </motion.div>
          ))}
          {upcoming.length === 0 && (
            <div className="col-span-full py-16 bg-white border border-slate-200 rounded-[48px] flex flex-col items-center justify-center text-center">
               <Calendar className="w-12 h-12 text-slate-100 mb-4" />
               <p className="text-slate-400 font-bold">Nenhum compromisso agendado para os próximos dias.</p>
            </div>
          )}
        </div>
      </section>
      
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-10">
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-[48px] p-10 shadow-sm relative overflow-hidden">
          <h2 className="text-xl font-black mb-10 uppercase tracking-tight text-slate-800">Destaques Recentes</h2>
          <div className="space-y-8 relative z-10">
            {pastMeetings.map(m => {
              const meetingParticipants = m.participants?.map(id => allParticipants.find(p => p.id === id)?.name).filter(Boolean).join(', ');
              
              return (
                <div key={m.id} className="flex gap-6 items-center group cursor-pointer" onClick={() => onSelectMeeting(m)}>
                  <div className="w-14 h-14 rounded-2xl bg-slate-900 flex items-center justify-center font-black text-blue-400 border border-slate-800 shadow-xl group-hover:bg-blue-600 group-hover:text-white transition-all">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-1">Ficha de Reunião</p>
                    <p className="font-bold text-lg text-slate-900 group-hover:translate-x-1 transition-transform">{m.subject}</p>
                    <div className="flex items-center justify-between mt-1">
                      <p className="text-xs text-slate-400 font-medium truncate max-w-[200px]">{meetingParticipants || 'Sem participantes'}</p>
                      <p className="text-xs text-slate-400 font-medium">Concluída a {formatDate(m.date)}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-200 group-hover:text-blue-600 transition-colors" />
                </div>
              );
            })}
            {pastMeetings.length === 0 && (
              <p className="text-slate-400 font-bold text-sm text-center py-10">Nenhuma reunião concluída registada.</p>
            )}
          </div>
        </div>
        
        <div className="lg:col-span-2 bg-slate-900 text-white rounded-[48px] p-10 relative overflow-hidden flex flex-col justify-between shadow-2xl">
          <div className="relative z-10">
            <div className="w-16 h-16 bg-blue-600 rounded-[28px] flex items-center justify-center mb-8 shadow-2xl shadow-blue-600/20">
              <Mic className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-4xl font-black mb-6 leading-tight uppercase tracking-tight">Sincronia Total por Áudio.</h2>
            <p className="text-slate-400 text-sm max-w-[280px] font-medium leading-relaxed">
              Utiliza a nossa inteligência artificial para transcrever as tuas reuniões em tempo real diretamente da aplicação.
            </p>
          </div>
          <div className="relative z-10 pt-10">
             <button className="bg-white text-slate-900 px-10 py-5 rounded-[24px] font-black text-xs uppercase tracking-widest hover:bg-blue-50 transition-all active:scale-95 shadow-xl">
               Começar Gravação
             </button>
          </div>
          <div className="absolute top-0 right-0 w-80 h-80 bg-blue-600/20 rounded-full blur-[100px] -mr-40 -mt-40"></div>
        </div>
      </div>
    </div>
  );
}

function MeetingDialog({ meeting, onClose, participants }: { meeting: Meeting | null, onClose: () => void, participants: Participant[] }) {
  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/40 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div 
        initial={{ x: 600 }} animate={{ x: 0 }} exit={{ x: 600 }}
        transition={{ type: 'spring', damping: 35, stiffness: 300 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl h-full bg-white rounded-[48px] shadow-2xl flex flex-col overflow-hidden ring-1 ring-slate-200"
      >
        <div className="p-12 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <div>
            <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.2em] mb-2 block">Arquivo Corporativo</span>
            <h2 className="text-3xl font-black leading-tight uppercase tracking-tight text-slate-900">{meeting ? 'Detalhes Missão' : 'Novo Plano'}</h2>
          </div>
          <button onClick={onClose} className="w-14 h-14 bg-white border border-slate-200 rounded-2xl flex items-center justify-center hover:bg-slate-50 transition-all shadow-sm">
            <X className="w-6 h-6 text-slate-900" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-12 scrollbar-hide">
          <MeetingForm 
            key={meeting?.id || 'new'}
            meeting={meeting} 
            onClose={onClose} 
            availableParticipants={participants} 
          />
        </div>
      </motion.div>
    </motion.div>
  );
}
