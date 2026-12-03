import HeroContent from "./HeroContent";
import HeroImage from "./HeroImage";
import { getHomeContent } from "@/lib/site-content";

// A welcome banner: a full-width living room photo with a short headline and
// one button over it. The photo sets the mood, it is not a product shot.
// The wording and the photo can be changed in Admin, Homepage.
export default async function Hero() {
  const { hero } = await getHomeContent();
  return (
    <section className="relative isolate flex min-h-[64svh] items-center overflow-hidden lg:min-h-[calc(100svh-5rem)]">
      <HeroImage src={hero.image} alt={hero.imageAlt} />
      <div className="mx-auto w-full max-w-7xl px-6 py-12 pb-28 sm:py-20">
        <HeroContent headline={hero.headline} paragraph={hero.paragraph} button={hero.button} />
      </div>
    </section>
  );
}
