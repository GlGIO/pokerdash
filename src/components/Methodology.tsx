import { useState } from "react";

const notes: string[] = [
  "Fonte: exportação do grupo “Pokerzinho” no WhatsApp, de 05/07/2024 a 08/08/2026 (11.162 linhas). 22 torneios identificados — 15 com resultado oficial e 7 reconstruídos das conversas (1 a 5, 11 e 21).",
  "Movimentado soma apenas os 18 torneios com pote conhecido ou estimável; os torneios 1 a 4 não têm valores registrados. A coluna de prêmios ignora colocações sem valor conhecido.",
  "Torneio 11 (18/07/2025): nunca teve resultado postado. Finalistas fecharam 70/30; pote de R$ 210 é estimativa (6 na mesa + 9 rebuys).",
  "Torneio 21 (24/07/2026): pódio informado depois. Os valores fecham com a noite — 12 buy-ins de R$ 30 + 10 rebuys de R$ 20 dão os R$ 560 em 50/30/20.",
  "Divergência em 13/09/2025: caixa somou R$ 305 (7 buy-ins + 11 rebuys), mas a premiação anunciada foi R$ 255. Vale conferir.",
  "“Caça rato” = Cecatto (torneio 20). “Gabriel” de 30/05/2026 = Gabriel Soligo, não o Sortica — ele mesmo confirmou ao acertar as contas.",
];

export function Methodology() {
  const [open, setOpen] = useState(false);

  return (
    <section className="method">
      <button className="method__toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        Metodologia e ressalvas
        <span className={`caret ${open ? "caret--up" : ""}`} aria-hidden>
          ›
        </span>
      </button>
      {open && (
        <ul className="method__list">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
