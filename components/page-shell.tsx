import { cn } from "@/lib/utils";

export function PageShell({ title, description, children, className }: { title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <main id="main" className={cn("mx-auto max-w-[1400px] px-4 pb-16 md:px-6", className)}>
      <div className="py-8">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-[2.75rem] sm:leading-tight">{title}</h1>
        {description && <p className="mt-2 max-w-prose text-muted-foreground">{description}</p>}
      </div>
      {children}
    </main>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="text-sm text-destructive">{children}</p>;
}
