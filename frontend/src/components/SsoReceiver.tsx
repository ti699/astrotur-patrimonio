import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { api } from "@/services/api";
import { useAuth, type Profile } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { appPath } from "@/lib/utils";
import type { SsoSearch } from "@/lib/sso";

type SsoResponse = { token: string; user: Profile };

function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

const hubUrl = import.meta.env.VITE_HUB_URL?.trim() || "http://187.127.0.219:8080";

function InvalidSsoLink() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Link ou sessão SSO inválida</CardTitle>
          <CardDescription>
            Este link pode ter expirado ou não ser mais válido. Acesse novamente pelo Hub para
            iniciar uma nova sessão.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" className="w-full" onClick={() => window.location.assign(hubUrl)}>
            <ArrowLeft />
            Voltar para o Hub
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}

export function SsoReceiver({ ticket }: SsoSearch) {
  const { refreshProfile } = useAuth();
  const started = useRef(false);
  const [invalidLink, setInvalidLink] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    window.history.replaceState(null, "", window.location.pathname);

    const finish = async () => {
      if (!ticket) {
        clearSession();
        setInvalidLink(true);
        return;
      }

      try {
        const { data } = await api.post<SsoResponse>("/auth/sso", { ticket });
        if (!data?.token) throw new Error("Resposta SSO sem token");
        localStorage.setItem("token", data.token);
        if (data.user) localStorage.setItem("user", JSON.stringify(data.user));
        await refreshProfile();
        window.location.replace(appPath("/"));
      } catch (error: unknown) {
        console.error("Erro ao concluir autenticação SSO:", error);
        clearSession();
        setInvalidLink(true);
      }
    };

    void finish();
  }, [ticket, refreshProfile]);

  if (invalidLink) return <InvalidSsoLink />;

  return (
    <div className="flex min-h-screen items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin" aria-label="Autenticando..." />
    </div>
  );
}
