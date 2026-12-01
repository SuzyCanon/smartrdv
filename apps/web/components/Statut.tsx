import { LIBELLES_STATUTS } from "../lib/format";

export function Statut({ statut }: { statut: string }) {
  const s = LIBELLES_STATUTS[statut] ?? { texte: statut, ton: "fin" as const };
  return <span className={`statut ${s.ton}`}>{s.texte}</span>;
}
