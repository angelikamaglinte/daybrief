"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CalEvent } from "@/lib/google-parse";
import { nowState, span } from "@/lib/schedule-now";

const external = { target: "_blank", rel: "noreferrer" } as const;
/**
 * Today's timeline. The current event stands out and the list moves on by itself as the day goes:
 * it re-checks the time every 30 seconds, and when you come back to the tab.
 */
export function ScheduleList({ events, serverNow, tz, today }: { events: CalEvent[]; serverNow: number; tz: string; today: string }) {
  const [now, setNow] = useState(serverNow);
  const box = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    const onShow = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onShow);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onShow); };
  }, []);

  const { live, next } = nowState(events, now);
  const time = (iso: string | number) => new Date(iso).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
  const isToday = events.some((e) => e.day === today);
  const focus = [...live][0] ?? next;

  // Bring the current item into view inside the card (not the page), once on load.
  useLayoutEffect(() => {
    const list = box.current;
    const scroller = list?.parentElement;
    const el = focus ? list?.querySelector<HTMLElement>(`[data-id="${CSS.escape(focus)}"]`) : null;
    if (scroller && el) scroller.scrollTop = Math.max(0, el.offsetTop - scroller.offsetTop - 48);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ol ref={box} className="relative grid gap-1.5 before:absolute before:bottom-2 before:left-[4.25rem] before:top-2 before:w-px before:bg-white/10">
      {events.map((e) => {
        const isLive = live.has(e.id);
        const past = !e.allDay && Date.parse(e.end) <= now;
        const isNext = e.id === next && isToday;
        const startsIn = Date.parse(e.start) - now;
        return (
          <li key={e.id} data-id={e.id} aria-current={isLive ? "time" : undefined} className="relative grid grid-cols-[3.75rem_1fr] gap-4">
            {isNext && (
              <div aria-hidden className="col-span-2 -mb-0.5 flex items-center gap-2">
                <span suppressHydrationWarning className="w-[3.75rem] text-right text-[11px] font-semibold tabular-nums text-brand">{time(now)}</span>
                <span className="relative h-px flex-1 bg-brand before:absolute before:-left-1 before:-top-[3px] before:size-[7px] before:rounded-full before:bg-brand" />
              </div>
            )}
            <time suppressHydrationWarning dateTime={e.start} className={cn("pt-2 text-right text-xs tabular-nums", past ? "text-white/55" : isLive ? "font-semibold text-white" : "text-white/75")}>
              {e.allDay ? "All day" : time(e.start)}
            </time>
            <span aria-hidden className={cn("absolute left-[4.25rem] size-1.5 -translate-x-1/2 rounded-full bg-white/30", isNext ? "top-[2.3rem]" : "top-[0.8rem]",
              (isLive || e.interview) && "bg-brand ring-[3px] ring-brand/25", isLive && "motion-safe:animate-pulse")} />
            <div className={cn("min-w-0 rounded-lg px-2.5 py-1.5 transition-colors",
              isLive ? "bg-brand py-2.5 text-neutral-950 shadow-[0_0_0_1px_rgba(242,84,27,0.4),0_8px_24px_-8px_rgba(242,84,27,0.6)]"
                : past ? "bg-white/[0.03] text-white/60" : e.interview ? "bg-white text-neutral-950" : "bg-white/[0.06]")}>
              <p className={cn("text-[13px] font-medium leading-snug", isLive && "text-[14px] font-semibold", past && "line-through decoration-white/40")}>
                {e.link ? <a href={e.link} {...external} className="hover:underline">{e.title}</a> : e.title}
              </p>
              {(isLive || isNext || e.interview || e.location || e.meet) && (
                <p className={cn("mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs", isLive ? "text-neutral-900" : e.interview && !past ? "text-neutral-600" : "text-white/75")}>
                  {isLive && (
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <span aria-hidden className="size-1.5 rounded-full bg-neutral-950 motion-safe:animate-pulse" />
                      Now · {span(Date.parse(e.end) - now)} left
                    </span>
                  )}
                  {isNext && startsIn < 3 * 3600_000 && <span className={cn("font-medium", !e.interview && "text-brand")}>Next, in {span(startsIn)}</span>}
                  {e.interview && <Badge variant="brand">Interview</Badge>}
                  {e.location && <span>{e.location}</span>}
                  {e.meet && <a href={e.meet} {...external} className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"><Video className="size-3.5" aria-hidden />Join call</a>}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
