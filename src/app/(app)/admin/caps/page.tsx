import { revalidatePath } from "next/cache";
import { ChevronDown } from "lucide-react";
import { db } from "@/db/client";
import { BackLink } from "@/components/back-link";
import { ResultForm } from "@/components/result-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getCutoff, listStartingCaps, saveStartingCaps, setCutoff } from "@/features/caps";
import { listPlayers, type PlayerRow } from "@/features/players";
import { requireAdmin } from "@/lib/auth/session";

const byName = (a: PlayerRow, b: PlayerRow) => a.name.localeCompare(b.name);

export default async function AdminCapsPage() {
  await requireAdmin();
  const [cutoff, starting, players] = await Promise.all([getCutoff(db), listStartingCaps(db), listPlayers(db)]);

  async function saveCutoff(formData: FormData) {
    "use server";
    const result = await setCutoff(db, await requireAdmin(), String(formData.get("cutoff") ?? ""));
    if (result.ok) revalidatePath("/", "layout");
    return result;
  }

  async function saveCaps(formData: FormData) {
    "use server";
    const typed = Object.fromEntries(
      [...formData].flatMap(([key, value]) => (key.startsWith("caps:") ? [[key.slice(5), String(value)]] : [])),
    );
    const result = await saveStartingCaps(db, await requireAdmin(), typed);
    if (result.ok) revalidatePath("/", "layout");
    return result;
  }

  const row = (p: PlayerRow) => (
    <div key={p.id} className="flex items-center justify-between gap-3 py-1.5">
      <Label htmlFor={`caps-${p.id}`} className="font-normal">
        {p.name}
      </Label>
      <Input
        key={starting.get(p.id) ?? ""}
        id={`caps-${p.id}`}
        name={`caps:${p.id}`}
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={3}
        defaultValue={starting.get(p.id) ?? ""}
        className="w-20 text-right"
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <BackLink href="/admin">Admin</BackLink>
        <h2 className="font-heading text-[40px] leading-none tracking-tight">1st XV caps</h2>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cut-off date</CardTitle>
        </CardHeader>
        <CardContent>
          <ResultForm action={saveCutoff} resetOnSuccess={false} successMessage="Cut-off date saved" className="flex flex-col gap-2">
            <Label htmlFor="cutoff">Games after this date are counted for you</Label>
            <Input key={cutoff} id="cutoff" name="cutoff" type="date" required defaultValue={cutoff ?? ""} />
            <p className="text-xs text-muted-foreground">Moving this changes everyone&rsquo;s caps.</p>
            <SubmitButton variant="outline" className="self-start">
              Save date
            </SubmitButton>
          </ResultForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Caps up to the cut-off</CardTitle>
        </CardHeader>
        <CardContent>
          <ResultForm action={saveCaps} resetOnSuccess={false} successMessage="Caps saved" className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">Each player&rsquo;s 1st XV caps up to the cut-off date. Leave it blank for none.</p>
            <div className="flex flex-col divide-y divide-border">{[...players.playing].sort(byName).map(row)}</div>
            {players.notPlaying.length > 0 && (
              <Collapsible>
                <CollapsibleTrigger className="group flex w-full items-center justify-between text-sm font-medium">
                  Not playing ({players.notPlaying.length})
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent keepMounted className="mt-2 flex flex-col divide-y divide-border">
                  {[...players.notPlaying].sort(byName).map(row)}
                </CollapsibleContent>
              </Collapsible>
            )}
            <SubmitButton className="self-start">Save caps</SubmitButton>
          </ResultForm>
        </CardContent>
      </Card>
    </div>
  );
}
