"use client";

import { useRef, useState } from "react";
import { Download, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CSV_TEMPLATE, parseCsv, toImportRows, type ImportRow } from "@/lib/product-csv";
import { exportProductsCsv, importProductBatch, type RowResult } from "@/app/admin/import/actions";

const BATCH = 4;

function download(name: string, text: string) {
  // The BOM makes Excel read accented/Amharic text correctly.
  const blob = new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ProductImporter() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [results, setResults] = useState<RowResult[] | null>(null);

  function read(source: string) {
    setResults(null);
    if (!source.trim()) {
      setRows(null);
      setProblems([]);
      return;
    }
    const parsed = toImportRows(parseCsv(source));
    setRows(parsed.rows);
    setProblems(parsed.problems);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    const content = await file.text();
    setText(content);
    read(content);
  }

  async function runImport() {
    if (!rows) return;
    const good = rows.filter((r) => r.errors.length === 0);
    setRunning(true);
    setDone(0);
    const all: RowResult[] = rows
      .filter((r) => r.errors.length > 0)
      .map((r) => ({ line: r.line, name: r.name || "(no name)", status: "error", message: r.errors.join("; ") }));
    try {
      for (let i = 0; i < good.length; i += BATCH) {
        const batch = good.slice(i, i + BATCH);
        const out = await importProductBatch(batch, updateExisting);
        all.push(...out);
        setDone(Math.min(i + BATCH, good.length));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The import stopped. Check the results below.");
    }
    all.sort((a, b) => a.line - b.line);
    setResults(all);
    setRunning(false);
    const created = all.filter((r) => r.status === "created").length;
    const updated = all.filter((r) => r.status === "updated").length;
    toast.success(`Import finished: ${created} created, ${updated} updated, ${all.length - created - updated} not imported.`);
  }

  const okCount = rows?.filter((r) => r.errors.length === 0).length ?? 0;
  const badCount = (rows?.length ?? 0) - okCount;

  return (
    <div className="max-w-4xl space-y-8">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">1. Get a file</h3>
        <p className="text-sm text-muted-foreground">
          One product per line. The columns are <code>name, description, price, stock, category, rooms,
          plastic_weight_kg, featured, discount_percent, discount_reason, image, extra_images</code>. Use{" "}
          <code>|</code> between several rooms or extra photos. In the <strong>image</strong> columns put a web
          link (https://...) or the file name of a photo that is in <code>public/images/products/</code>, like{" "}
          <code>oak-table.jpg</code>. Web links are copied onto the shop&apos;s own photo storage.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => download("products-template.csv", CSV_TEMPLATE)}>
            <Download className="h-4 w-4" /> Download template
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                download("products.csv", await exportProductsCsv());
              } catch {
                toast.error("Could not export the products.");
              }
            }}
          >
            <Download className="h-4 w-4" /> Download my current products
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">2. Choose or paste it</h3>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.txt,text/csv"
          className="hidden"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <Button variant="outline" onClick={() => fileRef.current?.click()}>
          <FileUp className="h-4 w-4" /> Choose a CSV file
        </Button>
        <Textarea
          rows={6}
          value={text}
          placeholder="…or paste the CSV text here"
          onChange={(e) => {
            setText(e.target.value);
            read(e.target.value);
          }}
          className="font-mono text-xs"
        />
      </section>

      {rows && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">3. Check it</h3>
          {problems.map((p) => (
            <p key={p} className="text-sm text-amber-700 dark:text-amber-400">{p}</p>
          ))}
          <p className="text-sm">
            <strong>{okCount}</strong> ready to import
            {badCount > 0 && <>, <strong className="text-destructive">{badCount}</strong> with problems (these are skipped)</>}.
          </p>
          <div className="max-h-96 overflow-auto rounded-lg border border-border/60">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
                <tr>
                  <th className="p-2">Line</th>
                  <th className="p-2">Name</th>
                  <th className="p-2">Price</th>
                  <th className="p-2">Stock</th>
                  <th className="p-2">Category</th>
                  <th className="p-2">Photo</th>
                  <th className="p-2">Check</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className="border-t border-border/60">
                    <td className="p-2 text-muted-foreground">{r.line}</td>
                    <td className="p-2 font-medium">{r.name || "-"}</td>
                    <td className="p-2">{r.price ?? ""}</td>
                    <td className="p-2">{r.stock ?? ""}</td>
                    <td className="p-2">{r.category ?? ""}</td>
                    <td className="max-w-40 truncate p-2 text-muted-foreground" title={r.image}>{r.image ?? ""}</td>
                    <td className="p-2">
                      {r.errors.length === 0 ? (
                        <span className="text-emerald-700 dark:text-emerald-400">OK</span>
                      ) : (
                        <span className="text-destructive">{r.errors.join("; ")}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} />
            <span>
              Update products that already exist (matched by name). Empty cells leave that detail as it is, and a
              product&apos;s colors/sizes are never touched.
            </span>
          </label>

          <Button onClick={runImport} disabled={running || okCount === 0}>
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Importing {done} of {okCount}…
              </>
            ) : (
              `Import ${okCount} product${okCount === 1 ? "" : "s"}`
            )}
          </Button>
          {running && <p className="text-xs text-muted-foreground">Copying photos from web links can take a moment. Keep this page open.</p>}
        </section>
      )}

      {results && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Results</h3>
          <div className="max-h-96 overflow-auto rounded-lg border border-border/60">
            <table className="w-full text-sm">
              <tbody>
                {results.map((r, i) => (
                  <tr key={`${r.line}-${i}`} className="border-t border-border/60 first:border-t-0">
                    <td className="p-2 text-muted-foreground">Line {r.line}</td>
                    <td className="p-2 font-medium">{r.name}</td>
                    <td className={`p-2 ${r.status === "error" ? "text-destructive" : "text-emerald-700 dark:text-emerald-400"}`}>
                      {r.status === "error" ? "Not imported: " : ""}
                      {r.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
