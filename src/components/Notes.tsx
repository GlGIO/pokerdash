const notes: { term: string; body: string }[] = [
  {
    term: "Fonte",
    body:
      "Exportação do grupo “Pokerzinho” no WhatsApp, de 05/07/2024 a 08/08/2026 (11.162 linhas). 22 torneios identificados — 15 com resultado oficial e 7 reconstruídos das conversas (1 a 5, 11 e 21).",
  },
  {
    term: "Totais",
    body:
      "O movimentado soma só os 18 torneios com pote conhecido ou estimável; os torneios 1 a 4 não têm valores registrados. Os prêmios ignoram colocações sem valor.",
  },
  {
    term: "Torneio 11",
    body:
      "18/07/2025 nunca teve resultado postado. Finalistas fecharam 70/30; o pote de R$ 210 é estimativa (6 na mesa + 9 rebuys).",
  },
  {
    term: "Torneio 21",
    body:
      "24/07/2026: pódio informado depois. Os valores fecham com a noite — 12 buy-ins de R$ 30 + 10 rebuys de R$ 20 dão os R$ 560 em 50/30/20.",
  },
  {
    term: "Divergência",
    body:
      "13/09/2025: o caixa somou R$ 305 (7 buy-ins + 11 rebuys), mas a premiação anunciada foi R$ 255. Vale conferir.",
  },
  {
    term: "Apelidos",
    body:
      "“Caça rato” = Cecatto (torneio 20). O “Gabriel” de 30/05/2026 é o Soligo, não o Sortica — ele mesmo confirmou ao acertar as contas.",
  },
];

export function Notes() {
  return (
    <section className="section section--notes" id="notas">
      <div className="section__head">
        <span className="section__num">III</span>
        <div>
          <h2 className="section__title">Notas &amp; metodologia</h2>
          <p className="section__note">O que foi estimado, reconstruído ou ficou em aberto.</p>
        </div>
      </div>

      <dl className="notes">
        {notes.map((n) => (
          <div className="note" key={n.term}>
            <dt className="note__term">{n.term}</dt>
            <dd className="note__body">{n.body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
