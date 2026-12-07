import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { api } from "@/services/api";
import { useEffect, useState } from "react";
import { Eye, History } from "lucide-react";
import { ReportActions } from "@/components/ReportActions";
import { Button } from "@/components/ui/button";
import { RecordDetailsDialog } from "@/components/RecordDetailsDialog";

export const Route = createFileRoute("/historico")({ component: Page });

type HistoricoRow = {
  id: string;
  created_at: string;
  acao: string;
  descricao?: string | null;
  usuario_nome?: string | null;
  responsavel_nome?: string | null;
  patrimonio_codigo?: string | null;
  patrimonio_nome?: string | null;
  patrimonios?: { codigo?: string | null; nome?: string | null } | null;
};

function Page() {
  const [rows, setRows] = useState<HistoricoRow[]>([]);
  const [selected, setSelected] = useState<HistoricoRow | null>(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    api.get<HistoricoRow[]>("/historico", { params: { limit: 5000 } })
      .then(({ data }) => setRows(data ?? []))
      .catch(() => setLoadError(true));
  }, []);

  return (
    <AppLayout>
      <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
        <div><h1 className="text-3xl font-bold flex items-center gap-3"><History className="h-7 w-7 text-primary" />Histórico</h1>
        <p className="text-sm text-muted-foreground">Histórico de alterações dos patrimônios</p></div>
        <ReportActions title="Relatório completo do Histórico" filename="relatorio-historico" rows={rows.map((h) => ({
          data: new Date(h.created_at).toLocaleString("pt-BR"), patrimonio: `${h.patrimonios?.codigo ?? h.patrimonio_codigo ?? "—"} - ${h.patrimonios?.nome ?? h.patrimonio_nome ?? "—"}`, acao: h.acao, descricao: h.descricao ?? "—", usuario: h.usuario_nome ?? "—",
        }))} columns={[{ key: "data", label: "Data" }, { key: "patrimonio", label: "Patrimônio" }, { key: "acao", label: "Ação" }, { key: "descricao", label: "Descrição" }, { key: "usuario", label: "Usuário" }]} />
      </div>
      <Card className="p-0 bg-card border-border overflow-hidden">
        <Table>
          <TableHeader><TableRow>
            <TableHead>Data</TableHead><TableHead>Patrimônio</TableHead>
            <TableHead>Ação</TableHead><TableHead>Descrição / motivo</TableHead><TableHead>Usuário</TableHead><TableHead className="text-right">Detalhes</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {loadError ? <TableRow><TableCell colSpan={6} role="alert" className="text-center text-destructive py-8">Não foi possível carregar o histórico.</TableCell></TableRow>
              : rows.length === 0 ? <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Nenhum registro</TableCell></TableRow>
              : rows.map((h) => (
              <TableRow key={h.id}>
                <TableCell className="text-xs">{new Date(h.created_at).toLocaleString("pt-BR")}</TableCell>
                <TableCell className="font-mono text-primary text-xs">{h.patrimonios?.codigo ?? h.patrimonio_codigo ?? "—"} — {h.patrimonios?.nome ?? h.patrimonio_nome ?? "—"}</TableCell>
                <TableCell><Badge variant="outline">{h.acao}</Badge></TableCell>
                <TableCell className="text-sm text-muted-foreground">{h.descricao ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{h.usuario_nome ?? "—"}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon" aria-label="Ver detalhes do histórico" title="Ver detalhes" onClick={() => setSelected(h)}>
                    <Eye className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <RecordDetailsDialog
        open={Boolean(selected)}
        onOpenChange={(open) => { if (!open) setSelected(null); }}
        title="Detalhes do histórico"
        description={selected?.patrimonios ? `${selected.patrimonios.codigo ?? "—"} — ${selected.patrimonios.nome ?? "—"}` : undefined}
        details={selected ? [
          { label: "Data", value: selected.created_at ? new Date(selected.created_at).toLocaleString("pt-BR") : "—" },
          { label: "Ação", value: selected.acao },
          { label: "Motivo / descrição", value: selected.descricao ?? "—" },
          { label: "Usuário", value: selected.usuario_nome ?? "Não informado" },
          { label: "Responsável", value: selected.responsavel_nome ?? "Não informado" },
        ] : []}
      />
    </AppLayout>
  );
}
