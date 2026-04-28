import { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, addDoc, updateDoc, doc, serverTimestamp, deleteDoc, getDocs, query, where, deleteField } from 'firebase/firestore';
import UserAvatar from './UserAvatar';
import { Meeting, Participant, DocumentMetadata } from '../types';
import { 
  Mic, 
  FileText, 
  Users, 
  Plus, 
  X, 
  CheckCircle2, 
  Save, 
  Trash2, 
  Calendar, 
  Clock, 
  Briefcase, 
  Type,
  Loader2,
  AlertCircle,
  Link as LinkIcon,
  Search,
  UserPlus,
  Eraser
} from 'lucide-react';
import { transcribeAndSummarize } from '../services/aiService';
import Markdown from 'react-markdown';
import { cn } from '../lib/utils';

interface MeetingFormProps {
  meeting: Meeting | null;
  onClose: () => void;
  availableParticipants: Participant[];
}

export default function MeetingForm({ meeting, onClose, availableParticipants: initialParticipants }: MeetingFormProps) {
  const [subject, setSubject] = useState(meeting?.subject || '');
  const [date, setDate] = useState(meeting?.date || new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState(meeting?.time || '');
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>(meeting?.participants || []);
  const [documents, setDocuments] = useState<DocumentMetadata[]>(meeting?.documents || []);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'error' | 'success', text: string } | null>(null);
  const [confirmState, setConfirmState] = useState<'idle' | 'clear' | 'delete'>('idle');
  
  // Sync states when meeting prop changes
  useEffect(() => {
    if (meeting) {
      setSubject(meeting.subject || '');
      setDate(meeting.date || '');
      setTime(meeting.time || '');
      setSelectedParticipants(meeting.participants || []);
      setDocuments(meeting.documents || []);
    } else {
      setSubject('');
      setDate(new Date().toISOString().split('T')[0]);
      setTime('');
      setSelectedParticipants([]);
      setDocuments([]);
    }
    setConfirmState('idle');
    setStatusMsg(null);
  }, [meeting?.id]);

  // New Participant Logic
  const [participants, setParticipants] = useState<Participant[]>(initialParticipants);
  const [pSearch, setPSearch] = useState('');
  const [isAddingNewP, setIsAddingNewP] = useState(false);
  const [newPName, setNewPName] = useState('');

  const cleanNameForSorting = (name: string) => {
    return name.replace(/^(Dr\.|Dra\.|Cons\.\s*Dr\.|Cons\.)\s+/i, '').trim().toLowerCase();
  };

  // Fetch updated list of participants
  useEffect(() => {
    if (!auth.currentUser) return;
    const fetchP = async () => {
      const q = query(collection(db, 'participants'), where('ownerId', '==', auth.currentUser.uid));
      const snap = await getDocs(q);
      const sorted = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as Participant))
        .sort((a, b) => cleanNameForSorting(a.name).localeCompare(cleanNameForSorting(b.name)));
      setParticipants(sorted);
    };
    fetchP();
  }, [isAddingNewP]);

  const handleAddNewParticipant = async () => {
    if (!newPName.trim() || !auth.currentUser) return;
    try {
      const docRef = await addDoc(collection(db, 'participants'), {
        name: newPName.trim(),
        ownerId: auth.currentUser.uid,
        createdAt: new Date().toISOString()
      });
      setSelectedParticipants([...selectedParticipants, docRef.id]);
      setNewPName('');
      setIsAddingNewP(false);
    } catch (err) {
      console.error(err);
    }
  };

  const toggleParticipant = (id: string) => {
    setSelectedParticipants(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const selectedParticipantObjects = participants.filter(p => selectedParticipants.includes(p.id));

  const clearAudioData = async () => {
    if (!meeting) return;
    
    if (!window.confirm('TEM A CERTEZA? Isto irá eliminar permanentemente a transcrição, o resumo e todos os ficheiros de áudio desta reunião.')) {
      return;
    }

    setLoading(true);
    setStatusMsg(null);
    try {
      const meetingRef = doc(db, 'meetings', meeting.id);
      
      // Update with an empty object and delete fields to be safe
      await updateDoc(meetingRef, {
        "audioStats": deleteField(),
        "summary": deleteField(),
        "transcription": deleteField(),
        "ai_summary": deleteField() // Extra check for any other summary field
      });
      
      alert('Dados de IA eliminados com sucesso.');
      setStatusMsg({ type: 'success', text: 'Dados de IA limpos.' });
    } catch (err: any) {
      console.error("Error clearing AI data:", err);
      alert(`Erro ao limpar dados: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleFileAttach = () => {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (!file) return;
      
      const newDoc: DocumentMetadata = {
        id: Math.random().toString(36).substr(2, 9),
        name: file.name,
        type: file.name.split('.').pop() || 'file',
        size: file.size,
        url: '#', 
        uploadedAt: new Date().toISOString()
      };
      setDocuments([...documents, newDoc]);
    };
    fileInput.click();
  };

  const handleSave = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setStatusMsg(null);

    const data = {
      subject,
      date,
      time,
      participants: selectedParticipants,
      documents,
      ownerId: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    };

    try {
      if (meeting) {
        const meetingRef = doc(db, 'meetings', meeting.id);
        await updateDoc(meetingRef, data);
      } else {
        await addDoc(collection(db, 'meetings'), {
          ...data,
          projectName: '', 
          createdAt: serverTimestamp(),
        });
      }
      onClose();
    } catch (error: any) {
      console.error("Error saving meeting:", error);
      setStatusMsg({ type: 'error', text: `Erro ao guardar: ${error.message}` });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!meeting) return;
    
    if (!window.confirm('ATENÇÃO: Esta ação é irreversível. Deseja eliminar esta reunião e todos os seus registos permanentemente?')) {
      return;
    }

    setLoading(true);
    setStatusMsg(null);
    try {
      const meetingRef = doc(db, 'meetings', meeting.id);
      await deleteDoc(meetingRef);
      alert("Reunião eliminada com sucesso.");
      onClose();
    } catch (error: any) {
      console.error("Error deleting meeting:", error);
      alert(`Erro ao eliminar reunião: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setIsProcessing(true);
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onloadend = async () => {
          const base64 = (reader.result as string).split(',')[1];
          try {
            const result = await transcribeAndSummarize(base64, 'audio/webm');
            const newRecording = {
              id: Math.random().toString(36).substring(2, 11),
              audioData: base64,
              transcription: result.transcription,
              summary: result.summary,
              createdAt: new Date().toISOString()
            };

            if (meeting) {
              const meetingRef = doc(db, 'meetings', meeting.id);
              const currentRecordings = meeting.audioStats?.recordings || [];
              await updateDoc(meetingRef, {
                audioStats: {
                  duration: 0,
                  summary: result.summary, // Update main summary to latest
                  transcription: result.transcription,
                  recordings: [...currentRecordings, newRecording]
                }
              });
            }
          } catch (e) {
            console.error("AI processing failed", e);
            alert("A IA falhou ao processar o áudio.");
          } finally {
            setIsProcessing(false);
          }
        };
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
    } catch (err) {
      console.error("Microphone access denied", err);
      alert("Acesso ao microfone negado ou não suportado.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorder) {
      mediaRecorder.stop();
      setIsRecording(false);
    }
  };

  const filteredP = participants.filter(p => 
    p.name.toLowerCase().includes(pSearch.toLowerCase())
  );

  return (
    <div className="space-y-12 pb-24">
      {/* Status Messages */}
      {statusMsg && (
        <div className={cn(
          "p-4 rounded-2xl border flex items-center gap-3 animate-in fade-in slide-in-from-top-4",
          statusMsg.type === 'error' ? "bg-red-50 border-red-100 text-red-600" : "bg-emerald-50 border-emerald-100 text-emerald-600"
        )}>
          {statusMsg.type === 'error' ? <AlertCircle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          <span className="text-xs font-bold">{statusMsg.text}</span>
          <button onClick={() => setStatusMsg(null)} className="ml-auto opacity-50 hover:opacity-100"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Subject Section */}
      <section className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-blue-600" />
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Contexto Corporativo</span>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Assunto / Titulo da Reunião</label>
            <div className="relative group">
              <Type className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 group-focus-within:text-blue-600 transition-colors" />
              <input 
                type="text" 
                value={subject} 
                onChange={e => setSubject(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-12 pr-4 py-4 focus:ring-2 focus:ring-blue-600 focus:bg-white outline-none transition-all font-bold text-slate-900"
                placeholder="Ex: Alinhamento Estratégico"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Date & Time Section */}
      <section className="space-y-6">
        <div className="flex items-center gap-2 mb-2">
          <Calendar className="w-4 h-4 text-blue-600" />
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Agendamento</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="relative group">
            <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 group-focus-within:text-blue-600 transition-colors" />
            <input 
              type="date" 
              value={date} 
              onChange={e => setDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-12 pr-4 py-4 focus:ring-2 focus:ring-blue-600 focus:bg-white outline-none transition-all font-bold"
            />
          </div>
          <div className="relative group">
            <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 group-focus-within:text-blue-600 transition-colors" />
            <input 
              type="time" 
              value={time} 
              onChange={e => setTime(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-12 pr-4 py-4 focus:ring-2 focus:ring-blue-600 focus:bg-white outline-none transition-all font-bold"
            />
          </div>
        </div>
      </section>

      {/* Participants Manager Section */}
      <section className="space-y-6">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Participantes da Reunião</span>
          </div>
          <button 
            type="button"
            onClick={() => setIsAddingNewP(true)}
            className="text-[10px] font-black text-blue-600 uppercase tracking-widest hover:underline flex items-center gap-1"
          >
            <UserPlus className="w-3 h-3" />
            <span>Criar Novo</span>
          </button>
        </div>

        {isAddingNewP && (
          <div className="bg-slate-900 p-6 rounded-[24px] flex gap-3 animate-in fade-in slide-in-from-top-2">
            <input 
              type="text" 
              placeholder="Nome do novo contacto..."
              value={newPName}
              onChange={e => setNewPName(e.target.value)}
              className="flex-1 bg-white/10 border border-white/10 rounded-xl px-4 text-white text-sm outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
            <button type="button" onClick={handleAddNewParticipant} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-bold">Adicionar</button>
            <button type="button" onClick={() => setIsAddingNewP(false)} className="text-white/40 hover:text-white"><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Selected List with Full Details */}
        <div className="space-y-3">
          {selectedParticipantObjects.map(p => (
            <div key={p.id} className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between group animate-in fade-in">
              <div className="flex items-center gap-3">
                <UserAvatar 
                  photoURL={p.photoURL} 
                  name={p.name} 
                  className="w-10 h-10" 
                  iconClassName="text-sm"
                />

                <div>
                  <p className="text-xs font-bold text-slate-900 leading-none mb-1">{p.name}</p>
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-tight">{p.jobTitle || 'Sem Cargo'}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => toggleParticipant(p.id)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:bg-red-50 hover:text-red-500 transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
          {selectedParticipants.length === 0 && (
            <div className="py-6 text-center border-2 border-dashed border-slate-100 rounded-3xl">
              <p className="text-[11px] font-bold text-slate-400">Nenhum participante adicionado à reunião.</p>
            </div>
          )}
        </div>

        {/* Search & Selection List */}
        <div className="bg-slate-50 border border-slate-200 rounded-[32px] p-6 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Pesquisar lista de contactos..."
              value={pSearch}
              onChange={e => setPSearch(e.target.value)}
              className="w-full bg-white border border-slate-100 rounded-xl pl-10 pr-4 py-3 text-xs font-bold focus:ring-2 focus:ring-blue-600 outline-none transition-all"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto pr-2 scrollbar-hide">
            {filteredP.map(p => {
              const isSelected = selectedParticipants.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleParticipant(p.id)}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-xl transition-all text-left border",
                    isSelected 
                      ? "bg-white border-blue-600 shadow-sm ring-1 ring-blue-600" 
                      : "bg-white border-slate-100 hover:border-slate-200"
                  )}
                >
                  <div className={cn(
                    "w-4 h-4 rounded-md border flex items-center justify-center transition-all",
                    isSelected ? "bg-blue-600 border-blue-600" : "bg-white border-slate-200"
                  )}>
                    {isSelected && <CheckCircle2 className="w-3 h-3 text-white" />}
                  </div>
                  <span className={cn(
                    "text-[11px] font-bold truncate",
                    isSelected ? "text-slate-900" : "text-slate-500"
                  )}>{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Documents Section */}
      <section className="space-y-6">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Documentação e Anexos</span>
          </div>
          <button 
            type="button"
            onClick={handleFileAttach}
            className="text-[10px] font-black text-blue-600 uppercase tracking-widest hover:underline flex items-center gap-1"
          >
            <Plus className="w-3 h-3" />
            <span>Anexar Ficheiro</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {documents.map(doc => (
            <div key={doc.id} className="bg-slate-50 border border-slate-100 rounded-2xl p-4 flex items-center justify-between group">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-blue-600 shadow-sm">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 truncate max-w-[150px]">{doc.name}</p>
                  <p className="text-[10px] text-slate-400 font-mono uppercase">{doc.type}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setDocuments(documents.filter(d => d.id !== doc.id))}
                className="opacity-0 group-hover:opacity-100 p-2 text-slate-300 hover:text-red-500 transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
          {documents.length === 0 && (
            <div className="col-span-2 py-8 text-center bg-slate-50/50 border-2 border-dashed border-slate-100 rounded-3xl">
              <p className="text-xs font-bold text-slate-400">Nenhum documento anexado.</p>
            </div>
          )}
        </div>
      </section>

      {/* AIA Section */}
      <section className="space-y-6">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-blue-600" />
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Assistente de Ata (IA)</span>
          </div>
          {(meeting?.audioStats?.summary || meeting?.audioStats?.recordings?.length) && (
            <button 
              type="button"
              onClick={clearAudioData}
              className="text-[10px] font-black text-red-400 uppercase tracking-widest hover:text-red-600 flex items-center gap-1 transition-all"
            >
              <Eraser className="w-3 h-3" />
              <span>Limpar Dados de IA</span>
            </button>
          )}
        </div>
        
        {!isProcessing && (
          <div className={cn(
            "rounded-[40px] p-10 transition-all flex flex-col items-center justify-center text-center space-y-4 relative overflow-hidden",
            isRecording ? "bg-red-50 ring-4 ring-red-100" : "bg-slate-900 border border-slate-800"
          )}>
            {isRecording && <div className="absolute top-4 right-4 flex items-center gap-2">
              <div className="w-2 h-2 bg-red-600 rounded-full animate-ping"></div>
              <span className="text-[10px] font-black text-red-600 uppercase tracking-widest">Gravando Live</span>
            </div>}

            <div className={cn(
              "w-20 h-20 rounded-3xl flex items-center justify-center transition-all shadow-2xl",
              isRecording ? "bg-red-600 text-white scale-110" : "bg-blue-600 text-white"
            )}>
              <Mic className={cn("w-10 h-10", isRecording && "animate-pulse")} />
            </div>

            <div className="space-y-1">
              <h3 className={cn("text-xl font-bold", isRecording ? "text-red-900" : "text-white")}>
                {isRecording ? "Ouvindo Reunião..." : "Captura de Áudio"}
              </h3>
              <p className={cn("text-sm font-medium opacity-60 max-w-xs mx-auto", isRecording ? "text-red-600" : "text-slate-400")}>
                A IA gerará um sumário executivo e transcrição completa automaticamente.
              </p>
            </div>

            <button 
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              className={cn(
                "px-10 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 shadow-xl",
                isRecording ? "bg-red-600 text-white hover:bg-red-700" : "bg-white text-slate-900 hover:bg-slate-100"
              )}
            >
              {isRecording ? "Terminar e Gerar Ata" : "Começar Captura"}
            </button>
          </div>
        )}

        {isProcessing && (
          <div className="flex flex-col items-center justify-center p-12 bg-white border-2 border-dashed border-blue-100 rounded-[40px] gap-4">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <p className="text-sm font-black text-slate-900 uppercase tracking-tight">IA Generativa em processamento...</p>
          </div>
        )}

        {meeting?.audioStats?.recordings?.map((rec, idx) => (
          <div key={rec.id} className="space-y-4">
            <div className="bg-slate-900 rounded-[32px] p-6 flex flex-col items-center gap-4 border border-blue-500/30">
              <div className="flex items-center justify-between w-full mb-2">
                <div className="flex items-center gap-3">
                  <Mic className="w-4 h-4 text-blue-400" />
                  <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Registo {idx + 1} - {new Date(rec.createdAt).toLocaleTimeString()}</span>
                </div>
              </div>
              <audio 
                src={`data:audio/webm;base64,${rec.audioData}`} 
                controls 
                className="w-full h-10 invert brightness-150"
              />
            </div>
            
            {rec.summary && (
              <div className="bg-white border border-slate-200 rounded-[40px] p-8 shadow-sm space-y-6">
                 <div className="flex items-center gap-3 text-blue-600">
                  <CheckCircle2 className="w-5 h-5" />
                  <h4 className="font-black text-sm uppercase tracking-widest">Resumo IA (Registo {idx + 1})</h4>
                </div>
                <div className="prose prose-slate max-w-none text-slate-600 text-sm leading-relaxed">
                  <Markdown>{rec.summary}</Markdown>
                </div>
              </div>
            )}
          </div>
        ))}

        {meeting?.audioStats?.summary && !meeting?.audioStats?.recordings && (
          <div className="bg-white border border-slate-200 rounded-[40px] p-8 shadow-sm space-y-6 animate-in fade-in zoom-in-95">
             <div className="flex items-center gap-3 text-blue-600">
              <CheckCircle2 className="w-5 h-5" />
              <h4 className="font-black text-sm uppercase tracking-widest">Resumo IA Disponível</h4>
            </div>
            <div className="prose prose-slate max-w-none text-slate-600 text-sm leading-relaxed">
              <Markdown>{meeting.audioStats.summary}</Markdown>
            </div>
            <details className="group border-t border-slate-50 pt-6">
              <summary className="cursor-pointer font-black text-[10px] text-slate-300 uppercase tracking-widest hover:text-blue-600 transition-colors list-none flex items-center gap-2">
                <Plus className="w-3 h-3 group-open:rotate-45 transition-transform" />
                <span>Revelar Transcrição Integral</span>
              </summary>
              <div className="mt-4 text-[11px] text-slate-500 font-mono leading-relaxed bg-slate-50 p-6 rounded-3xl border border-slate-100 italic">
                {meeting.audioStats.transcription}
              </div>
            </details>
          </div>
        )}
      </section>

      {/* Action Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-end gap-4 pt-10 border-t border-slate-100 mt-12 bg-white sticky bottom-0 z-50">
        {meeting && (
          <button 
            type="button"
            onClick={(e) => {
              console.log("Delete button clicked");
              handleDelete(e);
            }}
            disabled={loading}
            className="w-full sm:w-auto h-14 px-8 bg-red-50 text-red-600 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-red-100 transition-all flex items-center justify-center gap-2 border border-red-100 disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            <span>Eliminar Permanente</span>
          </button>
        )}
        <button 
          type="button" 
          onClick={(e) => {
            console.log("Save button clicked");
            handleSave();
          }}
          disabled={loading}
          className="w-full sm:w-auto bg-slate-900 hover:bg-slate-800 text-white px-12 h-14 rounded-2xl font-black text-sm flex items-center justify-center gap-3 shadow-2xl transition-all active:scale-95 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5 text-blue-400" />}
          <span>{meeting ? 'Atualizar Evento' : 'Salvar no arquivo'}</span>
        </button>
      </div>
    </div>
  );
}
