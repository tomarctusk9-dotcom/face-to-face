import { useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import { translateErrorMessage } from '@/lib/utils';
import { Eye, EyeOff, Loader2, ShieldCheck, IdCard, HeartHandshake, MessageSquare, FileText, Upload } from 'lucide-react';
import { auth as authApi } from '@/lib/api';
import WelcomeModal from '@/components/WelcomeModal';

type AuthMode = 'login' | 'register';
type AccountType = 'adult' | 'youth';
type Visibility = 'public' | 'private';
type RecoveryMethod = 'sms' | 'id_number' | 'document';
type VerifyMethod = 'sms' | 'id_number' | 'document';

type FieldErrors = {
  displayName?: string;
  phone?: string;
  birthDate?: string;
  guardianName?: string;
  guardianPhone?: string;
  consent?: string;
  password?: string;
  confirmPassword?: string;
  officialIdNumber?: string;
  officialIdPhoto?: string;
};

function normalizePhone(value: string): string {
  return value.trim();
}

function validatePhone(value: string): string | undefined {
  if (!value) return 'Escribe tu número de celular';
  if (!/^\+?[\d\s()-]{7,20}$/.test(value)) return 'Escribe un número de celular válido';
  return undefined;
}

function validateOfficialId(value: string): string | undefined {
  if (!value) return 'Escribe tu identificador oficial (CURP o documento de identidad)';
  if (value.trim().length < 8 || value.trim().length > 30) return 'El identificador oficial debe tener entre 8 y 30 caracteres';
  return undefined;
}

function validateForm(
  mode: AuthMode,
  displayName: string,
  phone: string,
  accountType: 'adult' | 'youth',
  birthDate: string,
  guardianName: string,
  guardianPhone: string,
  consent: boolean,
  password: string,
  confirmPassword: string,
  officialIdNumber: string,
  officialIdPhoto: string,
): FieldErrors {
  const errors: FieldErrors = {};
  const cleanName = displayName.trim();
  const cleanPhone = normalizePhone(phone);

  if (mode === 'register') {
    if (cleanName.length < 2) errors.displayName = 'El nombre debe tener al menos 2 caracteres';
    if (cleanName.length > 80) errors.displayName = 'El nombre no puede superar los 80 caracteres';
    errors.phone = validatePhone(cleanPhone);
    if (accountType === 'youth') {
      if (!birthDate) errors.birthDate = 'Indica tu fecha de nacimiento';
      else if (new Date(birthDate) >= new Date(new Date().setFullYear(new Date().getFullYear() - 18))) errors.birthDate = 'La Cuenta Juvenil es para menores de 18 años';
      if (guardianName.trim().length < 2) errors.guardianName = 'Escribe el nombre del padre o tutor';
      errors.guardianPhone = validatePhone(guardianPhone.trim());
      if (!consent) errors.consent = 'Necesitamos el consentimiento del padre o tutor';
    }
    errors.officialIdNumber = validateOfficialId(officialIdNumber);
    if (!officialIdPhoto) errors.officialIdPhoto = 'Adjunta la fotografía de tu identificación oficial';
    if (password.length < 8) errors.password = 'La contraseña debe tener al menos 8 caracteres';
    if (password !== confirmPassword) errors.confirmPassword = 'Las contraseñas no coinciden';
  }

  errors.phone = errors.phone || (mode === 'login' ? validatePhone(cleanPhone) : undefined);
  if (mode === 'login' && !password) errors.password = 'Escribe tu contraseña';

  return Object.fromEntries(Object.entries(errors).filter(([, value]) => value)) as FieldErrors;
}

export default function AuthPage() {
  const { signIn, signUp, resetPassword, demoLogin } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [accountType, setAccountType] = useState<AccountType>('adult');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [birthDate, setBirthDate] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetPhone, setResetPhone] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [recoveryMethod, setRecoveryMethod] = useState<RecoveryMethod>('sms');
  const [verifyMethod, setVerifyMethod] = useState<VerifyMethod>('sms');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationResult, setVerificationResult] = useState<string | null>(null);
  const [recoveryIdNumber, setRecoveryIdNumber] = useState('');
  const [recoveryDocument, setRecoveryDocument] = useState('');
  const [recoverySent, setRecoverySent] = useState(false);
  const [signupVerifyPending, setSignupVerifyPending] = useState(false);
  const [signupVerifyMethod, setSignupVerifyMethod] = useState<VerifyMethod>('sms');
  const [signupCodeSent, setSignupCodeSent] = useState(false);
  const [signupCode, setSignupCode] = useState('');
  const [signupIdNumber, setSignupIdNumber] = useState('');
  const [signupVerifyDone, setSignupVerifyDone] = useState(false);
  const [signupVerifyLoading, setSignupVerifyLoading] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [officialIdType, setOfficialIdType] = useState('CURP');
  const [officialIdNumber, setOfficialIdNumber] = useState('');
  const [officialIdPhoto, setOfficialIdPhoto] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFieldErrors({});
    setFormError(null);
    setSuccessMessage(null);
    setPassword('');
    setConfirmPassword('');
    setAccountType('adult');
    setVisibility('public');
    setBirthDate('');
    setGuardianName('');
    setGuardianPhone('');
    setConsent(false);
    setOfficialIdNumber('');
    setOfficialIdPhoto('');
    setOfficialIdType('CURP');
    setSignupVerifyPending(false);
    setSignupVerifyDone(false);
    setSignupCodeSent(false);
    setSignupCode('');
    setSignupIdNumber('');
  };

  const handleIdPhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setFormError('La fotografía de identificación no puede pesar más de 4 MB'); return; }
    setFormError(null);
    const reader = new FileReader();
    reader.onload = () => setOfficialIdPhoto(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleResetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setVerificationResult(null);
    const cleanPhone = normalizePhone(resetPhone);
    const phoneError = validatePhone(cleanPhone);
    if (phoneError) {
      setFormError(phoneError);
      return;
    }
    if (recoveryMethod === 'document') {
      if (!recoveryDocument) { setFormError('Adjunta la fotografía de tu documento oficial'); return; }
      setResetLoading(true);
      const { error } = await authApi.recoveryByDocument(cleanPhone, recoveryDocument);
      setResetLoading(false);
      if (error) { setFormError(translateErrorMessage(error)); return; }
      setRecoverySent(true);
      return;
    }
    if (recoveryMethod === 'id_number') {
      const idError = validateOfficialId(recoveryIdNumber);
      if (idError) { setFormError(idError); return; }
      setResetLoading(true);
      const { error } = await authApi.verificationById(cleanPhone, recoveryIdNumber.trim().toUpperCase());
      setResetLoading(false);
      if (error) { setFormError(translateErrorMessage(error)); return; }
      setVerificationResult('Identificación oficial validada. Ahora puedes iniciar sesión con tu celular y tu contraseña.');
      setResetSent(true);
      return;
    }
    setResetLoading(true);
    const { error } = await authApi.verificationSend(cleanPhone, 'recovery');
    setResetLoading(false);
    if (error) {
      setFormError(translateErrorMessage(error));
      return;
    }
    setResetSent(true);
  };

  const handleVerificationCodeCheck = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setVerificationResult(null);
    if (!/^\d{6}$/.test(verificationCode.trim())) {
      setFormError('Escribe el código de 6 dígitos que recibiste por SMS');
      return;
    }
    setVerificationLoading(true);
    const { error } = await authApi.verificationCheck(normalizePhone(resetPhone), verificationCode.trim(), 'recovery');
    setVerificationLoading(false);
    if (error) { setFormError(translateErrorMessage(error)); return; }
    setVerificationResult('Código verificado correctamente. Ya puedes iniciar sesión con tu celular y tu contraseña.');
  };

  const handleRecoveryDocumentFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setFormError('La fotografía del documento no puede pesar más de 4 MB'); return; }
    setFormError(null);
    const reader = new FileReader();
    reader.onload = () => setRecoveryDocument(reader.result as string);
    reader.readAsDataURL(file);
  };

  const resetResetFlow = () => {
    setResetMode(false);
    setResetSent(false);
    setRecoverySent(false);
    setVerificationResult(null);
    setVerificationCode('');
    setRecoveryIdNumber('');
    setRecoveryDocument('');
    setRecoveryMethod('sms');
    setFormError(null);
  };

  const handleSignupVerifySend = async () => {
    setFormError(null);
    setSignupVerifyLoading(true);
    const { data, error } = await authApi.verificationSend(normalizePhone(phone), 'signup');
    setSignupVerifyLoading(false);
    if (error) { setFormError(translateErrorMessage(error)); return; }
    setSignupCodeSent(true);
    setSuccessMessage(data?.sms_code
      ? `Código enviado por SMS al celular registrado. Código de este entorno de pruebas: ${data.sms_code}`
      : 'Código enviado por SMS al celular registrado.');
  };

  const handleSignupVerifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!/^\d{6}$/.test(signupCode.trim())) { setFormError('Escribe el código de 6 dígitos que recibiste por SMS'); return; }
    setSignupVerifyLoading(true);
    const { error } = await authApi.verificationCheck(normalizePhone(phone), signupCode.trim(), 'signup');
    setSignupVerifyLoading(false);
    if (error) { setFormError(translateErrorMessage(error)); return; }
    setSignupVerifyDone(true);
    setSuccessMessage('Tu cuenta quedó verificada. Inicia sesión para continuar.');
  };

  const handleSignupVerifyId = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const idError = validateOfficialId(signupIdNumber);
    if (idError) { setFormError(idError); return; }
    setSignupVerifyLoading(true);
    const { error } = await authApi.verificationById(normalizePhone(phone), signupIdNumber.trim().toUpperCase());
    setSignupVerifyLoading(false);
    if (error) { setFormError(translateErrorMessage(error)); return; }
    setSignupVerifyDone(true);
    setSuccessMessage('Tu identificación oficial quedó validada. Inicia sesión para continuar.');
  };

  const finishSignupVerification = () => {
    setSignupVerifyPending(false);
    setSignupVerifyDone(false);
    setSignupCodeSent(false);
    setSignupCode('');
    setSignupIdNumber('');
    setMode('login');
    setPassword('');
    setFieldErrors({});
    setShowWelcome(true);
  };

  // La verificación es opcional: puede saltarse y pasar directo a la bienvenida
  const skipSignupVerification = () => {
    finishSignupVerification();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const errors = validateForm(mode, displayName, phone, accountType, birthDate, guardianName, guardianPhone, consent, password, confirmPassword, officialIdNumber, officialIdPhoto);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setLoading(true);
    const cleanPhone = normalizePhone(phone);

    if (mode === 'register') {
      const { error } = await signUp({
        display_name: displayName.trim(),
        phone: cleanPhone,
        password,
        account_type: accountType,
        youth_details: accountType === 'youth' ? {
          birth_date: birthDate,
          guardian_name: guardianName.trim(),
          guardian_phone: guardianPhone.trim(),
        } : undefined,
        is_private: visibility === 'private',
        official_id_type: officialIdType,
        official_id_number: officialIdNumber.trim().toUpperCase(),
        official_id_photo: officialIdPhoto,
      });
      if (error) {
        setFormError(translateErrorMessage(error));
        setLoading(false);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setFieldErrors({});
      setSignupVerifyPending(true);
      setSignupVerifyDone(false);
      setSignupCodeSent(false);
      setSignupCode('');
      setSignupIdNumber(officialIdNumber.trim().toUpperCase());
      setSuccessMessage('Cuenta creada correctamente. Elige ahora cómo quieres verificar tu cuenta.');
      setLoading(false);
      return;
    }

    const { error: loginError } = await signIn(cleanPhone, password);
    if (loginError) {
      setFormError(translateErrorMessage(loginError));
    }
    setLoading(false);
  };

  const handleDemoLogin = () => {
    const name = mode === 'register' && displayName.trim() ? displayName.trim() : undefined;
    demoLogin(name);
  };

  const inputClass = (hasError: boolean) => `w-full px-4 py-3.5 border rounded-lg text-base outline-none transition-colors text-[#050505] placeholder:text-[#65676b] ${
    hasError
      ? 'border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-400'
      : 'border-[#dddfe2] focus:border-[#1877f2] focus:ring-1 focus:ring-[#1877f2]'
  }`;

  return (
    <div className="min-h-screen bg-[#f0f2f5] flex flex-col items-center justify-center px-4 py-8">
      <div className="flex-1 w-full max-w-[1040px] flex flex-col md:flex-row items-center justify-center gap-8 md:gap-16">
        <div className="flex-1 text-center md:text-left">
          <h1 className="text-[#D4AF37] text-5xl md:text-6xl font-bold mb-4 tracking-tight drop-shadow-sm">FaceToFace</h1>
          <p className="text-[#4b4f56] text-xl md:text-2xl max-w-md">
            Conecta con tus amigos y el mundo a tu alrededor en FaceToFace.
          </p>
          <div className="hidden md:flex items-center gap-2 mt-8 text-sm text-[#65676b]">
            <ShieldCheck className="w-5 h-5 text-[#1877f2]" />
            <span>Una sola cuenta por persona, verificada con identificación oficial.</span>
          </div>
        </div>

        <div className="w-full max-w-[420px]">
          <div className="bg-white rounded-xl shadow-[0_2px_4px_rgba(0,0,0,0.1),0_8px_16px_rgba(0,0,0,0.1)] p-6">
            <div className="mb-5">
              <h2 className="text-2xl font-bold text-[#050505]">
                {mode === 'login' ? 'Inicia sesión' : 'Crea tu cuenta'}
              </h2>
              <p className="text-sm text-[#65676b] mt-1">
                {mode === 'login' ? 'Vuelve a conectar con tu comunidad con tu número de celular.' : 'Únete a FaceToFace con tu celular y tu identificación oficial.'}
              </p>
            </div>

            {signupVerifyPending && mode === 'register' && (
              <div className="mb-5 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-4 space-y-3">
                <p className="text-sm font-semibold text-[#1e3a8a] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  Verifica tu cuenta nueva
                </p>
                {signupVerifyDone ? (
                  <div className="space-y-3">
                    <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700" role="status">
                      {signupVerifyMethod === 'document'
                        ? 'Tu documento quedó en revisión. El administrador lo aprobará desde el panel principal y luego podrás restablecer tu acceso si lo necesitas.'
                        : verificationResult || 'Tu cuenta quedó verificada.'}
                    </div>
                    <button type="button" onClick={finishSignupVerification} className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold py-2.5 rounded-lg transition-colors">
                      Iniciar sesión
                    </button>
                  </div>
                ) : signupVerifyMethod === 'document' ? (
                  <div className="space-y-3">
                    <p className="text-xs text-[#1e3a8a]">
                      Tu documento ya se envió con el registro y quedó pendiente de revisión manual del administrador principal.
                    </p>
                    <button type="button" onClick={() => { setSignupVerifyDone(true); }} className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold py-2.5 rounded-lg transition-colors">
                      Entendido, continuar
                    </button>
                  </div>
                ) : signupVerifyMethod === 'id_number' ? (
                  <form onSubmit={handleSignupVerifyId} className="space-y-3">
                    <p className="text-xs text-[#1e3a8a]">
                      Confirma el identificador oficial asociado a tu cuenta para validar tu identidad de inmediato.
                    </p>
                    <input
                      type="text"
                      placeholder="Tu identificador oficial (CURP o clave de elector)"
                      value={signupIdNumber}
                      onChange={(event) => setSignupIdNumber(event.target.value.toUpperCase())}
                      maxLength={30}
                      className={inputClass(false)}
                      aria-label="Número de identificación oficial para verificar"
                    />
                    <button type="submit" disabled={signupVerifyLoading} className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2">
                      {signupVerifyLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <IdCard className="w-4 h-4" />}
                      Validar identificación
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    {!signupCodeSent ? (
                      <button type="button" onClick={handleSignupVerifySend} disabled={signupVerifyLoading} className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2">
                        {signupVerifyLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquare className="w-4 h-4" />}
                        Enviar código por SMS
                      </button>
                    ) : (
                      <form onSubmit={handleSignupVerifyCode} className="space-y-2">
                        <p className="text-xs text-[#1e3a8a]">Escribe el código de 6 dígitos que enviamos por SMS al celular {phone}.</p>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="Código de 6 dígitos"
                          value={signupCode}
                          onChange={(event) => setSignupCode(event.target.value.replace(/\D/g, ''))}
                          className={`${inputClass(false)} text-center tracking-[0.4em]`}
                          aria-label="Código de verificación de 6 dígitos"
                        />
                        <button type="submit" disabled={signupVerifyLoading} className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2">
                          {signupVerifyLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                          Verificar código
                        </button>
                      </form>
                    )}
                  </div>
                )}
                {!signupVerifyDone && signupVerifyMethod !== 'document' && (
                  <div className="space-y-2">
                    <div>
                      <label htmlFor="signup-verify-method" className="sr-only">Método de verificación</label>
                      <select
                        id="signup-verify-method"
                        value={signupVerifyMethod}
                        onChange={(event) => { setSignupVerifyMethod(event.target.value as VerifyMethod); setFormError(null); }}
                        className={inputClass(false)}
                      >
                        <option value="sms">Mediante mensaje de texto (SMS): código temporal de 6 dígitos</option>
                        <option value="id_number">Mediante número de identificación oficial (CURP o clave de elector)</option>
                        <option value="document">Mediante documento oficial: subir fotografía para revisión manual</option>
                      </select>
                    </div>
                    <button type="button" onClick={skipSignupVerification} className="text-xs text-[#65676b] hover:underline">
                      Verificar más tarde
                    </button>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-3">
              {mode === 'register' && (
                <div>
                  <label htmlFor="display-name" className="sr-only">Nombre completo</label>
                  <input
                    id="display-name"
                    type="text"
                    placeholder="Nombre completo"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    autoComplete="name"
                    maxLength={80}
                    className={inputClass(Boolean(fieldErrors.displayName))}
                    aria-invalid={Boolean(fieldErrors.displayName)}
                    aria-describedby={fieldErrors.displayName ? 'display-name-error' : undefined}
                  />
                  {fieldErrors.displayName && <p id="display-name-error" className="text-xs text-red-600 mt-1">{fieldErrors.displayName}</p>}
                </div>
              )}

              <div>
                <label htmlFor="phone" className="sr-only">Número de celular</label>
                <input
                  id="phone"
                  type="tel"
                  placeholder="Número de celular"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  autoComplete="tel"
                  maxLength={20}
                  className={inputClass(Boolean(fieldErrors.phone))}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={fieldErrors.phone ? 'phone-error' : undefined}
                />
                {fieldErrors.phone && <p id="phone-error" className="text-xs text-red-600 mt-1">{fieldErrors.phone}</p>}
                {mode === 'register' && !fieldErrors.phone && <p className="text-xs text-[#65676b] mt-1">Será tu dato principal de acceso y debe ser único.</p>}
              </div>

              {mode === 'register' && (
                <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-3 space-y-3">
                  <p className="text-sm font-semibold text-[#1e3a8a] flex items-center gap-2">
                    <IdCard className="w-4 h-4" />
                    Identificación oficial (obligatoria)
                  </p>
                  <p className="text-xs text-[#1e3a8a]">
                    Validamos que cada persona tenga una sola cuenta. Si tu identificación ya tiene una cuenta activa, no podrás crear otra aunque uses otro número de celular.
                  </p>
                  <div>
                    <label htmlFor="official-id-type" className="sr-only">Tipo de identificación</label>
                    <select
                      id="official-id-type"
                      value={officialIdType}
                      onChange={(event) => setOfficialIdType(event.target.value)}
                      className={inputClass(false)}
                    >
                      <option value="CURP">CURP (México)</option>
                      <option value="DNI">DNI</option>
                      <option value="Pasaporte">Pasaporte</option>
                      <option value="Cédula">Cédula de identidad</option>
                      <option value="Otro">Otro documento oficial</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="official-id-number" className="sr-only">Número de identificación oficial</label>
                    <input
                      id="official-id-number"
                      type="text"
                      placeholder="Número de tu identificación oficial"
                      value={officialIdNumber}
                      onChange={(event) => setOfficialIdNumber(event.target.value.toUpperCase())}
                      maxLength={30}
                      className={inputClass(Boolean(fieldErrors.officialIdNumber))}
                      aria-invalid={Boolean(fieldErrors.officialIdNumber)}
                    />
                    {fieldErrors.officialIdNumber && <p className="text-xs text-red-600 mt-1">{fieldErrors.officialIdNumber}</p>}
                  </div>
                  <div>
                    <label className="flex items-center gap-2 bg-white hover:bg-[#f0f2f5] rounded-lg px-3 py-2.5 text-sm text-[#1e3a8a] cursor-pointer transition-colors border border-[#bfdbfe]">
                      <IdCard className="w-4 h-4" />
                      {officialIdPhoto ? 'Fotografía cargada — haz clic para cambiarla' : 'Fotografía del documento (máx. 4 MB) *'}
                      <input type="file" accept="image/*" className="hidden" onChange={handleIdPhotoFile} />
                    </label>
                    {fieldErrors.officialIdPhoto && <p className="text-xs text-red-600 mt-1">{fieldErrors.officialIdPhoto}</p>}
                    {officialIdPhoto && <img src={officialIdPhoto} alt="Vista previa de la identificación" className="mt-2 w-full max-h-40 object-cover rounded-lg" />}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="password" className="sr-only">Contraseña</label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Contraseña"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className={`${inputClass(Boolean(fieldErrors.password))} pr-12`}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#65676b] hover:text-[#050505]"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {fieldErrors.password && <p id="password-error" className="text-xs text-red-600 mt-1">{fieldErrors.password}</p>}
                {mode === 'register' && !fieldErrors.password && <p className="text-xs text-[#65676b] mt-1">Usa al menos 8 caracteres.</p>}
              </div>

              {mode === 'register' && (
                <div>
                  <label htmlFor="confirm-password" className="sr-only">Repite la contraseña</label>
                  <div className="relative">
                    <input
                      id="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="Repite la contraseña"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      autoComplete="new-password"
                      className={`${inputClass(Boolean(fieldErrors.confirmPassword))} pr-12`}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((visible) => !visible)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#65676b] hover:text-[#050505]"
                      aria-label={showConfirmPassword ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && <p id="confirm-password-error" className="text-xs text-red-600 mt-1">{fieldErrors.confirmPassword}</p>}
                </div>
              )}

              {mode === 'register' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setAccountType('adult')} className={`rounded-lg border px-3 py-3 text-left transition-colors ${accountType === 'adult' ? 'border-[#1877f2] bg-[#eff6ff]' : 'border-[#dddfe2]'}`}>
                      <span className="block font-semibold text-sm text-[#050505]">Cuenta estándar</span>
                      <span className="block text-xs text-[#65676b] mt-1">Acceso a todas las funciones.</span>
                    </button>
                    <button type="button" onClick={() => setAccountType('youth')} className={`rounded-lg border px-3 py-3 text-left transition-colors ${accountType === 'youth' ? 'border-[#1877f2] bg-[#eff6ff]' : 'border-[#dddfe2]'}`}>
                      <span className="block font-semibold text-sm text-[#050505]">Cuenta Juvenil</span>
                      <span className="block text-xs text-[#65676b] mt-1">Para menores de 18 años.</span>
                    </button>
                  </div>
                  {accountType === 'youth' && (
                    <div className="space-y-3 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-3">
                      <p className="text-sm font-semibold text-[#1e3a8a]">Consentimiento del padre o tutor</p>
                      <input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} className={inputClass(Boolean(fieldErrors.birthDate))} aria-label="Fecha de nacimiento" />
                      {fieldErrors.birthDate && <p className="text-xs text-red-600">{fieldErrors.birthDate}</p>}
                      <input type="text" placeholder="Nombre del padre o tutor" value={guardianName} onChange={(event) => setGuardianName(event.target.value)} className={inputClass(Boolean(fieldErrors.guardianName))} />
                      {fieldErrors.guardianName && <p className="text-xs text-red-600">{fieldErrors.guardianName}</p>}
                      <input type="tel" placeholder="Celular del padre o tutor" value={guardianPhone} onChange={(event) => setGuardianPhone(event.target.value)} className={inputClass(Boolean(fieldErrors.guardianPhone))} />
                      {fieldErrors.guardianPhone && <p className="text-xs text-red-600">{fieldErrors.guardianPhone}</p>}
                      <label className="flex items-start gap-2 text-xs text-[#1e3a8a]">
                        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5" />
                        <span>Confirmo que cuento con el consentimiento de mi padre, madre o tutor legal para crear esta cuenta juvenil.</span>
                      </label>
                      {fieldErrors.consent && <p className="text-xs text-red-600">{fieldErrors.consent}</p>}
                      <p className="text-xs text-[#1e3a8a]">Las cuentas juveniles no pueden publicar productos ni iniciar conversaciones comerciales directas.</p>
                    </div>
                  )}
                </div>
              )}

              {formError && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-600" role="alert">
                  {formError}
                </div>
              )}
              {successMessage && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700" role="status">
                  {successMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold py-3 rounded-lg transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5" />}
                {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
              </button>
            </form>

            <div className="mt-4 pt-4 border-t border-[#dadde1] text-sm text-center space-y-2">
              {resetMode ? (
                <div className="text-left space-y-3">
                  <p className="text-sm font-semibold text-[#050505]">Recuperar cuenta</p>
                  {recoverySent ? (
                    <div className="space-y-3">
                      {recoveryMethod === 'document' ? (
                        <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700" role="status">
                          Solicitud enviada. El administrador revisará tu documento y, una vez aprobado, podrás restablecer tu acceso.
                        </div>
                      ) : recoveryMethod === 'id_number' ? (
                        <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700" role="status">{verificationResult}</div>
                      ) : (
                        <form onSubmit={handleVerificationCodeCheck} className="space-y-2">
                          <p className="text-xs text-[#65676b]">Escribe el código de 6 dígitos que enviamos por SMS al celular {resetPhone}.</p>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="Código de 6 dígitos"
                            value={verificationCode}
                            onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ''))}
                            className={`${inputClass(false)} text-center tracking-[0.4em]`}
                            aria-label="Código de verificación de 6 dígitos"
                          />
                          <button type="submit" disabled={verificationLoading} className="w-full bg-[#1877f2] hover:bg-[#166fe5] text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2">
                            {verificationLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                            Verificar código
                          </button>
                        </form>
                      )}
                      {verificationResult && recoveryMethod === 'sms' && (
                        <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700" role="status">{verificationResult}</div>
                      )}
                    </div>
                  ) : (
                    <form onSubmit={handleResetPassword} className="space-y-3">
                      <div>
                        <label htmlFor="recovery-method" className="sr-only">Método de recuperación</label>
                        <select
                          id="recovery-method"
                          value={recoveryMethod}
                          onChange={(event) => { setRecoveryMethod(event.target.value as RecoveryMethod); setFormError(null); }}
                          className={inputClass(false)}
                        >
                          <option value="sms">Mediante mensaje de texto (SMS): código temporal de 6 dígitos</option>
                          <option value="id_number">Mediante número de identificación oficial (CURP o clave de elector)</option>
                          <option value="document">Mediante documento oficial: subir fotografía para revisión manual</option>
                        </select>
                      </div>
                      <input
                        type="tel"
                        placeholder="Tu número de celular"
                        value={resetPhone}
                        onChange={(event) => setResetPhone(event.target.value)}
                        className={inputClass(false)}
                        aria-label="Número de celular para recuperar la cuenta"
                      />
                      {recoveryMethod === 'id_number' && (
                        <div>
                          <label htmlFor="recovery-id-number" className="sr-only">Número de identificación oficial</label>
                          <input
                            id="recovery-id-number"
                            type="text"
                            placeholder="Tu identificador oficial (CURP o clave de elector)"
                            value={recoveryIdNumber}
                            onChange={(event) => setRecoveryIdNumber(event.target.value.toUpperCase())}
                            maxLength={30}
                            className={inputClass(false)}
                          />
                        </div>
                      )}
                      {recoveryMethod === 'document' && (
                        <label className="flex items-center gap-2 bg-[#f0f2f5] hover:bg-[#e4e6eb] rounded-lg px-3 py-2.5 text-sm text-[#050505] cursor-pointer transition-colors">
                          <Upload className="w-4 h-4" />
                          {recoveryDocument ? 'Documento cargado — haz clic para cambiarlo' : 'Subir fotografía del documento oficial (máx. 4 MB)'}
                          <input type="file" accept="image/*" className="hidden" onChange={handleRecoveryDocumentFile} />
                        </label>
                      )}
                      {recoveryMethod === 'sms' && (
                        <p className="text-xs text-[#65676b] flex items-start gap-2">
                          <MessageSquare className="w-4 h-4 shrink-0 mt-0.5" />
                          Enviaremos un código temporal de 6 dígitos a tu celular registrado.
                        </p>
                      )}
                      {recoveryMethod === 'id_number' && (
                        <p className="text-xs text-[#65676b] flex items-start gap-2">
                          <IdCard className="w-4 h-4 shrink-0 mt-0.5" />
                          Validaremos el identificador oficial asociado a tu cuenta.
                        </p>
                      )}
                      {recoveryMethod === 'document' && (
                        <p className="text-xs text-[#65676b] flex items-start gap-2">
                          <FileText className="w-4 h-4 shrink-0 mt-0.5" />
                          Tu solicitud quedará pendiente de revisión en el panel del administrador principal.
                        </p>
                      )}
                      <button type="submit" disabled={resetLoading} className="w-full bg-[#f0f2f5] hover:bg-[#e4e6eb] text-[#050505] font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2">
                        {resetLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : recoveryMethod === 'sms' ? <MessageSquare className="w-4 h-4" /> : recoveryMethod === 'id_number' ? <IdCard className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                        {recoveryMethod === 'sms' ? 'Enviar código por SMS' : recoveryMethod === 'id_number' ? 'Validar identificación' : 'Enviar solicitud con documento'}
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setResetMode(true)}
                  className="text-[#1877f2] hover:underline"
                >
                  ¿Olvidaste tu contraseña / Recuperar cuenta?
                </button>
              )}
              {resetMode && (
                <button type="button" onClick={resetResetFlow} className="block w-full text-[#65676b] hover:underline">
                  Volver a iniciar sesión
                </button>
              )}
              <p className="text-[#65676b]">
                {mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}{' '}
                <button type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')} className="text-[#1877f2] font-semibold hover:underline">
                  {mode === 'login' ? 'Regístrate' : 'Inicia sesión'}
                </button>
              </p>
              <button
                type="button"
                onClick={handleDemoLogin}
                className="w-full bg-[#f0f2f5] hover:bg-[#e4e6eb] text-[#050505] font-semibold py-2.5 rounded-lg transition-colors"
              >
                Explorar en modo demostración
              </button>
            </div>
          </div>

          <div className="mt-4 bg-white rounded-xl shadow-sm p-4 flex items-start gap-3">
            <HeartHandshake className="w-5 h-5 text-pink-600 shrink-0 mt-0.5" />
            <p className="text-xs text-[#65676b]">
              FaceToFace es gratuita y se sostiene con donaciones voluntarias. Contribuir es siempre opcional y nunca condiciona el uso de la red.
            </p>
          </div>
        </div>
      </div>
      {showWelcome && <WelcomeModal onClose={() => setShowWelcome(false)} />}
    </div>
  );
}
