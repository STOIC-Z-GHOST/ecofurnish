import { getHomeContent } from "@/lib/site-content";
import SectionHeading from "./SectionHeading";
import TestimonialCard from "./TestimonialCard";

// The reviews come from Admin, Homepage (or the built-in sample ones in
// data/testimonials.ts). With none, the whole section is left out.
export default async function Testimonials() {
  const { testimonials, testimonialsDemoTag } = await getHomeContent();
  if (testimonials.length === 0) return null;

  return (
    <section className="bg-muted py-12 sm:py-20">
      <div className="container mx-auto max-w-7xl px-4">
        <SectionHeading title="What customers say" badge={testimonialsDemoTag ? "Sample data" : undefined} />

        <div className="grid gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3 lg:gap-8">
          {testimonials.map((testimonial) => (
            <TestimonialCard
              key={testimonial.id}
              name={testimonial.name}
              role={testimonial.role}
              comment={testimonial.comment}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
