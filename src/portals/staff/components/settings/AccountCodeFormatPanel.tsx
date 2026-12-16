import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert";
import { Lock } from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import {
  getCodeFormatSettings,
  loadCodeFormatSettings,
  saveCodeFormatSettings,
  type CodeFormatSettings,
} from "@/portals/staff/context/AccountsContext";
import { getChartEmptinessReport } from "@/shared/services/accounts";

export default function AccountCodeFormatPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const [settings, setSettings] = useState<CodeFormatSettings>(() => getCodeFormatSettings());
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  /**
   * The format decides how COA Seeding builds every permanent account code, so
   * once the chart holds any account it must not be changed — re-basing it would
   * leave existing codes describing a layout the app no longer generates.
   */
  const [locked, setLocked] = useState(false);

  // The format is stored organisation-wide, so read the authoritative value
  // rather than trusting whatever this browser had cached.
  useEffect(() => {
    let active = true;
    Promise.all([
      loadCodeFormatSettings(),
      getChartEmptinessReport().catch(() => null),
    ])
      .then(([fmt, report]) => {
        if (!active) return;
        setSettings(fmt);
        if (report) setLocked(!report.isEmpty);
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const totalDigits = settings.categoryDigits + settings.subcategoryDigits + settings.accountDigits;

  const exampleCat = "1".padStart(settings.categoryDigits, "0");
  const exampleSub = "1".padStart(settings.subcategoryDigits, "0");
  const exampleAcct = "1".padStart(settings.accountDigits, "0");

  const handleSave = async () => {
    if (locked) return;
    if (settings.categoryDigits < 1 || settings.categoryDigits > 2) return;
    if (settings.subcategoryDigits < 1 || settings.subcategoryDigits > 2) return;
    if (settings.accountDigits < 2 || settings.accountDigits > 6) return;
    setSaving(true);
    try {
      await saveCodeFormatSettings(settings);
      toast({ title: "Saved", description: `Account codes will now use ${totalDigits} digits.` });
      setLocked(true);
    } catch (e: any) {
      toast({
        title: "Could not save format",
        description: e?.message ?? String(e),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const Body = (
    <div className="space-y-6">
        {locked && (
          <Alert>
            <Lock className="h-4 w-4" />
            <AlertTitle>Format locked</AlertTitle>
            <AlertDescription className="text-xs">
              The chart of accounts has been seeded, so its codes are fixed at{" "}
              <span className="font-mono">
                {settings.categoryDigits}·{settings.subcategoryDigits}·{settings.accountDigits}
              </span>
              . Existing accounts are never re-numbered, so this cannot be changed.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-3 max-w-lg">
          <div className="space-y-2">
            <Label>Category Digits</Label>
            <Input
              type="number"
              min={1}
              max={2}
              disabled={locked}
              value={settings.categoryDigits}
              onChange={(e) => setSettings((p) => ({ ...p, categoryDigits: Math.min(2, Math.max(1, Number(e.target.value) || 1)) }))}
            />
            <p className="text-xs text-muted-foreground">1–2 digits</p>
          </div>
          <div className="space-y-2">
            <Label>Subcategory Digits</Label>
            <Input
              type="number"
              min={1}
              max={2}
              disabled={locked}
              value={settings.subcategoryDigits}
              onChange={(e) => setSettings((p) => ({ ...p, subcategoryDigits: Math.min(2, Math.max(1, Number(e.target.value) || 1)) }))}
            />
            <p className="text-xs text-muted-foreground">1–2 digits</p>
          </div>
          <div className="space-y-2">
            <Label>Account Digits</Label>
            <Input
              type="number"
              min={2}
              max={6}
              disabled={locked}
              value={settings.accountDigits}
              onChange={(e) => setSettings((p) => ({ ...p, accountDigits: Math.min(6, Math.max(2, Number(e.target.value) || 4)) }))}
            />
            <p className="text-xs text-muted-foreground">2–6 digits</p>
          </div>
        </div>

        <div className="flex items-center gap-3 p-4 bg-muted/50 border rounded-lg max-w-lg">
          <div className="flex-1">
            <p className="text-sm font-medium">Code Preview</p>
            <p className="text-xs text-muted-foreground mt-1">
              Total: <Badge variant="outline">{totalDigits} digits</Badge>
            </p>
          </div>
          <div className="font-mono text-lg tracking-wider">
            <span className="text-primary">{exampleCat}</span>
            <span className="text-muted-foreground mx-0.5">·</span>
            <span className="text-primary">{exampleSub}</span>
            <span className="text-muted-foreground mx-0.5">·</span>
            <span className="text-primary">{exampleAcct}</span>
          </div>
        </div>

        <p className="text-xs text-amber-600 dark:text-amber-400 max-w-lg">
          ⚠ Changing the format does not re-number existing accounts — which is why it
          locks once the chart has been seeded.
        </p>

        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={saving || loading || locked}>
            {saving ? "Saving…" : "Save Format"}
          </Button>
        </div>
    </div>
  );

  if (embedded) return Body;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Account Code Format</CardTitle>
      </CardHeader>
      <CardContent>{Body}</CardContent>
    </Card>
  );
}
