
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { gsap } from "gsap";

const slides = [
  {
    id: 2,
    title: "Fresh fruits every day",
    subtitle: "Get fresh fruits at the best prices",
    buttonText: "Explore Now",
    image: "/images/heroSlider2.png",
    link: "/products",
    background: "bg-[#FFF1D6]",
  },
  {
    id: 3,
    title: "Special grocery deals",
    subtitle: "Save more on your daily essentials",
    buttonText: "Buy Now",
    image: "/images/heroSlider3.png",
    link: "/products",
    background: "bg-[#E0F1FF]",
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


  const animateSlide = useCallback((index: number) => {
    const title = titleRefs.current[index];
    const subtitle = subtitleRefs.current[index];
    const button = buttonRefs.current[index];
    const image = imageRefs.current[index];

    if (!title || !subtitle || !button || !image) return;

    const elements = [title, subtitle, button, image];

    gsap.killTweensOf(elements);

    // Reduced motion: show the slide as it is, without the blur, slide and scale entrance.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(elements, { clearProps: "transform,opacity,filter" });
      return;
    }

    const tl = gsap.timeline();

    tl.fromTo(
      title,
      {
        y: 45,
        opacity: 0,
        filter: "blur(10px)",
      },
      {
        y: 0,
        opacity: 1,
        filter: "blur(0px)",
        duration: 0.85,
        ease: "power4.out",
      }
    );

    tl.fromTo(
      subtitle,
      {
        y: 25,
        opacity: 0,
      },
      {
        y: 0,
        opacity: 1,
        duration: 0.65,
        ease: "power3.out",
      },
      "-=0.5"
    );

    tl.fromTo(
      button,
      {
        y: 20,
        opacity: 0,
        scale: 0.9,
      },
      {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: 0.6,
        ease: "back.out(1.7)",
      },
      "-=0.35"
    );

    tl.fromTo(
      image,
      {
        x: 70,
        y: 15,
        opacity: 0,
        scale: 0.75,
        rotation: 8,
        filter: "blur(12px)",
      },
      {
        x: 0,
        y: 0,
        opacity: 1,
        scale: 1,
        rotation: 0,
        filter: "blur(0px)",
        duration: 1.1,
        ease: "power4.out",
      },
      "-=1.1"
    );
  }, []);

 
  useEffect(() => {
    const handleIntroComplete = () => {
      hasEnteredRef.current = true;
      animateSlide(activeSlide);
    };

    window.addEventListener(
      "bazaar:intro-complete",
      handleIntroComplete
    );

   
    if (sessionStorage.getItem("bazaar-intro-played") === "true") {
      requestAnimationFrame(handleIntroComplete);
    }

    return () => {
      window.removeEventListener(
        "bazaar:intro-complete",
        handleIntroComplete
      );
    };
  }, [activeSlide, animateSlide]);

 
  useEffect(() => {
    if (hasEnteredRef.current) {
      animateSlide(activeSlide);
    }
  }, [activeSlide, animateSlide]);

  
  const goToSlide = (index: number) => {
    const container = sliderRef.current;
    const slide = container?.children[index] as HTMLElement | undefined;

    if (!container || !slide) return;

    container.scrollTo({
      left: slide.offsetLeft - container.offsetLeft,
      // The container's scroll-smooth class would animate an "auto" scroll too, so pick explicitly.
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });

    setActiveSlide(index);
  };


 
  // Autoplay pauses while the pointer is over the slider or focus is inside it (WCAG 2.2.2), and is
  // off entirely for people who ask for reduced motion.
  const [paused, setPaused] = useState(false);

  // Phones swipe instead of using the arrows: when a swipe settles, follow it so the dots and
  // autoplay continue from the slide actually shown.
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
    // Browsers without `scrollend` (older Safari): treat 150 ms without scrolling as the end.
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
      setActiveSlide((current) => {
        const next = (current + 1) % slides.length;

        const container = sliderRef.current;
        const slide = container?.children[next] as HTMLElement | undefined;

        if (container && slide) {
          container.scrollTo({
            left: slide.offsetLeft - container.offsetLeft,
            behavior: "smooth",
          });
        }

        return next;
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [paused]);

  return (
    <section
      className="w-full overflow-hidden py-4"
      aria-roledescription="carousel"
      aria-label="Offers"
      // Real mouse pointers and keyboard focus only: a touch tap fires mouseenter with no matching
      // mouseleave, and focuses the tapped dot, which would stop autoplay for good on phones.
      onPointerEnter={(event) => event.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setPaused(false)}
      onFocus={(event) => (event.target as HTMLElement).matches(":focus-visible") && setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="relative mx-auto w-full">
        <div
          ref={sliderRef}
          className="flex gap-6 overflow-x-auto scroll-smooth snap-x snap-mandatory px-4 md:px-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, index) => (
            <div
              key={slide.id}
              className={`relative flex h-[220px] min-w-[88%] snap-start items-center justify-between overflow-hidden rounded-xl px-6 md:h-[300px] md:px-16 lg:min-w-[86%] lg:h-[340px] lg:px-20 ${slide.background}`}
            >
             
              <div className="pointer-events-none absolute -right-10 -top-20 h-48 w-48 rounded-full bg-white/20 blur-2xl md:h-72 md:w-72" />

              
              <div className="relative z-10 flex flex-col items-start gap-1 md:gap-2">
                <h2
                  ref={(el) => {
                    titleRefs.current[index] = el;
                  }}
                  className="text-2xl font-bold text-black md:text-4xl lg:text-5xl"
                >
                  {slide.title}
                </h2>

                <p
                  ref={(el) => {
                    subtitleRefs.current[index] = el;
                  }}
                  className="text-sm font-semibold text-green-800 md:text-lg"
                >
                  {slide.subtitle}
                </p>

                <Link
                  ref={(el) => {
                    buttonRefs.current[index] = el;
                  }}
                  href={slide.link}
                  className="mt-1 rounded-sm bg-green-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-green-800 md:text-sm"
                >
                  {slide.buttonText}
                </Link>
              </div>

              
              <div
                ref={(el) => {
                  imageRefs.current[index] = el;
                }}
                className="relative mr-1 h-[130px] w-[130px] shrink-0 md:mr-8 md:h-[250px] md:w-[250px] lg:h-[290px] lg:w-[290px]"
              >
                <Image
                  src={slide.image}
                  alt={slide.title}
                  fill
                  sizes="(max-width: 768px) 130px, 290px"
                  className="object-contain"
                  priority={slide.id === 1}
                />
              </div>
            </div>
          ))}
        </div>

       
        {/* No arrow buttons (owner's choice): slides move by themselves, by swiping, and with the dots below. */}
      </div>

      
      <div className="mt-1 flex justify-center" role="group" aria-label="Choose a slide">
        {slides.map((slide, index) => (
          // The visible dot stays 8px high; the button around it is a 44×44 tap area.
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
                activeSlide === index
                  ? "w-7 bg-green-600"
                  : "w-2 bg-gray-300"
              }`}
            />
          </button>
        ))}
      </div>
    </section>
  );
}
