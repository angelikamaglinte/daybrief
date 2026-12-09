import type { Metadata } from "next";
import { CalendarCheck, Mail, ListTodo, Briefcase, Map } from "lucide-react";
import { signIn } from "@/auth";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sign in" };

const FEATURES = [
  { icon: CalendarCheck, text: "Morning, afternoon and evening briefs" },
  { icon: Mail, text: "Emails that need a reply, from Gmail" },
  { icon: ListTodo, text: "Tasks with repeating invoice and timesheet reminders" },
  { icon: Briefcase, text: "Job applications with weekly analytics" },
  { icon: Map, text: "PR pathways, roles and work-hour tracking" },
];

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-[#1240e0] px-4 py-12 text-white">
      <div className="w-full max-w-md">
        <div className="mb-6 grid size-12 place-items-center rounded-xl bg-white font-heading text-2xl font-bold text-[#1240e0]" aria-hidden>L</div>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Life Dashboard</h1>
        <p className="mt-3 text-lg text-white/85">Your day in one place, so you don’t have to check Gmail and Calendar separately.</p>
        <ul className="mt-6 grid gap-2.5">
          {FEATURES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-white/90"><Icon className="size-5 shrink-0" aria-hidden />{text}</li>
          ))}
        </ul>
        {error && <p role="alert" className="mt-6 rounded-lg bg-white/15 p-3">That Google account isn’t allowed to sign in here.</p>}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <form action={async () => { "use server"; await signIn("google", { redirectTo: "/" }); }} className="flex-1">
            <Button size="lg" className="h-12 w-full bg-white text-[#1240e0] hover:bg-white/90">Sign in with Google</Button>
          </form>
          <Button asChild size="lg" variant="outline" className="h-12 flex-1 border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white">
            <a href="/demo">Try the demo</a>
          </Button>
        </div>
        <p className="mt-4 text-sm text-white/75">Google access is read-only: the app can see your Gmail and Calendar, never send, change or delete. The demo uses made-up data and needs no account.</p>
      </div>
    </main>
  );
}
