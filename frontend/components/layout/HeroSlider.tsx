"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { gsap } from "gsap";

type Slide = {
  id: number;
  variant: "banner" | "split";
  eyebrow: string;
  title: string;
  highlight: string;
  subtitle: string;
  buttonText: string;
  image: string;
  imageAlt: string;
  link: string;
  background: string;
};

const slides: Slide[] = [
  {
    id: 2,
    variant: "banner",
    eyebrow: "Namaste! 🙏",
    title: "Welcome to",
    highlight: "Hamal Bazar",
    subtitle: "Bringing the authentic taste of Nepal to Malta and Gozo.",
    buttonText: "Explore Now",
    image: "/images/banner2.AVIF",
    imageAlt: "Snow-capped Himalayan peaks above colourful Nepali prayer flags",
    link: "/products",
    background:
      "bg-[radial-gradient(110%_90%_at_0%_100%,rgba(220,20,60,0.45)_0%,transparent_55%),linear-gradient(135deg,#00205B_0%,#003893_100%)]",
  },
  {
    id: 3,
    variant: "banner", // Changed to banner so it matches the first slide
    eyebrow: "Limited offer",
    title: "Special grocery",
    highlight: "deals",
    subtitle: "Get authentic Nepali product in Malta and Gozo.",
    buttonText: "Buy Now",
    image: "/images/pashupati.AVIF",
    imageAlt: "Nepali grocery essentials on special offer at Hamal Bazar",
    link: "/products",
    // Changed background to a rich blue gradient so the white text is visible
    background: "bg-[radial-gradient(110%_90%_at_0%_100%,rgba(255,84,104,0.4)_0%,transparent_55%),linear-gradient(135deg,#1A365D_0%,#2B6CB0_100%)]",
  },
];

export default function HeroSlider() {
  const sliderRef = useRef<HTMLDivElement>(null);

  const titleRefs = useRef<(HTMLHeadingElement | null)[]>([]);
  const subtitleRefs = useRef<(HTMLParagraphElement | null)[]>([]);
  const buttonRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const imageRefs = useRef<(HTMLDivElement | null)[]>([]);

  const hasEnteredRef = useRef(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const activeSlideRef = useRef(0);
  
  useEffect(() => {
    activeSlideRef.current = activeSlide;
  }, [activeSlide]);

  const animateSlide = useCallback((index: number) => {
    const title = titleRefs.current[index];
    const subtitle = subtitleRefs.current[index];
    const button = buttonRefs.current[index];
    const image = imageRefs.current[index];

    if (!title || !subtitle || !button || !image) return;

    const elements = [title, subtitle, button, image];
    gsap.killTweensOf(elements);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(elements, { clearProps: "transform,opacity,filter" });
      return;
    }

    const tl = gsap.timeline();

    tl.fromTo(
      image,
      { scale: 1.08, opacity: 0 },
      { scale: 1, opacity: 1, duration: 1.2, ease: "power3.out" }
    );
    tl.fromTo(
      title,
      { y: 45, opacity: 0, filter: "blur(10px)" },
      { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.85, ease: "power4.out" },
      "-=0.9"
    );
    tl.fromTo(subtitle, { y: 25, opacity: 0 }, { y: 0, opacity: 1, duration: 0.65, ease: "power3.out" }, "-=0.5");
    tl.fromTo(
      button,
      { y: 20, opacity: 0, scale: 0.9 },
      { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: "back.out(1.7)" },
      "-=0.35"
    );
  }, []);

  useEffect(() => {
    const handleIntroComplete = () => {
      if (hasEnteredRef.current) return;
      hasEnteredRef.current = true;
      animateSlide(activeSlideRef.current);
    };
    window.addEventListener("bazaar:intro-complete", handleIntroComplete);
    if (sessionStorage.getItem("bazaar-intro-played") === "true") {
      requestAnimationFrame(handleIntroComplete);
    }
    return () => window.removeEventListener("bazaar:intro-complete", handleIntroComplete);
  }, [animateSlide]);

  useEffect(() => {
    if (hasEnteredRef.current) animateSlide(activeSlide);
  }, [activeSlide, animateSlide]);

  const scrollToSlide = (index: number, smooth = true) => {
    const container = sliderRef.current;
    const slide = container?.children[index] as HTMLElement | undefined;
    if (!container || !slide) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({
      left: slide.offsetLeft - container.offsetLeft,
      behavior: smooth && !reduce ? "smooth" : "instant",
    });
  };

  const goToSlide = (index: number) => {
    scrollToSlide(index);
    setActiveSlide(index);
  };

  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const container = sliderRef.current;
    if (!container) return;
    const handleScrollEnd = () => {
      const children = [...container.children] as HTMLElement[];
      let nearest = 0;
      children.forEach((child, index) => {
        const distance = Math.abs(child.offsetLeft - container.offsetLeft - container.scrollLeft);
        const best = Math.abs(children[nearest].offsetLeft - container.offsetLeft - container.scrollLeft);
        if (distance < best) nearest = index;
      });
      setActiveSlide((current) => (current === nearest ? current : nearest));
    };
    if ("onscrollend" in window) {
      container.addEventListener("scrollend", handleScrollEnd);
      return () => container.removeEventListener("scrollend", handleScrollEnd);
    }
    let timer: number | undefined;
    const handleScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(handleScrollEnd, 150);
    };
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      container.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const interval = setInterval(() => {
      const next = (activeSlideRef.current + 1) % slides.length;
      scrollToSlide(next);
      setActiveSlide(next);
    }, 5000);
    return () => clearInterval(interval);
  }, [paused]);

  return (
    <section
      className="w-full overflow-hidden py-4"
      aria-roledescription="carousel"
      aria-label="Hamal Bazar – Nepali grocery store in Malta"
      onPointerEnter={(event) => event.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setPaused(false)}
      onFocus={(event) => (event.target as HTMLElement).matches(":focus-visible") && setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="relative mx-auto w-full max-w-7xl">
        <div
          ref={sliderRef}
          className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth scrollbar-none [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, index) => {
            const isBanner = slide.variant === "banner";
            const Heading = index === 0 ? "h1" : "h2";

            return (
              <article
                key={slide.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${index + 1} of ${slides.length}: ${slide.title} ${slide.highlight}`}
                className={`relative isolate flex min-w-full shrink-0 snap-center overflow-hidden sm:rounded-2xl ${slide.background} ${
                  isBanner
                    ? "flex-col md:h-85 md:flex-row lg:h-95"
                    : "h-75 items-center justify-between sm:h-80 md:h-95 lg:h-95"
                }`}
              >
                {/* ---------- BANNER IMAGE ---------- */}
                {isBanner && (
                  <div
                    ref={(el) => { imageRefs.current[index] = el; }}
                    className="relative order-first h-48 w-full shrink-0 overflow-hidden sm:h-56 md:order-last md:h-full md:w-1/2 md:rounded-r-2xl md:[clip-path:polygon(9%_0,100%_0,100%_100%,0_100%)] lg:w-[55%]"
                  >
                    <Image
                      src={slide.image}
                      alt={slide.imageAlt}
                      fill
                      priority
                      fetchPriority="high"
                      sizes="(max-width: 768px) 100vw, (max-width: 1280px) 55vw, 700px"
                      className="object-cover object-center"
                    />
                  </div>
                )}

                {/* ---------- TEXT ---------- */}
                <div
                  className={`relative z-20 flex flex-col items-start gap-2 pl-7 md:gap-3 md:pl-12 lg:pl-16 ${
                    isBanner
                      ? "flex-1 justify-center py-7 pr-6 md:py-0 md:pr-4"
                      : "max-w-[60%] sm:max-w-md lg:max-w-xl"
                  }`}
                >
                  <span
                    className={`rounded-full border-2 px-3 py-0.5 text-xs font-bold uppercase tracking-wider md:text-sm ${
                      isBanner
                        ? "border-white/80 bg-white text-[#DC143C]"
                        : "border-[#003893] bg-white text-[#DC143C]"
                    }`}
                  >
                    {slide.eyebrow}
                  </span>

                  <Heading
                    ref={(el: HTMLHeadingElement | null) => { titleRefs.current[index] = el; }}
                    className={`text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl ${
                      isBanner
                        ? "text-white [text-shadow:0_2px_16px_rgba(0,0,0,0.35)]"
                        : "text-[#003893]"
                    }`}
                  >
                    {slide.title}{" "}
                    <span className={isBanner ? "text-[#FF5468]" : "text-[#DC143C]"}>
                      {slide.highlight}
                    </span>
                  </Heading>

                  <p
                    ref={(el) => { subtitleRefs.current[index] = el; }}
                    className={`text-sm font-semibold md:text-lg ${
                      isBanner ? "text-white/90 [text-shadow:0_1px_8px_rgba(0,0,0,0.4)]" : "text-[#003893]/80"
                    }`}
                  >
                    {slide.subtitle}
                  </p>

                  <Link
                    ref={(el) => { buttonRefs.current[index] = el; }}
                    href={slide.link}
                    className={`mt-2 rounded-lg bg-[#DC143C] px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#DC143C]/30 transition-colors hover:bg-[#B5102F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 md:px-7 md:py-3 md:text-base ${
                      isBanner
                        ? "ring-white/0 focus-visible:ring-white focus-visible:ring-offset-[#003893]"
                        : "focus-visible:ring-[#003893]"
                    }`}
                  >
                    {slide.buttonText}
                  </Link>
                </div>

                {/* Split layout image */}
                {!isBanner && (
                  <div
                    ref={(el) => { imageRefs.current[index] = el; }}
                    className="relative mr-4 h-[130px] w-[130px] shrink-0 sm:h-[180px] sm:w-[180px] md:mr-10 md:h-[260px] md:w-[260px] lg:h-[320px] lg:w-[320px]"
                  >
                    <Image
                      src={slide.image}
                      alt={slide.imageAlt}
                      fill
                      sizes="(max-width: 640px) 130px, (max-width: 768px) 180px, 320px"
                      className="object-contain"
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex justify-center" role="group" aria-label="Choose a slide">
        {slides.map((slide, index) => (
          <button
            type="button"
            key={slide.id}
            onClick={() => goToSlide(index)}
            aria-label={`Go to slide ${index + 1}`}
            aria-current={activeSlide === index ? "true" : undefined}
            className="flex h-11 w-11 items-center justify-center rounded-full"
          >
            <span
              aria-hidden="true"
              className={`block h-2 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                activeSlide === index ? "w-7 bg-[#DC143C]" : "w-2 bg-[#003893]/25"
              }`}
            />
          </button>
        ))}
      </div>
    </section>
  );
}