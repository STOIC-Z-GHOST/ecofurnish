import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { Unbounded } from "next/font/google";
import { getSiteSettings } from "@/lib/site-settings";
import styles from "./case-study.module.css";

// The heading font for this page only. Loading it here, not in the root
// layout, means no other page pays for it.
const display = Unbounded({ subsets: ["latin"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: "How it's made",
  description:
    "The making of EcoFurnish: how payment, stock and product photos were built, and what went wrong on the way.",
};

interface CaseFile {
  number: string;
  title: string;
  problem: string;
  decision: string;
  mistake: string;
  result: { figure: string; text: string; note: string };
}

// Every number below comes from a test or from a setting in the code, and the
// note under it says which. Nothing here is a count of customers or sales.
const FILES: CaseFile[] = [
  {
    number: "01",
    title: "Confirming a payment",
    problem:
      "After paying, Chapa sends the buyer's browser back to the shop. The shop has to decide whether that return means the money arrived. A wrong answer means taking furniture out of stock for a payment that never happened.",
    decision:
      "An order is marked paid only after my server asks Chapa about that payment itself. It also checks that the amount and the currency match the order, and that Chapa's own call to the shop carries a valid signature. I chose this because the browser coming back proves nothing: it can be closed early, or reached by typing the address.",
    mistake:
      "Chapa's call and the browser's return arrive almost together, and I let both run the whole confirmation. One order took stock twice and sent the email twice. The fix is a single database update that changes the order from unpaid to paid only if it is still unpaid. Whichever call actually changes the row carries on, and the others stop.",
    result: {
      figure: "4 \u2192 2",
      text: "Chairs taken from stock for an order of 2 chairs, when both calls land together. The old logic took 4 and sent 2 emails. The current code takes 2 and sends 1. With 20 calls at once it was 40 chairs and 20 emails before, and 2 and 1 now.",
      note: "Measured in a local test: a local Postgres database and pretend Chapa replies. The old behaviour is the current code with the one-winner update taken out. It did not run against live Chapa or real customers.",
    },
  },
  {
    number: "02",
    title: "The last chair in stock",
    problem:
      "Two people can pay for the last chair in the same second. The shop can sell it once, and both of them have already paid.",
    decision:
      "When the shop runs on real stock, the chair is taken by one database statement that subtracts only if enough is left, so the database picks the winner. The other buyer is emailed and chooses: a refund, waiting for the restock at the price they paid, or store credit. They are never left holding a sale for something that no longer exists.",
    mistake:
      "The first version read the stock, checked it, then wrote the new number back. Two buyers could both read 1, both pass the check, and both be sold the same chair.",
    result: {
      figure: "1 of 20",
      text: "Buyers served when 20 people go for the last chair at once. The current code serves 1 and leaves the stock at 0. The read, check, write version served all 20.",
      note: "Measured in a local test on a local Postgres database. The old version was rebuilt for the test, not run on the live shop.",
    },
  },
  {
    number: "03",
    title: "Product photos from the admin",
    problem:
      "The owner has to add and swap product photos from the admin panel, without touching the code or redeploying.",
    decision:
      "Photos are uploaded to Vercel Blob as public files, up to 4MB each, and shown through Next's image resizer, so a phone is sent a small copy and not the full file.",
    mistake:
      "Uploads sat on \"Uploading\" with no error, and there were two causes. The storage had been created as Private while my code uploads public files. And Next.js refuses request bodies over 1MB by default, before my code runs, so larger photos failed silently too. The store was recreated as Public, the limit was raised to 5MB, and the upload form now shows an error whenever a request fails.",
    result: {
      figure: "1MB \u2192 4MB",
      text: "The largest photo the admin accepts. A failed upload now says so, where before it just kept spinning.",
      note: "Both limits are settings in the code: Next.js's default body size and the app's own 4MB check. Not a speed measurement.",
    },
  },
];

const BORROWED = [
  {
    from: "Amazon",
    items: [
      "The shop list on a phone is one column of cards, picture on the left and details on the right, like Amazon's search results. A furniture name is long, and a two-column grid cuts it off. From tablet size up it turns back into a normal grid.",
      "A rating line under the product name, written like 4.5 \u2605 (12). A product with no reviews shows nothing, so there is no empty row.",
      "Section headings that are one big link with an arrow at the far end, the way Amazon does its \"see more\" headings.",
      "The chat assistant shows three tap-to-ask questions until the first message is sent, like the suggested questions in Amazon's assistant. A tap goes through exactly the same path as a typed question.",
    ],
  },
  {
    from: "Bitget",
    items: [
      "On a phone the chat button can be dragged anywhere and settles against the nearest edge when you let go, like the assistant bubble in the Bitget app. Drag it a little past the edge and it tucks half off the screen, out of the way of what you are reading. Tap it to bring it back and open the chat. On a desktop it stays in the corner.",
    ],
  },
];

const STACK = [
  { name: "Next.js 16 and React 19", note: "The pages, and the server code that takes payment" },
  { name: "Neon Postgres and Drizzle", note: "Products, orders, reviews, referrals, delivery records" },
  { name: "Better Auth", note: "Sign in with email, Google or Microsoft" },
  { name: "Chapa", note: "Takes payment in Ethiopia" },
  { name: "Vercel Blob", note: "Stores the product photos" },
  { name: "Leaflet", note: "The live delivery map" },
];

function Row({
  label,
  tone,
  first,
  children,
}: {
  label: string;
  tone: "wood" | "woodDark" | "plastic";
  first?: boolean;
  children: React.ReactNode;
}) {
  const toneClass = tone === "plastic" ? styles.panel : styles[tone];
  return (
    <div
      className={`relative grid gap-3 px-5 py-6 sm:grid-cols-[9.5rem_1fr] sm:gap-8 sm:px-8 ${toneClass} ${first ? "" : styles.seam}`}
    >
      {tone === "plastic" && (
        <span aria-hidden="true" className={`${styles.plastic} absolute inset-y-0 left-0 w-3 sm:w-4`} />
      )}
      <h3 className="self-start">
        <span className={styles.stamp}>{label}</span>
      </h3>
      <div>{children}</div>
    </div>
  );
}

export default async function HowItsMadePage() {
  // Switched off in Admin > Settings: behave as if the page does not exist.
  const settings = await getSiteSettings();
  if (!settings.howItsMade) notFound();

  return (
    <div className={`${display.variable} ${styles.sheet}`}>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:py-20">
        <header className="border-[3px] border-[#0f1311]">
          <div className={`${styles.plastic} flex h-24 items-end px-6 pb-4 sm:h-28 sm:px-10`}>
            <span className={`${styles.stamp} ${styles.stampOnPlastic}`}>Conceptual shop, built in 3 months</span>
          </div>
          <div className={`${styles.panel} px-6 py-8 sm:px-10 sm:py-10`}>
            <h1 className={`${styles.display} text-[clamp(1.8rem,5.4vw,3.2rem)] font-bold text-[#f4f1ea]`}>
              The making of EcoFurnish
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-[#d6d3c9] sm:text-lg sm:leading-8">
              A furniture shop for Addis Ababa. Below are the three jobs that took me the most thought, and
              what went wrong inside each of them.
            </p>
          </div>
        </header>

        <section className="mt-14">
          <h2 className={`${styles.display} text-2xl font-bold sm:text-3xl`}>One order, start to finish</h2>
          <div className={`${styles.rule} mt-6 space-y-5 pl-5 text-base leading-8 sm:pl-7 sm:text-lg sm:leading-9`}>
            <p>
              When a customer pays, Chapa sends their browser back to my shop. I do not treat that as proof.
              The customer can close the tab before it happens, or type the address by hand. So my server asks
              Chapa directly whether the money arrived, and checks the amount and the currency against the
              order before anything leaves the stock.
            </p>
            <p>
              That was the right call, and it still went wrong. Chapa also contacts my server on its own, at
              almost the same moment the browser comes back, and both of them ran the whole routine. In a test
              I rebuilt, an order for two chairs took four chairs out of stock and sent two emails. Now one
              database update decides which of the two carries on, and the other stops.
            </p>
            <p>
              Delivery got the same question: who do I believe? The driver opens a link made for one delivery.
              The buyer gets a six digit PIN by email and gives it to the driver in person. Whatever the driver
              reports waits until a dispatcher approves it. And the site gives no delivery times until the
              owner types some in, so it never promises a time nobody agreed to.
            </p>
          </div>
        </section>

        <section className="mt-14">
          <h2 className={`${styles.display} text-2xl font-bold sm:text-3xl`}>The day nothing changed</h2>
          <div className={`${styles.rule} mt-6 space-y-5 pl-5 text-base leading-8 sm:pl-7 sm:text-lg sm:leading-9`}>
            <p>
              Not every mistake in this project was clever. One of them had me staring at code with nothing
              wrong in it. I would change something, push it, refresh the site, and see exactly what I saw
              before. So I did what you do: I went through the code looking for forgotten parts and errors.
              Then I went through it again, as if the bug would be shy the first time.
            </p>
            <p>
              The code was fine. The website was just watching a different branch. I had left my backup branch
              connected and never pointed the site back at main, so the site kept showing the old version,
              calmly and perfectly, like a shop assistant who never heard the prices had changed. My new work
              was going to a branch the site was not looking at.
            </p>
            <p>
              The fix was a setting, not a line of code. Good news: nothing was wrong with my code. Bad news: I
              had spent the whole time proving it. Now when a change does not show up, the first thing I check
              is which branch the site is deploying from, before I open a single file.
            </p>
          </div>
        </section>

        {FILES.map((file) => (
          <article key={file.number} className="mt-16">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className={styles.stamp}>File {file.number}</span>
              <h2 className={`${styles.display} text-xl font-bold sm:text-2xl`}>{file.title}</h2>
            </div>

            <div className="mt-5 border-[3px] border-[#0f1311]">
              <Row label="The problem" tone="wood" first>
                <p className="text-base leading-7">{file.problem}</p>
              </Row>
              <Row label="What I decided" tone="wood">
                <p className="text-base leading-7">{file.decision}</p>
              </Row>
              <Row label="What went wrong" tone="woodDark">
                <p className="text-base leading-7">{file.mistake}</p>
              </Row>
              <Row label="The result" tone="plastic">
                <p className={`${styles.bigNumber} text-[clamp(2rem,7vw,3.2rem)]`}>{file.result.figure}</p>
                <p className="mt-4 text-base leading-7">{file.result.text}</p>
                <p className="mt-4 text-sm leading-6 text-[#bdbab0]">{file.result.note}</p>
              </Row>
            </div>
          </article>
        ))}

        <section className="mt-16">
          <h2 className={`${styles.display} text-xl font-bold sm:text-2xl`}>Where I borrowed from</h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#d6d3c9]">
            Some parts of the shop follow patterns from two apps I looked at, Amazon and Bitget. These are the
            parts, and what each one is for.
          </p>
          <div className="mt-6 space-y-6">
            {BORROWED.map((source) => (
              <div key={source.from} className="border-2 border-[#efece4]/25">
                <div className={`${styles.panel} px-5 pt-5 sm:px-8`}>
                  <span className={styles.stamp}>{source.from}</span>
                </div>
                <ul className={`${styles.panel} space-y-4 px-5 pb-6 pt-4 sm:px-8`}>
                  {source.items.map((item) => (
                    <li key={item} className={`${styles.rule} pl-4 text-base leading-7`}>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h2 className={`${styles.display} text-xl font-bold sm:text-2xl`}>What it runs on</h2>
          <ul className="mt-5 border-2 border-[#efece4]/25">
            {STACK.map((item, i) => (
              <li
                key={item.name}
                className={`flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-baseline sm:justify-between ${
                  i === 0 ? "" : "border-t-2 border-[#efece4]/25"
                }`}
              >
                <span className="font-semibold">{item.name}</span>
                <span className="text-sm text-[#bdbab0]">{item.note}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-12 text-sm leading-6 text-[#bdbab0]">
          For anyone who wants to see how the shop was put together.{" "}
          {settings.aboutMaker && (
            <>
              <Link href="/about-the-maker" className="font-medium text-[#f0845a] underline underline-offset-4">
                About the maker
              </Link>
              {" or "}
            </>
          )}
          <Link href="/" className="font-medium text-[#f0845a] underline underline-offset-4">
            back to the store
          </Link>
        </p>
      </div>
    </div>
  );
}
