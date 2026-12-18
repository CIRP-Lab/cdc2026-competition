import { explanations, type Boards, type Discipline } from "@/lib/results";

export function ResultsTable({ task, boards }: { task: Discipline; boards: Boards }) {
  const title = task[0].toUpperCase()+task.slice(1);
  return <section className="card min-w-0 p-4 sm:p-6" aria-label={title}>
    <h2 className="text-xl font-semibold">{title}</h2>
    <p className="my-3 text-sm text-(--body)">{explanations[task]}</p>
    <table aria-label={title+" results"} className="w-full text-left text-sm tabular-nums">
      <thead><tr><th className="py-3 pr-2">Rank</th><th>Team</th><th className="text-right">Score</th></tr></thead>
      <tbody>{boards[task].map(row => <tr key={row.rank} className="border-t border-(--line)">
        <td className="py-3">{row.rank}</td><th className="break-words font-medium [overflow-wrap:anywhere]" scope="row">{row.name}<span className="block text-xs font-normal text-(--muted)">{row.affiliation}</span></th>
        <td className="pl-2 text-right font-semibold">{row.percentage}</td>
      </tr>)}</tbody>
    </table>
  </section>;
}
