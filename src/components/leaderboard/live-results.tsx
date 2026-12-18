"use client";

import { useEffect, useState, type ReactNode } from "react";
import { disciplines, type Boards } from "@/lib/results";
import { ResultsTable } from "./results-table";
import { LeaderboardTabs } from "./leaderboard-tabs";

export function LiveResults({endpoint,items}:{endpoint?:string;items:{id:string;title:string;panel:ReactNode}[]}) {
  const [data,setData] = useState<Boards|null|"error"|undefined>(undefined);
  useEffect(() => {
    if (!endpoint) return;
    let controller: AbortController | undefined;
    async function refresh() {
      controller?.abort();
      if (document.hidden) return;
      const current = controller = new AbortController();
      try {
        const response = await fetch(endpoint!,{cache:"no-store",credentials:"omit",
          signal:AbortSignal.any([current.signal,AbortSignal.timeout(8000)])});
        if (!response.ok) throw Error();
        const {boards} = await response.json();
        if (boards!==null && !disciplines.every(k=> Array.isArray(boards?.[k]) && boards[k].length===4)) throw Error();
        if (!current.signal.aborted) setData(boards);
      } catch { if (!current.signal.aborted) setData("error"); }
    }
    void refresh();
    const timer = setInterval(refresh,15000);
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("pageshow",refresh);
    return () => {
      controller?.abort(); clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("pageshow",refresh);
    };
  },[endpoint]);
  const panels = items.map((item,i) => ({...item,panel:
    data==="error" ? <p role="status">Results are temporarily unavailable. Retrying automatically. You can also refresh the page.</p>
    : data ? <ResultsTable task={disciplines[i]} boards={data} />
    : endpoint && data===undefined ? <p role="status">Checking publication status…</p> : item.panel}));
  return <LeaderboardTabs items={panels} />;
}
