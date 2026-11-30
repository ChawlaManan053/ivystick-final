import createGlobe, { type Arc, type Globe, type Marker } from "cobe";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { FaCheckCircle, FaPlaneDeparture } from "react-icons/fa";
import { UNIVERSITIES } from "@/lib/site-data";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

type Place = { city: string; country: string; lat: number; lng: number };

const LOCATIONS: Record<string, Place> = {
  Harvard: { city: "Cambridge", country: "United States", lat: 42.3744, lng: -71.1169 },
  MIT: { city: "Cambridge", country: "United States", lat: 42.3601, lng: -71.0942 },
  Stanford: { city: "Stanford", country: "United States", lat: 37.4275, lng: -122.1697 },
  Oxford: { city: "Oxford", country: "United Kingdom", lat: 51.7548, lng: -1.2544 },
  Cambridge: { city: "Cambridge", country: "United Kingdom", lat: 52.2043, lng: 0.1149 },
  Yale: { city: "New Haven", country: "United States", lat: 41.3163, lng: -72.9223 },
  Princeton: { city: "Princeton", country: "United States", lat: 40.3573, lng: -74.6672 },
  Cornell: { city: "Ithaca", country: "United States", lat: 42.4534, lng: -76.4735 },
  Brown: { city: "Providence", country: "United States", lat: 41.8268, lng: -71.4025 },
  Caltech: { city: "Pasadena", country: "United States", lat: 34.1377, lng: -118.1253 },
  Columbia: { city: "New York", country: "United States", lat: 40.8075, lng: -73.9626 },
  "Univ. of Chicago": { city: "Chicago", country: "United States", lat: 41.7886, lng: -87.5987 },
  Duke: { city: "Durham", country: "United States", lat: 36.0014, lng: -78.9382 },
  "Johns Hopkins": { city: "Baltimore", country: "United States", lat: 39.3299, lng: -76.6205 },
  "Carnegie Mellon": { city: "Pittsburgh", country: "United States", lat: 40.4433, lng: -79.9436 },
  "Univ. of Michigan": { city: "Ann Arbor", country: "United States", lat: 42.278, lng: -83.7382 },
  "Georgia Tech": { city: "Atlanta", country: "United States", lat: 33.7756, lng: -84.3963 },
  "Imperial College": { city: "London", country: "United Kingdom", lat: 51.4988, lng: -0.1749 },
  "Univ. of Toronto": { city: "Toronto", country: "Canada", lat: 43.6629, lng: -79.3957 },
  "NUS Singapore": { city: "Singapore", country: "Singapore", lat: 1.2966, lng: 103.7764 },
  "ETH Zurich": { city: "Zurich", country: "Switzerland", lat: 47.3769, lng: 8.5417 },
};

const DESTINATIONS = UNIVERSITIES.flatMap((u) => {
  const place = LOCATIONS[u.name];
  return place ? [{ ...u, ...place }] : [];
});

type Destination = (typeof DESTINATIONS)[number];

/** Where every study route departs from. */
const ORIGIN: [number, number] = [28.6139, 77.209];

const GOLD: [number, number, number] = [0.9, 0.74, 0.28];
const GOLD_SOFT: [number, number, number] = [1, 0.9, 0.6];
const ORIGIN_COLOR: [number, number, number] = [0.78, 0.96, 0.86];

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Rotation that brings a lat/lng point to the centre of the globe. */
function anglesFor(lat: number, lng: number) {
  return {
    phi: Math.PI - ((lng * Math.PI) / 180 - Math.PI / 2),
    theta: clamp(((lat * Math.PI) / 180) * 0.8, -0.4, 0.8),
  };
}

function sceneFor(selected: Destination): { markers: Marker[]; arcs: Arc[] } {
  const markers: Marker[] = DESTINATIONS.map((d) => ({
    location: [d.lat, d.lng],
    size: d.name === selected.name ? 0.09 : 0.035,
    color: d.name === selected.name ? GOLD_SOFT : GOLD,
  }));
  markers.push({ location: ORIGIN, size: 0.05, color: ORIGIN_COLOR });
  return {
    markers,
    arcs: [{ from: ORIGIN, to: [selected.lat, selected.lng], color: GOLD_SOFT }],
  };
}

function GlobeCanvas({ selected }: { selected: Destination }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const globeRef = useRef<Globe | null>(null);
  const selectedRef = useRef(selected);
  const [unsupported, setUnsupported] = useState(false);
  const motionState = useRef({
    phi: 0,
    theta: 0.3,
    focusing: true,
    dragging: false,
    lastX: 0,
    idleSince: 0,
    visible: true,
  });

  // Keep the camera pointed at the newly chosen university and refresh pins/route.
  useEffect(() => {
    selectedRef.current = selected;
    motionState.current.focusing = true;
    globeRef.current?.update(sceneFor(selected));
  }, [selected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = () => Math.max(canvas.offsetWidth, 280) * dpr;

    const start = anglesFor(selectedRef.current.lat, selectedRef.current.lng);
    const s = motionState.current;
    s.phi = start.phi - 1.2; // begin off-centre so the first focus glides in
    s.theta = start.theta;

    let globe: Globe;
    try {
      globe = createGlobe(canvas, {
        width: size(),
        height: size(),
        devicePixelRatio: dpr,
        phi: s.phi,
        theta: s.theta,
        dark: 1,
        diffuse: 1.4,
        mapSamples: 16000,
        mapBrightness: 5,
        baseColor: [0.07, 0.17, 0.13],
        markerColor: GOLD,
        glowColor: [0.1, 0.34, 0.24],
        arcColor: GOLD_SOFT,
        arcWidth: 0.6,
        arcHeight: 0.28,
        markerElevation: 0.02,
        ...sceneFor(selectedRef.current),
      });
    } catch {
      setUnsupported(true);
      return;
    }
    globeRef.current = globe;

    const io = new IntersectionObserver(
      ([entry]) => {
        s.visible = entry.isIntersecting;
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    const ro = new ResizeObserver(() => globe.update({ width: size(), height: size() }));
    ro.observe(canvas);

    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!s.visible) return;

      if (!s.dragging) {
        if (!s.focusing && !reduceMotion) {
          s.phi += 0.003;
          if (now - s.idleSince > 4000) s.focusing = true;
        }
        if (s.focusing) {
          const target = anglesFor(selectedRef.current.lat, selectedRef.current.lng);
          const sway = reduceMotion ? 0 : Math.sin(now / 2500) * 0.05;
          s.phi += wrapAngle(target.phi + sway - s.phi) * 0.06;
          s.theta += (target.theta - s.theta) * 0.06;
        }
      }
      globe.update({ phi: s.phi, theta: s.theta });
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      globe.destroy();
      globeRef.current = null;
    };
  }, []);

  const release = () => {
    const s = motionState.current;
    if (!s.dragging) return;
    s.dragging = false;
    s.focusing = false;
    s.idleSince = performance.now();
  };

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[560px]">
      <div className="pointer-events-none absolute inset-[8%] rounded-full bg-gold/10 blur-[90px]" />
      <div className="pointer-events-none absolute inset-[4%] rounded-full bg-primary/30 blur-[110px]" />
      {unsupported ? (
        <div className="relative grid h-full place-items-center text-center text-sm text-muted-foreground">
          Interactive globe isn&apos;t supported on this device.
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label="Interactive globe showing where IVY STICK students study"
          role="img"
          className="relative h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
          onPointerDown={(e) => {
            const s = motionState.current;
            s.dragging = true;
            s.lastX = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const s = motionState.current;
            if (!s.dragging) return;
            s.phi += (e.clientX - s.lastX) / 180;
            s.lastX = e.clientX;
          }}
          onPointerUp={release}
          onPointerCancel={release}
        />
      )}
    </div>
  );
}

function Logo({ uni, size = 20 }: { uni: Destination; size?: number }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/90"
      style={{ width: size + 8, height: size + 8 }}
    >
      {failed ? (
        <span className="font-display text-[10px] font-bold text-background">
          {uni.name.charAt(0)}
        </span>
      ) : (
        <img
          src={`https://www.google.com/s2/favicons?domain=${uni.domain}&sz=128`}
          alt=""
          loading="lazy"
          decoding="async"
          width={size}
          height={size}
          onError={() => setFailed(true)}
          className="object-contain"
          style={{ width: size, height: size }}
        />
      )}
    </span>
  );
}

function PassCard({ uni }: { uni: Destination }) {
  return (
    <motion.div
      key={uni.name}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-3xl glass-strong p-6 sm:p-7"
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-gold/15 blur-[60px]" />

      <div className="relative flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.28em]">
        <span className="text-gold-soft">IVY STICK</span>
        <span className="text-muted-foreground">University pass</span>
      </div>

      <div className="relative mt-6 flex items-center gap-4">
        <Logo uni={uni} size={34} />
        <div>
          <p className="text-[11px] uppercase tracking-[0.28em] text-muted-foreground">
            Your destination
          </p>
          <h3 className="font-display text-3xl font-semibold leading-tight text-foreground">
            {uni.name}
          </h3>
        </div>
      </div>

      <dl className="relative mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border/60 pt-5 text-sm">
        <div>
          <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">City</dt>
          <dd className="mt-1 font-medium text-foreground">{uni.city}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Country</dt>
          <dd className="mt-1 font-medium text-foreground">{uni.country}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            University domain
          </dt>
          <dd className="mt-1 font-medium text-foreground">{uni.domain}</dd>
        </div>
      </dl>

      <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-border/60 pt-5">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-gold-soft">
          <FaPlaneDeparture /> Global study route · India → {uni.city}
        </span>
        <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-gold-soft">
          <FaCheckCircle /> Destination verified
        </span>
      </div>
    </motion.div>
  );
}

export function Destinations() {
  const [selected, setSelected] = useState<Destination>(DESTINATIONS[0]);

  return (
    <section id="destinations" className="section-pad relative overflow-hidden">
      <div className="relative mx-auto max-w-7xl px-5">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <Reveal direction="scale" className="order-2 lg:order-1">
            <GlobeCanvas selected={selected} />
          </Reveal>

          <div className="order-1 lg:order-2">
            <SectionHeading
              align="left"
              eyebrow="Global destinations"
              title="Your next chapter,"
              highlight="on the map"
              subtitle="Explore the universities where IVY STICK students are building their futures."
            />

            <Reveal delay={0.15}>
              <p className="mt-8 text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
                Choose a university
              </p>
              <div
                role="radiogroup"
                aria-label="Choose a university"
                className="mt-4 flex max-h-44 flex-wrap gap-2 overflow-y-auto pr-1"
              >
                {DESTINATIONS.map((d) => {
                  const active = d.name === selected.name;
                  return (
                    <button
                      key={d.name}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelected(d)}
                      className={`inline-flex items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-4 text-sm transition-all duration-300 ${
                        active
                          ? "border-gold/70 bg-gold/10 text-foreground shadow-[0_0_24px_-8px_var(--gold)]"
                          : "border-border/60 bg-white/[0.02] text-muted-foreground hover:border-gold/40 hover:text-foreground"
                      }`}
                    >
                      <Logo uni={d} size={18} />
                      {d.name}
                    </button>
                  );
                })}
              </div>
            </Reveal>

            <div className="mt-8">
              <AnimatePresence mode="wait">
                <PassCard uni={selected} />
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
