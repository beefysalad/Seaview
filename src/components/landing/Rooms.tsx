import Image from "next/image";

const rooms = [
  { name: "Standard", price: 120, image: "/assets/room2.jpg", alt: "Standard room with a balcony and a view over the bay", text: "A calm queen room with a garden outlook and a deep soaking tub." },
  { name: "Deluxe", price: 165, image: "/assets/room3.webp", alt: "Deluxe room with sliding glass doors opening to a balcony above the water", text: "King bed, a writing desk and a partial view of the bay." },
  { name: "Sea-View Suite", price: 240, image: "/assets/room1.jpeg", alt: "Sea-view suite with a king bed and an open wall to the sea", text: "A corner suite with a private terrace facing the water. Family rooms sleep four." },
];

export function Rooms() {
  return <section id="rooms" aria-labelledby="rooms-title" className="flex scroll-mt-6 flex-col gap-12 pb-6 pt-20 lg:pt-24">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h2 id="rooms-title" className="text-4xl font-semibold tracking-[-0.02em] sm:text-5xl">Rooms &amp; suites</h2>
      <p className="max-w-[400px] text-base leading-relaxed text-muted-foreground">Three sample room types, from a quiet standard room to a suite with its own terrace.</p>
    </div>
    <div className="grid gap-7 md:grid-cols-3">
      {rooms.map((room) => <article key={room.name} className="flex flex-col gap-4">
        <div className="relative h-72 overflow-hidden rounded-[20px] bg-muted sm:h-80">
          <Image src={room.image} alt={room.alt} fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover" /></div>
        <div className="flex items-baseline justify-between gap-3"><h3 className="text-2xl font-semibold tracking-tight">{room.name}</h3>
          <p className="text-[15px] text-muted-foreground"><span className="font-semibold text-foreground">${room.price}</span> / night</p></div>
        <p className="text-[15px] leading-relaxed text-muted-foreground">{room.text}</p>
      </article>)}
    </div>
  </section>;
}
