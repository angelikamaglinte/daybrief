import { cn } from "@/lib/utils";

export function PageShell({ title, description, children, className }: { title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <main id="main" className={cn("mx-auto max-w-[1400px] px-4 pb-16 md:px-5", className)}>
      <div className="py-5">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-prose text-[13px] text-muted-foreground">{description}</p>}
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
