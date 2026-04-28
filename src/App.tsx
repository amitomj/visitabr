import { useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signOut 
} from 'firebase/auth';
import { doc, getDoc, setDoc, query, collection, where, getDocs, updateDoc } from 'firebase/firestore';
import MeetingCraftApp from './components/MeetingCraftApp';
import { Briefcase, Plane, ArrowRight, Lock, Mail, Loader2, AlertCircle, Key, Clock, CheckCircle2 } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  
  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);

  const SUPER_ADMINS = ['antonio.j.gomes@csm.org.pt', 'amitomj@gmail.com'];

  const isSuperAdminEmail = (email: string) => SUPER_ADMINS.includes(email.toLowerCase());

  // Handle Invitation Links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('inviteCode');
    const invEmail = params.get('email');
    const mode = params.get('mode');

    if (mode === 'register' || code) {
      setAuthMode('register');
      if (code) {
        setInviteCode(code);
        console.log("Setting invite code:", code);
      }
      if (invEmail) {
        setEmail(invEmail);
        console.log("Setting email:", invEmail);
      }
      
      // Only clear the URL if we don't need these params for the current UI state
      if (!mode && !code) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      setLoading(true);
      if (u) {
        const userRef = doc(db, 'users', u.uid);
        const userSnap = await getDoc(userRef);
        
        if (userSnap.exists()) {
          const data = userSnap.data();
          setCurrentUserEmail(u.email);
          // Ensure SUPER_ADMINs are always approved and have access
          if (u.email && isSuperAdminEmail(u.email)) {
            if (!data.isAdmin || !data.isApproved) {
              await updateDoc(userRef, { isAdmin: true, isApproved: true });
              setUserData({ ...data, isAdmin: true, isApproved: true });
            } else {
              setUserData(data);
            }
          } else if (!data.isApproved) {
            setError('A sua conta ainda não foi aprovada pelo administrador.');
            setUser(null);
            setUserData(null);
            await signOut(auth);
          } else {
            setUserData(data);
          }
        } else {
          // Profile missing - might be a fresh registration
          console.log("User profile doc not found.");
          setUserData(null);
          // If we have an invite code or mode=register was used, we let them stay
          // to finish registration in handleAuth
        }
        setUser(u);
      } else {
        setUser(null);
        setUserData(null);
      }
      setLoading(false);
    });
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const isInternalEmail = email.toLowerCase().endsWith('@csm.org.pt');

    try {
      if (authMode === 'login' && !user) {
        // Normal Login
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        // Register OR Finish Profile (if user already exists in Auth but not Firestore)
        let autoApprove = false;

        if (!isInternalEmail) {
          if (!inviteCode) {
            setError('Utilizadores externos requerem um código de convite válido.');
            return;
          }
          
          // Verify Invite Code
          const inviteRef = collection(db, 'invites');
          const q = query(inviteRef, where('email', '==', email.toLowerCase()), where('code', '==', inviteCode.trim()));
          const inviteSnap = await getDocs(q);

          if (inviteSnap.empty) {
            setError('Código de convite inválido para este email.');
            return;
          }
          
          const inviteDoc = inviteSnap.docs[0];
          if (inviteDoc.data().status !== 'pending') {
            setError('Este convite já foi utilizado.');
            return;
          }

          // Mark invite as used
          await updateDoc(doc(db, 'invites', inviteDoc.id), { status: 'used' });
          autoApprove = true;
        } else {
          autoApprove = isSuperAdminEmail(email.toLowerCase());
        }

        let uId = user?.uid;
        if (!uId) {
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          uId = userCredential.user.uid;
        }
        
        const newUserData = {
          uid: uId,
          email: email.toLowerCase(),
          displayName: name,
          isApproved: autoApprove, 
          isAdmin: isSuperAdminEmail(email.toLowerCase()),
          createdAt: new Date().toISOString()
        };
        
        await setDoc(doc(db, 'users', uId), newUserData);
        
        if (!autoApprove) {
          setSuccessMessage(`Registo efetuado com sucesso. Aguarde a aprovação do administrador.`);
          setError(null);
          await signOut(auth);
        } else {
          setUserData(newUserData);
        }
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Erro na autenticação.');
    }
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    );
  }

  // Case: User is logged in but profile is NOT approved
  if (user && userData && !userData.isApproved) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white rounded-[48px] shadow-2xl p-12 text-center border border-slate-200">
          <div className="w-20 h-20 bg-blue-100 rounded-3xl flex items-center justify-center mx-auto mb-8 text-blue-600 shadow-inner">
            <Clock className="w-10 h-10" />
          </div>
          <h2 className="text-3xl font-black text-slate-900 mb-4 uppercase tracking-tight">Registo Guardado</h2>
          <p className="text-slate-500 mb-10 leading-relaxed font-medium">
            Obrigado, <span className="font-bold text-slate-900">{userData.displayName}</span>. <br/>
            A sua conta agora aguarda a validação manual do administrador corporativo.
          </p>
          <button 
            onClick={() => signOut(auth)}
            className="text-xs font-black text-slate-400 hover:text-blue-600 transition-colors uppercase tracking-widest"
          >
            Encerrar Sessão
          </button>
        </div>
      </div>
    );
  }

  // Case: User is not logged in OR is missing a profile OR explicitly requested registration mode
  const needsProfile = user && !userData;
  const isExplicitRegister = window.location.search.includes('mode=register');

  if (!user || needsProfile || (authMode === 'register' && isExplicitRegister)) {
    const isRegisteringExternal = (authMode === 'register' || needsProfile) && email && !email.toLowerCase().endsWith('@csm.org.pt');

    return (
      <div className="h-screen flex items-center justify-center bg-slate-100 p-4 lg:p-0 font-sans">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 bg-white rounded-[48px] shadow-2xl overflow-hidden ring-1 ring-slate-200">
          <div className="p-12 lg:p-20 flex flex-col justify-center">
            <div className="flex items-center gap-3 mb-12">
              <div className="w-3 h-3 bg-blue-600 rounded-full animate-pulse"></div>
              <span className="font-black text-xl tracking-tight text-slate-900 uppercase">ExecutiveSync</span>
            </div>
            
            <h1 className="text-4xl font-black tracking-tight text-slate-900 leading-none mb-4 uppercase">
              {authMode === 'login' ? 'LOGIN SEGURO' : 'NOVA CREDENCIAL'}
            </h1>
            <p className="text-slate-400 text-[10px] font-black mb-10 uppercase tracking-[0.3em]">
              Controle de Acesso • CSM.ORG.PT
            </p>

            <form onSubmit={handleAuth} className="space-y-4">
              {authMode === 'register' && (
                <div className="relative group">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors">
                    <Briefcase className="w-4 h-4" />
                  </span>
                  <input 
                    type="text" 
                    placeholder="NOME COMPLETO"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-100 focus:bg-white focus:border-blue-600 transition-all outline-none text-slate-900 font-bold text-sm"
                  />
                </div>
              )}
              <div className="relative group">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors">
                  <Mail className="w-4 h-4" />
                </span>
                <input 
                  type="email" 
                  placeholder="EMAIL CORPORATIVO OU CONVIDADO"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-100 focus:bg-white focus:border-blue-600 transition-all outline-none text-slate-900 font-bold text-sm"
                />
              </div>

              {isRegisteringExternal && (
                <div className="relative group animate-in slide-in-from-top-2 duration-300">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-blue-600">
                    <Key className="w-4 h-4" />
                  </span>
                  <input 
                    type="text" 
                    placeholder="CÓDIGO DE CONVITE"
                    required
                    value={inviteCode}
                    onChange={e => setInviteCode(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 bg-blue-50/50 border border-blue-200 rounded-2xl focus:ring-4 focus:ring-blue-100 focus:bg-white focus:border-blue-600 transition-all outline-none text-slate-900 font-bold text-sm placeholder:text-blue-300 shadow-inner"
                  />
                </div>
              )}

              <div className="relative group">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors">
                  <Lock className="w-4 h-4" />
                </span>
                <input 
                  type="password" 
                  placeholder="PALAVRA-PASSE"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-100 focus:bg-white focus:border-blue-600 transition-all outline-none text-slate-900 font-bold text-sm"
                />
              </div>

              {successMessage && (
                <div className="flex items-center gap-2 text-emerald-600 text-[10px] font-black bg-emerald-50 p-4 rounded-xl border border-emerald-100 animate-in fade-in slide-in-from-top-2 uppercase tracking-tight">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 text-red-500 text-[10px] font-black bg-red-50 p-4 rounded-xl border border-red-100 animate-in fade-in slide-in-from-top-2 uppercase tracking-tight">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button 
                type="submit"
                className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-blue-600 transition-all active:scale-[0.98] shadow-2xl shadow-slate-200 mt-6"
              >
                <span>{authMode === 'login' ? 'Entrar Agora' : 'Finalizar Registo'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-10 text-center text-xs text-slate-400 font-black uppercase tracking-widest">
              {authMode === 'login' ? (
                <>
                  Não tem conta?{' '}
                  <button 
                    onClick={() => {
                      setAuthMode('register');
                      setSuccessMessage(null);
                      setError(null);
                    }}
                    className="text-blue-600 hover:underline"
                  >
                    SOLICITAR ACESSO
                  </button>
                </>
              ) : (
                <>
                  Já tem conta?{' '}
                  <button 
                    onClick={() => {
                      setAuthMode('login');
                      setSuccessMessage(null);
                      setError(null);
                    }}
                    className="text-blue-600 hover:underline"
                  >
                    VOLTAR AO LOGIN
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="hidden lg:block bg-slate-950 p-12 relative overflow-hidden">
            <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&q=80&w=1000')] bg-cover opacity-20" />
            <div className="absolute inset-0 bg-gradient-to-br from-blue-900/60 to-slate-950 pointer-events-none" />
            <div className="relative z-10 h-full flex flex-col justify-between">
              <div className="space-y-6">
                <div className="w-16 h-16 bg-blue-600 rounded-3xl flex items-center justify-center shadow-2xl shadow-blue-600/50">
                  <Plane className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-4xl font-extra-bold text-white tracking-tight leading-none uppercase">
                  Logística Executiva <br/> de Alto Nível.
                </h3>
                <p className="text-slate-300 max-w-xs text-sm leading-relaxed font-medium">
                  A nossa plataforma assegura que todos os registos de missão são processados com rigor diplomático e segurança corporativa.
                </p>
              </div>
              
              <div className="p-8 bg-white/5 backdrop-blur-2xl border border-white/10 rounded-[40px]">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-ping"></div>
                  <span className="text-[10px] text-white font-black tracking-widest uppercase opacity-80">Ambiente Protegido</span>
                </div>
                <p className="text-xs text-white/40 leading-relaxed font-medium">
                  Este sistema cumpre os protocolos de segurança encriptada de 256 bits para proteção de ficheiros e atas confidenciais.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <MeetingCraftApp userData={userData} />;
}
