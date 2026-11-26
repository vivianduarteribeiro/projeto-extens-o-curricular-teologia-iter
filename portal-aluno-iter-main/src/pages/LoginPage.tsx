import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { GraduationCap, Eye, EyeOff, AlertTriangle, Mail, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { suggestEmail } from "@/lib/emailSuggestion";

const LoginPage = () => {
  const navigate = useNavigate();
  const { signIn, signUp } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [emailSuggestion, setEmailSuggestion] = useState<string | null>(null);
  const [confirmEmailSuggestion, setConfirmEmailSuggestion] = useState<string | null>(null);
  const [emailMismatch, setEmailMismatch] = useState(false);
  const [signUpSuccess, setSignUpSuccess] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  const translateAuthError = (message: string): string => {
    const m = message.toLowerCase();
    if (m.includes("rate limit") || m.includes("only request this after") || m.includes("for security purposes")) {
      return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
    }
    if (m.includes("user already registered") || m.includes("already been registered")) {
      return "Já existe uma conta com este e-mail. Faça login ou use 'Esqueci minha senha'.";
    }
    if (m.includes("email not confirmed")) {
      return "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada e spam.";
    }
    if (m.includes("invalid login credentials")) {
      return "E-mail ou senha incorretos.";
    }
    if (m.includes("password") && m.includes("6")) {
      return "A senha deve ter pelo menos 6 caracteres.";
    }
    if (m.includes("unable to validate email") || m.includes("invalid email")) {
      return "E-mail inválido. Verifique o endereço digitado.";
    }
    return message;
  };

  const handleResendConfirmation = async () => {
    if (!unconfirmedEmail) return;
    setIsResending(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: unconfirmedEmail,
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    if (error) {
      toast.error(translateAuthError(error.message));
    } else {
      toast.success("E-mail de confirmação reenviado! Verifique sua caixa de entrada e a pasta de spam.");
    }
    setIsResending(false);
  };

  const handleEmailBlur = () => {
    if (email) {
      setEmailSuggestion(suggestEmail(email));
    }
    if (isSignUp && confirmEmail && email && confirmEmail !== email) {
      setEmailMismatch(true);
    }
  };

  const handleConfirmEmailBlur = () => {
    if (confirmEmail) {
      setConfirmEmailSuggestion(suggestEmail(confirmEmail));
    }
    if (confirmEmail && email && confirmEmail !== email) {
      setEmailMismatch(true);
    } else if (confirmEmail && email) {
      setEmailMismatch(false);
    }
  };

  const applySuggestion = () => {
    if (emailSuggestion) {
      setEmail(emailSuggestion);
      setConfirmEmail("");
      setEmailSuggestion(null);
      setEmailMismatch(false);
    }
  };

  const applyConfirmSuggestion = () => {
    if (confirmEmailSuggestion) {
      setConfirmEmail(confirmEmailSuggestion);
      setConfirmEmailSuggestion(null);
      if (confirmEmailSuggestion !== email) {
        setEmailMismatch(true);
      } else {
        setEmailMismatch(false);
      }
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      toast.error(translateAuthError(error.message));
    } else {
      toast.success("E-mail de recuperação enviado! Verifique sua caixa de entrada.");
      setIsForgotPassword(false);
    }

    setIsLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSignUp && email !== confirmEmail) {
      setEmailMismatch(true);
      return;
    }
    setEmailMismatch(false);
    setIsLoading(true);

    if (isSignUp) {
      const { error } = await signUp(email, password, fullName);
      if (error) {
        toast.error(translateAuthError(error.message));
      } else {
        setSignUpSuccess(true);
        setUnconfirmedEmail(email);
        toast.success("Conta criada! Verifique seu e-mail para confirmar o cadastro.");
      }
    } else {
      const { error } = await signIn(email, password);
      if (error) {
        const msg = error.message?.toLowerCase() ?? "";
        if (msg.includes("email not confirmed")) {
          setUnconfirmedEmail(email);
        }
        toast.error(translateAuthError(error.message));
      } else {
        setUnconfirmedEmail(null);
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        if (currentUser) {
          const { data: roles } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", currentUser.id);
          const roleList = (roles ?? []).map((r) => r.role);
          if (roleList.includes("admin") || roleList.includes("coordinator") || roleList.includes("finance")) {
            navigate("/admin/dashboard");
          } else {
            navigate("/aluno/dashboard");
          }
        } else {
          navigate("/aluno/dashboard");
        }
      }
    }

    setIsLoading(false);
  };

  const emailFields = (
    <>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          type="email"
          placeholder="seu@email.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setEmailSuggestion(null);
          }}
          onBlur={handleEmailBlur}
          required
        />
        {emailSuggestion && (
          <div className="flex items-center gap-2 rounded-md bg-accent border border-border px-3 py-2 text-sm text-accent-foreground">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Você quis dizer <strong>{emailSuggestion}</strong>?
            </span>
            <button
              type="button"
              onClick={applySuggestion}
              className="ml-auto text-xs font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Corrigir
            </button>
          </div>
        )}
      </div>

      {isSignUp && (
        <div className="space-y-2">
          <Label htmlFor="confirmEmail">Confirme seu e-mail</Label>
          <Input
            id="confirmEmail"
            type="email"
            placeholder="seu@email.com"
            value={confirmEmail}
            onChange={(e) => {
              setConfirmEmail(e.target.value);
              setEmailMismatch(false);
              setConfirmEmailSuggestion(null);
            }}
            onBlur={handleConfirmEmailBlur}
            required
          />
          {confirmEmailSuggestion && (
            <div className="flex items-center gap-2 rounded-md bg-accent border border-border px-3 py-2 text-sm text-accent-foreground">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Você quis dizer <strong>{confirmEmailSuggestion}</strong>?
              </span>
              <button
                type="button"
                onClick={applyConfirmSuggestion}
                className="ml-auto text-xs font-semibold underline underline-offset-2 hover:opacity-80"
              >
                Corrigir
              </button>
            </div>
          )}
          {emailMismatch && (
            <p className="text-sm font-medium text-destructive">
              Os e-mails não coincidem.
            </p>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="flex min-h-screen">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-primary items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,_hsl(220_60%_24%)_0%,_transparent_70%)]" />
        <div className="relative text-center px-12">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-foreground/10 border border-primary-foreground/20 mb-6">
            <GraduationCap className="h-8 w-8 text-primary-foreground" />
          </div>
          <h2 className="text-3xl font-bold text-primary-foreground">Portal do Aluno</h2>
          <p className="mt-3 text-primary-foreground/60 max-w-sm mx-auto leading-relaxed">
            Acesse suas disciplinas, acompanhe pagamentos e gerencie sua matrícula.
          </p>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary">
              <GraduationCap className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="text-sm font-bold text-foreground">ITER</span>
          </div>

          <h1 className="text-2xl font-bold text-foreground">
            {isForgotPassword ? "Recuperar Senha" : isSignUp ? "Criar Conta" : "Entrar"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isForgotPassword
              ? "Informe seu e-mail para receber o link de recuperação"
              : isSignUp
              ? "Cadastre-se no Portal do Aluno"
              : "Acesse sua conta do Portal do Aluno"}
          </p>

          {signUpSuccess && (
            <div className="mt-6 rounded-md border border-border bg-accent/40 p-4 text-sm text-accent-foreground">
              <div className="flex items-start gap-2">
                <Mail className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Confirme seu e-mail</p>
                  <p className="text-muted-foreground">
                    Enviamos um link de confirmação para <strong>{unconfirmedEmail}</strong>. O e-mail pode
                    levar até 5 minutos para chegar. <strong>Verifique também a pasta de spam/lixeira.</strong>
                  </p>
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={isResending}
                    className="text-xs font-semibold underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
                  >
                    {isResending ? "Reenviando..." : "Reenviar e-mail de confirmação"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {!signUpSuccess && !isSignUp && !isForgotPassword && unconfirmedEmail && (
            <div className="mt-6 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
              <div className="flex items-start gap-2">
                <Info className="h-4 w-4 shrink-0 mt-0.5 text-destructive" />
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">E-mail ainda não confirmado</p>
                  <p className="text-muted-foreground">
                    Não recebeu o e-mail de confirmação? Confira a caixa de spam ou clique abaixo para reenviar.
                  </p>
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={isResending}
                    className="text-xs font-semibold underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
                  >
                    {isResending ? "Reenviando..." : "Reenviar e-mail de confirmação"}
                  </button>
                </div>
              </div>
            </div>
          )}



          {isForgotPassword ? (
            <form onSubmit={handleForgotPassword} className="mt-8 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full font-semibold" disabled={isLoading}>
                {isLoading ? "Aguarde..." : "Enviar Link de Recuperação"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              {isSignUp && (
                <div className="space-y-2">
                  <Label htmlFor="fullName">Nome Completo</Label>
                  <Input
                    id="fullName"
                    type="text"
                    placeholder="Seu nome completo"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
              )}

              {emailFields}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Senha</Label>
                  {!isSignUp && (
                    <button
                      type="button"
                      onClick={() => setIsForgotPassword(true)}
                      className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
                    >
                      Esqueci minha senha
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" className="w-full font-semibold" disabled={isLoading}>
                {isLoading ? "Aguarde..." : isSignUp ? "Criar Conta" : "Acessar Portal"}
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-xs text-muted-foreground">
            {isForgotPassword ? (
              <button
                type="button"
                onClick={() => setIsForgotPassword(false)}
                className="text-foreground underline underline-offset-2 hover:opacity-80"
              >
                Voltar ao Login
              </button>
            ) : (
              <>
                {isSignUp ? "Já tem conta?" : "Não tem conta?"}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(!isSignUp);
                    setConfirmEmail("");
                    setEmailMismatch(false);
                    setEmailSuggestion(null);
                    setSignUpSuccess(false);
                    setUnconfirmedEmail(null);
                  }}
                  className="text-foreground underline underline-offset-2 hover:opacity-80"
                >
                  {isSignUp ? "Entrar" : "Cadastre-se"}
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
