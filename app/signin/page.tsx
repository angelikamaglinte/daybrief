import { signIn } from "@/auth";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="signin">
      <div className="box">
        <h1>Life Dashboard</h1>
        <p>Your emails, calendar, tasks, job search and PR goals, grouped for each morning, afternoon and evening.</p>
        {error && <p role="alert">That account isn’t allowed to sign in here.</p>}
        <form action={async () => { "use server"; await signIn("google", { redirectTo: "/" }); }}>
          <button className="btn">Sign in with Google</button>
        </form>
        <p className="small">Read-only access: it can see your Gmail and Calendar, never send, change or delete.</p>
      </div>
    </main>
  );
}
