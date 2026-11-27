import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useInView } from "react-intersection-observer";

import { useNavigate } from "react-router-dom";
import Seo from "./components/Seo";
import ApplyNowModal from "./components/ApplyNowModal";
// import BspSecurityTipsNewYearAdvisory from "./components/advisories/BspSecurityTipsNewYearAdvisory";

import "swiper/css";
import "swiper/css/pagination";
import "swiper/css/navigation";
import "swiper/css/effect-fade";
import "./WelcomePage.css";
import { heroSlides } from "./data/hero";
import { MasonryGrid } from "./module/MasonryGrid";
import { reviews } from "./data/reviews";
import { ReviewCard } from "./module/ReviewCardMasonry";
import { news } from "./data/news";
import ParallaxHero from "./module/Parallax";
import CoreTiles from "./components/CoreTiles";
import LatestNewsSection from "./components/LatestNewsSection";
import { FaShieldAlt } from "react-icons/fa";
import { useModalA11y } from "./hooks/useModalA11y";
import { usePrefersReducedMotion } from "./hooks/usePrefersReducedMotion";

/**
 * WelcomePage – ASPAC brand integration
 * - Uses Tailwind tokens: bg-primary / text-primary / bg-aspac-yellow
 * - Black text on yellow for accessibility
 * - Stable keys in maps
 */

const WelcomePage: React.FC = () => {
  const navigate = useNavigate();
  const [showContactModal, setShowContactModal] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const { ref: oslobVideoRef, inView: oslobVideoInView } = useInView({
    triggerOnce: true,
    rootMargin: "200px 0px",
  });
  const prefersReducedMotion = usePrefersReducedMotion();
  // Escape to close, focus trap, and focus restore for the contact dialog.
  const contactPanelRef = useModalA11y<HTMLDivElement>(showContactModal, () =>
    setShowContactModal(false),
  );
  // Background video: skip loading/playing it entirely for reduced-motion users
  // (the poster image stays), and only fetch it once the section is near view.
  const playOslobVideo = oslobVideoInView && !prefersReducedMotion;
  // Toggle this if your Layout already renders a global header

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className="w-full bg-white text-gray-900"
    >
      {/* SEO */}
      <Seo
        title="ASPAC Bank"
        description="ASPAC Bank empowers teachers and Filipino families with secure banking, fast loan approvals, and low-interest APDS Teacher Salary Loans. Experience Simply Safe banking with reliable savings, deposits, and community-focused financial services."
        canonical="https://www.aspacbank.com/"
        ogType="website"
        ogImage="https://www.aspacbank.com/aspac-teachers-salary-loan-apds.webp"
        ogImageAlt="ASPAC Bank – Teacher Salary Loan and Secure Banking Services"
        ogSiteName="ASPAC Bank"
        ogLocale="en_PH"
        /* Match brand & manifest theme color */
        themeColor="#459243"
        iconHref="https://www.aspacbank.com/favicon.ico"
        appleTouchIconHref="https://www.aspacbank.com/favicon.ico"
        manifestHref="https://www.aspacbank.com/manifest.json"
        includeTwitter={false}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "ASPAC Bank",
          description:
            "ASPAC Bank empowers teachers and Filipino families with secure banking, fast loan approvals, and low-interest APDS Teacher Salary Loans. Experience Simply Safe banking with reliable savings, deposits, and community-focused financial services.",
          url: "https://www.aspacbank.com/",
          publisher: {
            "@type": "Organization",
            name: "ASPAC Bank",
            url: "https://www.aspacbank.com",
            logo: "https://www.aspacbank.com/favicon.ico",
            sameAs: ["https://www.facebook.com/aspacbank0620/"],
          },
        }}
      />

      {/* Top announcement bar */}

      {/* Single accessible/crawlable page heading — the hero carousel below uses h2 per slide */}
      <h1 className="sr-only">
        ASPAC Bank — Simply Safe Banking, Loans, and Deposit Accounts
      </h1>

      {/* HERO Swiper (FADE) */}
      <ParallaxHero
        slides={heroSlides}
        onNavigate={navigate}
        onApply={() => setShowApplyModal(true)}
        onContact={() => setShowContactModal(true)}
        onExplore={() => navigate("/explore")}
      />

      {/* Advisory ticker */}
      <section className="border-y border-gray-100 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3">
          <span className="text-xs font-semibold text-primary px-3 py-1 rounded-full bg-primary/10">
            Advisory
          </span>
          {/* Scrolling ticker: pauses on hover/keyboard focus (WCAG 2.2.2) and
              is static for users who prefer reduced motion. */}
          <div className="group overflow-hidden whitespace-nowrap w-full motion-reduce:whitespace-normal">
            <div className="inline-block min-w-full motion-safe:animate-[scroll_18s_linear_infinite] group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]">
              {news.map((n) =>
                n.to && /^https?:\/\//i.test(n.to) ? (
                  // External links (e.g. Google Maps) can't go through the router.
                  <a
                    key={n.title}
                    href={n.to}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm md:text-[15px] hover:underline mx-6"
                  >
                    {n.title} — {n.content}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <button
                    key={n.title}
                    onClick={() => n.to && navigate(n.to)}
                    className="text-sm md:text-[15px] hover:underline mx-6"
                  >
                    {n.title} — {n.content}
                  </button>
                ),
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Oslob Branch Lite grand opening announcement */}
      <section ref={oslobVideoRef} className="relative overflow-hidden">
        <video
          className="absolute inset-0 h-full w-full object-cover"
          src={playOslobVideo ? "/assets/vid/oslob-branch-opening.mp4" : undefined}
          poster="/assets/vid/oslob-branch-opening-poster.webp"
          autoPlay={playOslobVideo}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#1c3a1c]/90 via-primary/60 to-transparent" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 py-20 md:py-28">
          <div className="max-w-md text-left">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-accent text-primary-dark mb-6 tracking-wide uppercase shadow-md">
              Grand Opening
            </span>
            <h2 className="text-3xl md:text-5xl font-extrabold text-white tracking-tight leading-tight mb-4">
              ASPAC Bank Oslob Branch Lite is Now Open
            </h2>
            <p className="text-base md:text-lg text-white/85 leading-relaxed mb-8">
              Visit our newest branch at Purok Bombil, Lagunde, Oslob, Cebu
              for banking services closer to home.
            </p>
            <button
              onClick={() => navigate("/branches")}
              className="inline-flex items-center justify-center bg-accent text-primary-dark font-bold py-3 px-8 rounded-xl shadow-lg shadow-black/20 hover:brightness-95 border border-accent/50 transition-all duration-200 active:scale-[0.98]"
            >
              Find a Branch
            </button>
          </div>
        </div>
      </section>

      {/* Consumer protection / BSP #iKNOW campaign */}
      <section className="border-y border-gray-100 bg-gradient-to-br from-primary/5 via-white to-aspac-yellow/10 py-14 md:py-16">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-8">
            <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-primary">
              <FaShieldAlt />
              Consumer Protection
            </span>
            <h2 className="mt-4 text-2xl font-bold text-primary md:text-3xl">
              Protect Your Money — #iKNOW
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-gray-600 md:text-base">
              ASPAC Bank supports the Bangko Sentral ng Pilipinas' financial
              consumer protection campaign. Know your rights, your options,
              and the risks.
            </p>
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-lg">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary via-aspac-yellow to-primary" />
            <img
              src="/iknow_bsp.webp"
              alt="Bangko Sentral ng Pilipinas #iKNOW financial consumer protection campaign — I am a smart financial consumer"
              width={900}
              height={506}
              className="w-full h-auto"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      <CoreTiles />
      <LatestNewsSection news={news} />

      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="text-center mb-10">
          <p className="uppercase tracking-widest text-[11px] md:text-xs text-primary-dark font-semibold">
            Customer Stories
          </p>
          <h2 className="text-3xl font-bold text-primary">
            What our clients say
          </h2>
        </div>
        <MasonryGrid
          items={reviews}
          renderItem={(review) => <ReviewCard review={review} />}
        />
      </section>

      {/* Contact modal */}
      <AnimatePresence>
        {showContactModal && (
          <motion.div
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowContactModal(false)}
          >
            <motion.div
              ref={contactPanelRef}
              tabIndex={-1}
              className="bg-white/90 backdrop-blur-sm rounded-2xl p-7 w-[92%] max-w-md relative"
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Contact ASPAC Bank"
            >
              <h2 className="text-2xl font-bold text-primary mb-4 text-center">
                Contact us
              </h2>
              <p className="text-gray-700 text-center">
                For inquiries or assistance, call:
              </p>
              <div className="mt-3 flex justify-center">
                <ul className="space-y-1 text-left">
                  <li className="text-gray-900 font-medium">
                    Hotline: (032)-501-2724
                  </li>
                  <li className="text-gray-900 font-medium">
                    Mobile Number: 0898-272-2724
                  </li>
                </ul>
              </div>

              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  onClick={() => setShowContactModal(false)}
                  className="px-4 py-2 rounded-lg bg-yellow-500 hover:bg-gray-200 font-medium"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Chatbot mounts only on WelcomePage */}
      {/* <AspacChatbot /> */}

      <ApplyNowModal
        isOpen={showApplyModal}
        onClose={() => setShowApplyModal(false)}
      />

      {/* Page-level keyframes & Swiper tweaks */}
      <style>
        {`
  @keyframes scroll {
    0% { transform: translateX(0%); }
    100% { transform: translateX(-50%); }
  }
  /* Make swiper arrows clearer over photos */
  .swiper-button-next, .swiper-button-prev {
    color: white;
    filter: drop-shadow(0 2px 4px rgba(0,0,0,0.4));
  }
  .swiper-button-next:after, .swiper-button-prev:after {
    font-size: 18px;
    font-weight: 700;
  }
  /* Larger, high-contrast pagination bullets */
  .swiper-pagination-bullet {
    width: 10px;
    height: 10px;
    background: rgba(255,255,255,0.7);
    opacity: 1;
  }
  .swiper-pagination-bullet-active {
    background: #3a7a38; /* UI green (see tailwind.config.js "primary") */
  }
`}
      </style>
    </motion.div>
  );
};

export default WelcomePage;
