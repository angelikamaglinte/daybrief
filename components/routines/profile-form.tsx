"use client";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { CheckField, TextArea, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { saveProfile } from "@/lib/routine-actions";
import type { SearchProfile } from "@/lib/routines/profile";

const TIER_LABEL = { 1: "Priority 1", 2: "Priority 2", 3: "Priority 3" } as const;

export function ProfileForm({ profile, goal }: { profile: SearchProfile; goal: number }) {
  const groups = [...profile.groups, { name: "", tier: 3 as const, titles: [] }];
  return (
    <ActionForm action={saveProfile} reset={false} className="grid gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="City (ranked first)" htmlFor="p-city"><TextInput id="p-city" name="city" defaultValue={profile.city} /></Field>
        <Field label="Province" htmlFor="p-prov"><TextInput id="p-prov" name="province" defaultValue={profile.province} /></Field>
      </div>
      <CheckField id="p-remote" name="remoteCanada" label="Also remote jobs anywhere in Canada" defaultChecked={profile.remoteCanada} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Minimum salary" htmlFor="p-min"><TextInput id="p-min" name="minSalary" inputMode="numeric" defaultValue={profile.minSalary} /></Field>
        <Field label="Preferred salary" htmlFor="p-pref"><TextInput id="p-pref" name="preferredSalary" inputMode="numeric" defaultValue={profile.preferredSalary} /></Field>
        <Field label="Posted within (days)" htmlFor="p-days"><TextInput id="p-days" name="maxDays" type="number" min={1} max={30} defaultValue={profile.maxDays} /></Field>
        <Field label="Weekly goal" htmlFor="p-goal"><TextInput id="p-goal" name="weeklyGoal" type="number" min={1} max={200} defaultValue={goal} /></Field>
      </div>
      <div>
        <CheckField id="p-temp" name="allowTemporary" label="Include full-time temporary and contract roles" defaultChecked={profile.allowTemporary} />
        <CheckField id="p-contr" name="excludeContractors" label="Leave out independent-contractor roles" defaultChecked={profile.excludeContractors} />
      </div>
      <Field label="Your skills (used for the fit score)" htmlFor="p-skills"><TextArea id="p-skills" name="skills" defaultValue={profile.skills} className="min-h-16" /></Field>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-xs text-muted-foreground">Role groups: one job title per line. Empty a group to remove it.</legend>
        {groups.map((g, i) => (
          <details key={i} className="rounded-lg border px-3 py-2" open={false}>
            <summary className="flex cursor-pointer items-center gap-2 text-[13px] [&::-webkit-details-marker]:hidden">
              <span className={g.tier === 1 ? "rounded-full bg-brand/15 px-2 py-0.5 text-xs font-medium text-brand-ink dark:text-brand" : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"}>{TIER_LABEL[g.tier]}</span>
              <span className="font-medium">{g.name || "Add a group"}</span>
              {g.titles.length > 0 && <span className="text-muted-foreground">({g.titles.length})</span>}
            </summary>
            <div className="mt-2 grid gap-2">
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Field label="Name" htmlFor={`g${i}-name`}><TextInput id={`g${i}-name`} name={`g${i}_name`} defaultValue={g.name} /></Field>
                <Field label="Priority" htmlFor={`g${i}-tier`}>
                  <select id={`g${i}-tier`} name={`g${i}_tier`} defaultValue={g.tier} className="h-9 rounded-md border bg-background px-2 text-sm md:h-8">
                    <option value={1}>1 (high)</option><option value={2}>2</option><option value={3}>3</option>
                  </select>
                </Field>
              </div>
              <Field label="Job titles" htmlFor={`g${i}-titles`}><TextArea id={`g${i}-titles`} name={`g${i}_titles`} defaultValue={g.titles.join("\n")} className="min-h-28" /></Field>
            </div>
          </details>
        ))}
      </fieldset>
      <SubmitButton className="justify-self-start">Save search profile</SubmitButton>
    </ActionForm>
  );
}
