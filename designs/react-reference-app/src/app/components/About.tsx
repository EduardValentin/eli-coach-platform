import { useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { Button } from './ui/button';
import { InstagramWidget } from './InstagramWidget';
import { useAppState } from '../context/AppContext';
import { ELI_COACH_CUTOUT } from '../utils/eliPortrait';

export function About() {
  const { appState } = useAppState();
  const [isCutoutMissing, setIsCutoutMissing] = useState(false);

  return (
    <section data-parity-root="About" className="py-24 px-6 max-w-7xl mx-auto flex flex-col lg:flex-row items-center gap-16 lg:gap-24" id="about">
      {/* Left: Content */}
      <div className="flex-1 max-w-full flex flex-col items-center lg:items-start text-center lg:text-left">
        <motion.figure
          initial={{ opacity: 0, scale: 0.9 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          data-parity="about-portrait"
          className="relative w-(--d) h-[calc(var(--d)*1.2)] [--d:13rem] md:[--d:16rem] max-w-full mb-8 group"
        >
          {/* Glowing border effect */}
          <div aria-hidden="true" data-parity="about-portrait-glow" className="absolute inset-x-0 bottom-0 h-(--d) rounded-full bg-gradient-to-tr from-brand to-brand-secondary opacity-70 group-hover:opacity-100 transition-opacity blur-md" />
          <div aria-hidden="true" data-parity="about-portrait-disc" className="absolute inset-x-[3px] bottom-[3px] h-[calc(var(--d)-6px)] rounded-full bg-brand-secondary-surface" />
          {/* Free above the disc's centre line, clipped to the disc's curve below it */}
          <div className="absolute inset-x-[3px] top-0 bottom-[3px] overflow-hidden rounded-b-[calc(var(--d)/2)]">
            {isCutoutMissing ? null : (
              <img
                src={ELI_COACH_CUTOUT}
                alt="Eli, personal trainer and nutritionist for women"
                width={467}
                height={880}
                onError={() => setIsCutoutMissing(true)}
                className="absolute top-0 left-1/2 h-[calc(var(--d)*1.72)] w-auto max-w-none -translate-x-[51%]"
              />
            )}
          </div>
        </motion.figure>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          <h2 className="text-4xl md:text-5xl font-serif font-medium text-foreground mb-6">
            Meet Eli, your coach
          </h2>
          <div className="space-y-4 text-copy-muted text-lg leading-relaxed max-w-xl">
            <p>
              I am a personal trainer and nutrition coach, working with women who want to build strength, improve their nutrition, and feel stronger and healthier.
            </p>
            <p>
              My approach is shaped by both my professional experience and my own personal journey with training, nutrition, and learning how to better understand my body.
            </p>
            <p>
              My goal is to give you the tools, structure, and support to build a healthier relationship with food, feel more connected to your body, and make progress in a way that feels realistic, flexible, and sustainable.
            </p>
            <p>
              I create training and nutrition plans around your goals, your menstrual cycle, your energy levels, and what your week actually looks like.
            </p>
            <p className="font-medium text-foreground pt-2">
              {appState.isWaitlistMode
                ? "Doors open soon. Get on the list so yours is held."
                : "Ready to start? Book a free 30-minute call and let's see if we're a fit."}
            </p>
          </div>

          <ul aria-label="Eli's credentials and coaching focus" className="flex flex-wrap items-center justify-center lg:justify-start gap-4 mt-8 text-sm font-medium text-text-label">
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="text-brand">✔</span> IFBB Certified Trainer</li>
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="text-brand">✔</span> Certified Nutritionist</li>
            <li className="flex items-center gap-1.5"><span aria-hidden="true" className="text-brand">✔</span> Women Focused</li>
          </ul>

          {!appState.isWaitlistMode && (
            <div data-parity="about-actions" className="flex flex-wrap items-center gap-6 mt-10 justify-center lg:justify-start">
              <Button asChild size="md-grow" elevation="raised" press="scale" className="max-w-full px-6">
                <Link to="/book">Book a free call</Link>
              </Button>
              <Link to="/pricing" className="text-sm font-semibold text-link-muted hover:text-brand underline underline-offset-4 transition-colors">
                See pricing
              </Link>
            </div>
          )}
        </motion.div>
      </div>

      {/* Right: IG Widget */}
      <motion.div 
        initial={{ opacity: 0, x: 20 }}
        whileInView={{ opacity: 1, x: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8, delay: 0.4 }}
        data-parity="about-story-column"
        className="flex-1 w-full flex justify-center lg:justify-end"
      >
        <InstagramWidget />
      </motion.div>
    </section>
  );
}
