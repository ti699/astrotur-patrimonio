import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/reset-password")({ component: Reset });

function Reset() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return toast.error("A senha deve ter pelo menos 6 caracteres");
    if (password !== confirm) return toast.error("As senhas não coincidem");
    setLoading(true);
    try {
      await api.put("/auth/me/password", { password });
      toast.success("Senha redefinida!");
      router.navigate({ to: "/" });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? "Erro ao redefinir senha. Faça login e tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md p-8 bg-card border-border">
        <img
          src="/logo-grupo-astrotur.png"
          alt="Grupo Astrotur"
          className="mx-auto mb-6 h-20 w-full max-w-[220px] rounded-md object-contain"
        />
        <form onSubmit={submit} className="space-y-4">
          <div><Label>Nova senha</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} /></div>
          <div><Label>Confirmar senha</Label><Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></div>
          <Button type="submit" disabled={loading} className="w-full bg-primary hover:bg-primary/90">
            {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Redefinir senha
          </Button>
        </form>
      </Card>
    </div>
  );
}
