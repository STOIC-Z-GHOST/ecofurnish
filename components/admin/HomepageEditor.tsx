"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  resetHero,
  resetTestimonials,
  saveHero,
  saveTestimonials,
  uploadHeroImage,
} from "@/app/admin/homepage/actions";
import {
  BUILT_IN as BUILT_IN_LIST,
  HERO_DEFAULTS,
  HERO_LIMITS,
  LONG_DASH,
  LONG_DASH_MESSAGE,
  TESTIMONIAL_LIMITS,
  type HeroContent,
  type HomeTestimonial,
} from "@/lib/site-content-shared";

function Counter({ value, max }: { value: string; max: number }) {
  return (
    <span className={`text-xs ${value.length > max ? "text-destructive" : "text-muted-foreground"}`}>
      {value.length}/{max}
    </span>
  );
}

function Field({ label, value, max, children }: { label: string; value: string; max: number; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label className="text-sm font-medium">{label}</label>
        <Counter value={value} max={max} />
      </div>
      {children}
      {LONG_DASH.test(value) && <p className="text-xs text-destructive">{LONG_DASH_MESSAGE}</p>}
    </div>
  );
}

function HeroEditor({ initial, edited }: { initial: HeroContent; edited: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [headline, setHeadline] = useState(initial.headline);
  const [paragraph, setParagraph] = useState(initial.paragraph);
  const [button, setButton] = useState(initial.button);
  const [image, setImage] = useState(initial.image);
  const [imageAlt, setImageAlt] = useState(edited ? initial.imageAlt : "");
  const [uploading, setUploading] = useState(false);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [canReset, setCanReset] = useState(edited);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setLocalPreview(objectUrl);
    setUploading(true);
    const formData = new FormData();
    formData.set("file", file);
    try {
      const result = await uploadHeroImage(formData);
      if (!result.success) {
        toast.error(result.error);
        setLocalPreview(null);
      } else {
        setImage(result.url);
        setLocalPreview(null);
        toast.success("Photo uploaded. Press Save to show it on the homepage.");
      }
    } catch {
      // A session that expired, an oversized body or a dropped connection throws instead of returning.
      toast.error("Upload failed, please try again.");
      setLocalPreview(null);
    } finally {
      setUploading(false);
      URL.revokeObjectURL(objectUrl);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function save() {
    start(async () => {
      try {
        const result = await saveHero({ headline, paragraph, button, image, imageAlt });
        if (!result.success) toast.error(result.error);
        else {
          toast.success("Hero saved.");
          setCanReset(true);
        }
      } catch {
        toast.error("Couldn't save. Please try again.");
      }
    });
  }

  function reset() {
    if (!window.confirm("Go back to the built-in headline, paragraph, button and photo?")) return;
    start(async () => {
      try {
        const result = await resetHero();
        if (!result.success) {
          toast.error(result.error);
          return;
        }
        setHeadline(HERO_DEFAULTS.headline);
        setParagraph(HERO_DEFAULTS.paragraph);
        setButton(HERO_DEFAULTS.button);
        setImage(HERO_DEFAULTS.image);
        setImageAlt("");
        setCanReset(false);
        toast.success("Hero is back to the built-in wording.");
      } catch {
        toast.error("Couldn't reset. Please try again.");
      }
    });
  }

  const previewSrc = localPreview || image;

  return (
    <section className="space-y-5 rounded-xl border border-border/60 p-5">
      <div>
        <h3 className="text-base font-semibold">Hero banner</h3>
        <p className="text-sm text-muted-foreground">The big photo, headline and button at the top of the homepage.</p>
      </div>

      {/* A rough preview: same dark wash and white text as the real banner. */}
      <div className="relative isolate aspect-[16/9] max-h-72 w-full overflow-hidden rounded-lg bg-muted">
        <Image
          src={previewSrc}
          alt=""
          fill
          unoptimized={!!localPreview}
          sizes="(max-width: 768px) 100vw, 768px"
          className="-z-20 object-cover object-center"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/45 to-black/10 max-md:bg-black/55" />
        <div className="flex h-full max-w-[75%] flex-col justify-center gap-2 p-4 sm:p-6">
          <p className="text-lg font-bold leading-tight text-white sm:text-2xl">{headline || "Headline"}</p>
          <p className="line-clamp-3 text-xs text-white/85 sm:text-sm">{paragraph || "Paragraph"}</p>
          <span className="mt-1 inline-flex h-8 w-fit items-center rounded-md bg-white px-3 text-xs font-medium text-[#1B2A22]">
            {button || "Button"}
          </span>
        </div>
        {uploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} disabled={uploading} />
        <Button type="button" variant="outline" disabled={uploading || pending} onClick={() => fileRef.current?.click()}>
          <ImagePlus className="h-4 w-4" />
          {uploading ? "Uploading…" : "Upload a new photo"}
        </Button>
        {image !== HERO_DEFAULTS.image && (
          <Button type="button" variant="ghost" disabled={uploading || pending} onClick={() => setImage(HERO_DEFAULTS.image)}>
            Use the built-in photo
          </Button>
        )}
        <p className="text-xs text-muted-foreground">
          A wide living-room photo works best (at least 1600 px across). JPEG, PNG or WebP, up to 4MB. The left side sits
          under the text, so keep it calm there.
        </p>
      </div>

      <Field label="Headline" value={headline} max={HERO_LIMITS.headline}>
        <Input value={headline} onChange={(e) => setHeadline(e.target.value)} />
      </Field>
      <Field label="Paragraph" value={paragraph} max={HERO_LIMITS.paragraph}>
        <Textarea rows={3} value={paragraph} onChange={(e) => setParagraph(e.target.value)} />
      </Field>
      <Field label="Button text" value={button} max={HERO_LIMITS.button}>
        <Input value={button} onChange={(e) => setButton(e.target.value)} />
        <p className="text-xs text-muted-foreground">The button always scrolls to the product list.</p>
      </Field>
      <Field label="Photo description (optional, for screen readers)" value={imageAlt} max={HERO_LIMITS.imageAlt}>
        <Input
          value={imageAlt}
          onChange={(e) => setImageAlt(e.target.value)}
          placeholder={image === HERO_DEFAULTS.image ? HERO_DEFAULTS.imageAlt : "Describe the new photo in a few words"}
        />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={pending || uploading}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save hero
        </Button>
        {canReset && (
          <Button variant="outline" onClick={reset} disabled={pending || uploading}>
            <RotateCcw className="h-4 w-4" /> Reset to built-in
          </Button>
        )}
      </div>
    </section>
  );
}

let nextId = 0;
const newId = () => `n${Date.now().toString(36)}${nextId++}`;

function TestimonialsEditor({
  initial,
  edited,
  initialDemoTag,
}: {
  initial: HomeTestimonial[];
  edited: boolean;
  initialDemoTag: boolean;
}) {
  const [items, setItems] = useState<HomeTestimonial[]>(initial);
  const [demoTag, setDemoTag] = useState(initialDemoTag);
  const [pending, start] = useTransition();
  const [canReset, setCanReset] = useState(edited);

  const set = (i: number, patch: Partial<HomeTestimonial>) =>
    setItems((list) => list.map((t, idx) => (idx === i ? { ...t, ...patch } : t)));
  const move = (i: number, by: -1 | 1) =>
    setItems((list) => {
      const j = i + by;
      if (j < 0 || j >= list.length) return list;
      const copy = [...list];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  function save() {
    start(async () => {
      try {
        const result = await saveTestimonials(items, demoTag);
        if (!result.success) toast.error(result.error);
        else {
          toast.success("Reviews saved.");
          setCanReset(true);
        }
      } catch {
        toast.error("Couldn't save. Please try again.");
      }
    });
  }

  function reset(builtIn: HomeTestimonial[]) {
    if (!window.confirm("Go back to the built-in reviews?")) return;
    start(async () => {
      try {
        const result = await resetTestimonials();
        if (!result.success) {
          toast.error(result.error);
          return;
        }
        setItems(builtIn);
        setDemoTag(true);
        setCanReset(false);
        toast.success("Reviews are back to the built-in ones.");
      } catch {
        toast.error("Couldn't reset. Please try again.");
      }
    });
  }

  return (
    <section className="space-y-5 rounded-xl border border-border/60 p-5">
      <div>
        <h3 className="text-base font-semibold">Customer reviews</h3>
        <p className="text-sm text-muted-foreground">
          Up to {TESTIMONIAL_LIMITS.max}. With no reviews the section is hidden. The whole section can also be switched
          off in Settings.
        </p>
      </div>

      <div className="space-y-4">
        {items.map((t, i) => (
          <div key={t.id} className="space-y-3 rounded-lg border border-border/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-muted-foreground">Review {i + 1}</span>
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="icon" aria-label="Move up" disabled={i === 0 || pending} onClick={() => move(i, -1)}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Move down" disabled={i === items.length - 1 || pending} onClick={() => move(i, 1)}>
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Remove this review" disabled={pending} onClick={() => setItems((l) => l.filter((_, idx) => idx !== i))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" value={t.name} max={TESTIMONIAL_LIMITS.name}>
                <Input value={t.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Abebe M." />
              </Field>
              <Field label="Line under the name" value={t.role} max={TESTIMONIAL_LIMITS.role}>
                <Input value={t.role} onChange={(e) => set(i, { role: e.target.value })} placeholder="Home owner, Gerji" />
              </Field>
            </div>
            <Field label="Comment" value={t.comment} max={TESTIMONIAL_LIMITS.comment}>
              <Textarea rows={3} value={t.comment} onChange={(e) => set(i, { comment: e.target.value })} />
            </Field>
          </div>
        ))}
        {items.length === 0 && <p className="text-sm text-muted-foreground">No reviews. The section will not show on the homepage.</p>}
      </div>

      <Button
        type="button"
        variant="outline"
        disabled={items.length >= TESTIMONIAL_LIMITS.max || pending}
        onClick={() => setItems((l) => [...l, { id: newId(), name: "", role: "", comment: "" }])}
      >
        <Plus className="h-4 w-4" /> Add a review
      </Button>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={demoTag} onChange={(e) => setDemoTag(e.target.checked)} />
        <span>
          Show the small &quot;Sample data&quot; tag next to the heading. Leave this on while the reviews are samples you
          wrote. Turn it off only for reviews from real customers who agreed to be quoted.
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        <Button onClick={save} disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save reviews
        </Button>
        {canReset && (
          <Button variant="outline" disabled={pending} onClick={() => reset(BUILT_IN_LIST)}>
            <RotateCcw className="h-4 w-4" /> Reset to built-in
          </Button>
        )}
      </div>
    </section>
  );
}


export default function HomepageEditor({
  hero,
  heroEdited,
  testimonials,
  testimonialsEdited,
  demoTag,
}: {
  hero: HeroContent;
  heroEdited: boolean;
  testimonials: HomeTestimonial[];
  testimonialsEdited: boolean;
  demoTag: boolean;
}) {
  return (
    <div className="max-w-3xl space-y-8">
      <HeroEditor initial={hero} edited={heroEdited} />
      <TestimonialsEditor initial={testimonials} edited={testimonialsEdited} initialDemoTag={demoTag} />
    </div>
  );
}
