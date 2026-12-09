export type PatrimonioModeloSpec = string | number | boolean | null;

export type PatrimonioModelo = {
  id: string;
  nome: string;
  categoria: string;
  subcategoria: string;
  marca: string;
  modelo: string;
  specs: Record<string, PatrimonioModeloSpec>;
};

export const DEFAULT_PATRIMONIO_MODELOS: PatrimonioModelo[] = [
  {
    id: "notebook-padrao-1",
    nome: "Notebook Padrão 1",
    categoria: "TI",
    subcategoria: "Notebooks",
    marca: "",
    modelo: "",
    specs: {},
  },
  {
    id: "notebook-padrao-2",
    nome: "Notebook Padrão 2",
    categoria: "TI",
    subcategoria: "Notebooks",
    marca: "",
    modelo: "",
    specs: {},
  },
];
