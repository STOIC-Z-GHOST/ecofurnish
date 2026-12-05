import Image from "next/image";

// Text sits on the left, so on a wide screen the dark gradient is strongest
// there. On a phone the text fills the width, so the wash runs top to bottom
// instead, and it is kept light: a flat 55% black on top of the side gradient
// used to make phones about five times darker than desktop.
// The photo is either bundled with the site (/images/...) or uploaded to the
// shop's Vercel Blob storage from Admin, Homepage. Both go through next/image.
export default function HeroImage({ src, alt }: { src: string; alt: string }) {
  return (
    <>
      <Image
        src={src}
        alt={alt}
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/45 to-black/10 max-md:bg-gradient-to-b max-md:from-black/60 max-md:via-black/50 max-md:to-black/30"
      />
    </>
  );
}
