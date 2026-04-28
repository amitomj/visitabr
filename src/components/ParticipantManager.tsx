import { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { Participant } from '../types';
import { 
  UserPlus, 
  Search, 
  MoreVertical, 
  Mail, 
  Phone, 
  MapPin, 
  Briefcase, 
  Trash2, 
  Edit2, 
  X, 
  Plus,
  Upload,
  User,
  Check,
  AlertCircle,
  Loader2,
  Save
} from 'lucide-react';
import { cn } from '../lib/utils';
import UserAvatar from './UserAvatar';

export default function ParticipantManager() {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [loading, setLoading] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [address, setAddress] = useState('');
  const [photoURL, setPhotoURL] = useState('');

  const [showOnlyActive, setShowOnlyActive] = useState(true);
  const [activeParticipantIds, setActiveParticipantIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'participants'),
      where('ownerId', '==', auth.currentUser.uid)
    );
    const mQ = query(
      collection(db, 'meetings'),
      where('ownerId', '==', auth.currentUser.uid)
    );

    const unsubM = onSnapshot(mQ, (snap) => {
      const ids = new Set<string>();
      snap.docs.forEach(d => {
        const data = d.data();
        if (data.participants) {
          data.participants.forEach((id: string) => ids.add(id));
        }
      });
      setActiveParticipantIds(ids);
    });

    const unsubP = onSnapshot(q, (snapshot) => {
      setParticipants(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Participant)));
    });

    return () => {
      unsubM();
      unsubP();
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setLoading(true);

    const data = {
      name,
      email,
      phone,
      jobTitle,
      address,
      photoURL,
      ownerId: auth.currentUser.uid,
      createdAt: new Date().toISOString()
    };

    try {
      if (selectedParticipant) {
        await updateDoc(doc(db, 'participants', selectedParticipant.id), data);
      } else {
        await addDoc(collection(db, 'participants'), data);
      }
      closeModal();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkAdd = async () => {
    if (!auth.currentUser || !bulkText.trim()) return;
    setLoading(true);
    const names = bulkText.split('\n').filter(n => n.trim());
    
    try {
      for (const n of names) {
        await addDoc(collection(db, 'participants'), {
          name: n.trim(),
          ownerId: auth.currentUser.uid,
          createdAt: new Date().toISOString()
        });
      }
      setBulkMode(false);
      setBulkText('');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const deleteParticipant = async (id: string) => {
    if (!window.confirm('Eliminar este contacto permanentemente?')) return;
    try {
      await deleteDoc(doc(db, 'participants', id));
    } catch (err) {
      console.error(err);
    }
  };

  const openModal = (p: Participant | null = null) => {
    if (p) {
      setSelectedParticipant(p);
      setName(p.name);
      setEmail(p.email || '');
      setPhone(p.phone || '');
      setJobTitle(p.jobTitle || '');
      setAddress(p.address || '');
      setPhotoURL(p.photoURL || '');
    } else {
      setSelectedParticipant(null);
      setName('');
      setEmail('');
      setPhone('');
      setJobTitle('');
      setAddress('');
      setPhotoURL('');
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedParticipant(null);
  };

  const filtered = participants.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      p.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.jobTitle?.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (showOnlyActive) {
      return matchesSearch && activeParticipantIds.has(p.id);
    }
    return matchesSearch;
  });

  return (
    <div className="bg-white rounded-[40px] shadow-sm border border-slate-200 flex flex-col h-full overflow-hidden">
      {/* Header Area */}
      <div className="p-8 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-slate-50/50">
        <div>
          <h2 className="text-2xl font-black text-slate-800">Diretório de Contactos</h2>
          <p className="text-sm font-medium text-slate-400">Gere e sincroniza os participantes das tuas missões.</p>
        </div>
        <div className="flex gap-4">
          <button 
            onClick={() => setBulkMode(true)}
            className="flex items-center gap-2 px-6 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all text-slate-700"
          >
            <Plus className="w-4 h-4" />
            <span>Adição em Bloco</span>
          </button>
          <button 
            onClick={() => openModal()}
            className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200"
          >
            <UserPlus className="w-4 h-4" />
            <span>Novo Contacto</span>
          </button>
        </div>
      </div>

      {/* Search & Stats */}
      <div className="px-8 py-4 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input 
            type="text" 
            placeholder="Procurar por nome, cargo ou email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2 text-sm focus:bg-white outline-none ring-blue-600 focus:ring-2 transition-all"
          />
        </div>
        <div className="flex items-center gap-6">
          <label className="flex items-center gap-2 cursor-pointer group">
            <input 
              type="checkbox" 
              checked={showOnlyActive}
              onChange={e => setShowOnlyActive(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest group-hover:text-blue-600 transition-colors">Apenas Activos em Reuniões</span>
          </label>
          <div className="text-[10px] font-black text-slate-300 uppercase tracking-widest">
            {filtered.length} Contactos Listados
          </div>
        </div>
      </div>

      {/* Contacts List */}
      <div className="flex-1 overflow-y-auto p-8">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map(p => (
            <div key={p.id} className="group relative bg-white border border-slate-200 rounded-[32px] p-6 hover:shadow-xl hover:border-blue-200 transition-all">
              <div className="flex items-center gap-4 mb-6">
                <UserAvatar 
                  photoURL={p.photoURL} 
                  name={p.name} 
                  className="w-16 h-16" 
                  iconClassName="text-xl"
                />

                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 truncate">{p.name}</h3>
                  <p className="text-xs text-blue-600 font-bold uppercase tracking-tight truncate">{p.jobTitle || 'Sem Cargo'}</p>
                </div>
              </div>

              <div className="space-y-3 mb-6">
                <div className="flex items-center gap-3 text-xs text-slate-500 font-medium truncate">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>{p.email || 'Email não disponível'}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{p.phone || '---'}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500 font-medium truncate">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{p.address || 'Sem localização'}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <button 
                  onClick={() => openModal(p)}
                  className="flex-1 flex items-center justify-center gap-2 py-2 bg-slate-50 hover:bg-slate-100 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-600 transition-colors"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Editar</span>
                </button>
                <button 
                  onClick={() => deleteParticipant(p.id)}
                  className="w-10 h-10 flex items-center justify-center bg-slate-50 hover:bg-red-50 hover:text-red-500 rounded-xl transition-all text-slate-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full py-20 flex flex-col items-center justify-center text-slate-300">
              <User className="w-16 h-16 mb-4 opacity-20" />
              <p className="font-bold">Nenhum contacto encontrado.</p>
            </div>
          )}
        </div>
      </div>

      {/* Modal Profile Editor */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[40px] shadow-2xl w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-8 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-xl font-bold">{selectedParticipant ? 'Editar Contacto' : 'Novo Perfil'}</h3>
              <button onClick={closeModal} className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center hover:bg-slate-100"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSave} className="p-10 space-y-6">
              <div className="flex justify-center mb-8">
                <div className="group relative w-24 h-24 bg-slate-50 rounded-[32px] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center overflow-hidden">
                  <UserAvatar 
                    photoURL={photoURL} 
                    name={name} 
                    className="w-full h-full" 
                    iconClassName="text-xl"
                  />
                  <input 
                    type="text" 
                    placeholder="URL da Foto" 
                    value={photoURL}
                    onChange={e => setPhotoURL(e.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Nome Completo</label>
                  <input type="text" required value={name} onChange={e => setName(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-600" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1">E-mail</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-600" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Telefone</label>
                  <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-600" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Função / Cargo</label>
                  <input type="text" value={jobTitle} onChange={e => setJobTitle(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-600" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Morada</label>
                  <input type="text" value={address} onChange={e => setAddress(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-600" />
                </div>
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-slate-800 transition-all"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                <span>Guardar Alterações</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Add Tool */}
      {bulkMode && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[40px] shadow-2xl w-full max-w-lg overflow-hidden p-10 space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-bold">Importação em Bloco</h3>
              <button onClick={() => setBulkMode(false)} className="text-slate-400 hover:text-slate-900"><X className="w-6 h-6" /></button>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-slate-500 leading-relaxed italic border-l-2 border-blue-600 pl-4">
                Insira um nome por linha. <br/>A plataforma criará perfis base para edição posterior.
              </p>
              <textarea 
                value={bulkText}
                onChange={e => setBulkText(e.target.value)}
                rows={10}
                placeholder="Ex:&#10;António Gomes&#10;Maria Silva&#10;João Pereira..."
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-6 outline-none focus:ring-2 focus:ring-blue-600 font-medium"
              />
            </div>
            <button 
              onClick={handleBulkAdd}
              disabled={loading || !bulkText.trim()}
              className="w-full bg-blue-600 text-white py-4 rounded-3xl font-bold flex items-center justify-center gap-2 hover:bg-blue-700 transition-all shadow-xl shadow-blue-200/50"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
              <span>Importar Lista Agora</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
