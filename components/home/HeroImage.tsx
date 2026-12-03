import Image from "next/image";

// Text sits on the left, so the dark gradient is strongest there. On a
// phone the whole picture gets an even darker wash so the words stay
// readable whichever part of the photo is showing.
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
        className="absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/45 to-black/10 max-md:bg-black/55"
      />
    </>
  );
}
