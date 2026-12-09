import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

// Touch-sized (44px) wrappers around the shadcn controls, used by every form.

export function TextInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  return <Input className={cn("h-11 md:text-sm", className)} {...props} />;
}

export function TextArea({ className, ...props }: React.ComponentProps<typeof Textarea>) {
  return <Textarea className={cn("min-h-28", className)} {...props} />;
}

export function Choice({
  id, name, options, defaultValue, className, label,
}: { id: string; name: string; options: readonly (string | readonly [string, string])[]; defaultValue?: string; className?: string; label?: string }) {
  const items = options.map((o) => (typeof o === "string" ? [o, o] as const : o));
  return (
    <Select name={name} defaultValue={defaultValue ?? items[0][0]}>
      <SelectTrigger id={id} aria-label={label} className={cn("h-11 w-full data-[size=default]:h-11", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function CheckField({ id, name, label, defaultChecked }: { id: string; name: string; label: string; defaultChecked?: boolean }) {
  return (
    <div className="flex min-h-11 items-center gap-2.5">
      <Checkbox id={id} name={name} defaultChecked={defaultChecked} className="size-5" />
      <Label htmlFor={id} className="text-sm font-normal">{label}</Label>
    </div>
  );
}
